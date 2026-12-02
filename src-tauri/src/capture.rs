use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::panel::{self, PANEL_LABEL};

const FILE_PREFIX: &str = "quickchat-capture-";

#[derive(Clone, Serialize)]
struct CapturedPayload {
    path: String,
}

fn capture_path() -> PathBuf {
    std::env::temp_dir().join(format!("{FILE_PREFIX}{}.png", crate::now_ms()))
}

/// Runs the native macOS region selection. Blocks until the user selects or cancels.
/// Returns `None` when the user cancels (no file is written).
fn run_screencapture() -> Result<Option<PathBuf>, String> {
    let path = capture_path();
    Command::new("/usr/sbin/screencapture")
        .arg("-i")
        .arg("-x")
        .arg(&path)
        .status()
        .map_err(|e| format!("screencapture failed to start: {e}"))?;
    let written = std::fs::metadata(&path)
        .map(|m| m.len() > 0)
        .unwrap_or(false);
    Ok(written.then_some(path))
}

/// Hotkey flow: hide the panel, let the user select a region, then show the panel
/// and hand the file to the web view.
pub fn capture_then_show(app: AppHandle) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || panel::hide(&handle));
    std::thread::spawn(move || {
        let Ok(Some(path)) = run_screencapture() else {
            return;
        };
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            panel::show(&handle, None);
            let _ = handle.emit_to(
                PANEL_LABEL,
                "screenshot:captured",
                CapturedPayload {
                    path: path.to_string_lossy().into_owned(),
                },
            );
        });
    });
}

/// Button flow from the web view. The panel hides itself before calling this.
#[tauri::command]
pub async fn capture_region() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(run_screencapture)
        .await
        .map_err(|e| e.to_string())?
        .map(|p| p.map(|p| p.to_string_lossy().into_owned()))
}

/// Returns the raw bytes of a capture and deletes the file. Only files this app wrote
/// to the temp folder are readable.
#[tauri::command]
pub fn read_capture(path: String) -> Result<tauri::ipc::Response, String> {
    let path = Path::new(&path);
    let in_temp = path.parent() == Some(std::env::temp_dir().as_path())
        || path.parent().and_then(|p| p.canonicalize().ok())
            == std::env::temp_dir().canonicalize().ok();
    let named = path
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.starts_with(FILE_PREFIX) && n.ends_with(".png"));
    if !in_temp || !named {
        return Err("not a Quickchat capture".into());
    }
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(path);
    Ok(tauri::ipc::Response::new(bytes))
}
