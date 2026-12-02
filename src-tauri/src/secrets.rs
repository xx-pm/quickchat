//! API keys live in the macOS Keychain only.
//!
//! Access goes through Apple's `/usr/bin/security` tool instead of the Keychain API. The Keychain
//! checks access against the signature of the calling program. Development builds are signed ad
//! hoc, so every rebuild looks like a new app and macOS asks again, and "Always Allow" does not
//! stick. `security` keeps the same Apple signature, and as the creator of the items it may read
//! them without a dialog.
//!
//! Trade-off: any program running as the same user can read these items through `security`
//! without a prompt. Signed releases can move back to the Keychain API with a per-app access list.
//!
//! Keys are read once per process and cached, so the panel and the main window share one read.

use std::collections::BTreeMap;
use std::io::Write;
use std::process::{Command, Stdio};
use std::sync::Mutex;

use tauri::State;

const SECURITY: &str = "/usr/bin/security";
const SERVICE: &str = "Quickchat";
const ALLOWED: [&str; 2] = ["litellm_key", "tavily_key"];
/// `security` exit code for errSecItemNotFound.
const NOT_FOUND: i32 = 44;

type Secrets = BTreeMap<String, String>;

#[derive(Default)]
pub struct SecretCache(Mutex<Option<Secrets>>);

fn check_name(name: &str) -> Result<(), String> {
    if ALLOWED.contains(&name) {
        Ok(())
    } else {
        Err(format!("unknown secret: {name}"))
    }
}

/// Keys are passed to `security` on stdin, never as arguments, so they do not show up in the
/// process list. Its command parser splits on whitespace and treats quotes specially, so only
/// plain key characters are accepted.
fn check_value(value: &str) -> Result<(), String> {
    let plain = value
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':' | '+' | '/' | '='));
    if plain && value.len() <= 512 {
        Ok(())
    } else {
        Err("The key contains unsupported characters.".into())
    }
}

fn read_one(name: &str) -> Result<Option<String>, String> {
    let output = Command::new(SECURITY)
        .args(["find-generic-password", "-s", SERVICE, "-a", name, "-w"])
        .stderr(Stdio::null())
        .output()
        .map_err(|e| format!("could not run security: {e}"))?;
    match output.status.code() {
        Some(0) => {
            let value = String::from_utf8(output.stdout).map_err(|e| e.to_string())?;
            Ok(Some(value.trim_end_matches('\n').to_string()))
        }
        Some(NOT_FOUND) => Ok(None),
        code => Err(format!("Keychain read failed (security exit {code:?})")),
    }
}

fn write_one(name: &str, value: &str) -> Result<(), String> {
    check_value(value)?;
    let mut child = Command::new(SECURITY)
        .arg("-i")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("could not run security: {e}"))?;
    let command = format!("add-generic-password -U -s {SERVICE} -a {name} -w {value}\n");
    child
        .stdin
        .take()
        .ok_or("no stdin for security")?
        .write_all(command.as_bytes())
        .map_err(|e| e.to_string())?;
    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    // Interactive mode exits 0 even when the command fails, so read the value back.
    if read_one(name)?.as_deref() == Some(value) {
        Ok(())
    } else {
        let detail = String::from_utf8_lossy(&output.stderr);
        Err(format!("Keychain write failed: {}", detail.trim()))
    }
}

fn delete_one(name: &str) -> Result<(), String> {
    let status = Command::new(SECURITY)
        .args(["delete-generic-password", "-s", SERVICE, "-a", name])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| format!("could not run security: {e}"))?;
    match status.code() {
        Some(0) | Some(NOT_FOUND) => Ok(()),
        code => Err(format!("Keychain delete failed (security exit {code:?})")),
    }
}

fn read_all() -> Result<Secrets, String> {
    let mut secrets = Secrets::new();
    for name in ALLOWED {
        if let Some(value) = read_one(name)? {
            secrets.insert(name.to_string(), value);
        }
    }
    Ok(secrets)
}

/// Runs `f` on the cached secrets, loading them from the Keychain on first use.
fn with_cache<T>(
    cache: &SecretCache,
    f: impl FnOnce(&mut Secrets) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = cache
        .0
        .lock()
        .map_err(|_| "secret cache poisoned".to_string())?;
    if guard.is_none() {
        *guard = Some(read_all()?);
    }
    f(guard.as_mut().expect("cache was just filled"))
}

#[tauri::command]
pub fn get_secret(cache: State<'_, SecretCache>, name: String) -> Result<Option<String>, String> {
    check_name(&name)?;
    with_cache(&cache, |secrets| Ok(secrets.get(&name).cloned()))
}

/// An empty value deletes the secret.
#[tauri::command]
pub fn set_secret(
    cache: State<'_, SecretCache>,
    name: String,
    value: String,
) -> Result<(), String> {
    check_name(&name)?;
    with_cache(&cache, |secrets| {
        let value = value.trim();
        if value.is_empty() {
            delete_one(&name)?;
            secrets.remove(&name);
        } else {
            write_one(&name, value)?;
            secrets.insert(name, value.to_string());
        }
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::check_value;

    #[test]
    fn accepts_typical_keys() {
        assert!(check_value("sk-abc_123.DEF").is_ok());
        assert!(check_value("tvly-dev-AbC123").is_ok());
    }

    #[test]
    fn rejects_characters_the_security_parser_would_split_or_quote() {
        assert!(check_value("with space").is_err());
        assert!(check_value("quote\"d").is_err());
        assert!(check_value("line\nbreak").is_err());
    }
}
