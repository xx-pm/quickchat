mod capture;
mod db;
mod main_window;
mod panel;
mod secrets;
mod tray;

use std::sync::atomic::AtomicBool;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::menu::Menu;
use tauri::{RunEvent, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Milliseconds since the Unix epoch. The web view compares this with `Date.now()`
/// to measure hotkey-to-visible latency.
pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let toggle_shortcut = Shortcut::new(Some(Modifiers::ALT), Code::Space);
    let capture_shortcut = Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::Space);

    tauri::Builder::default()
        .plugin(tauri_nspanel::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(db::DB_URL, db::migrations())
                .build(),
        )
        // Standard macOS menu: Quit, and Edit so that ⌘C / ⌘V / ⌘A work in the web views.
        .menu(Menu::default)
        .on_window_event(|window, event| {
            // Closing the main window hides it, so reopening is instant and the app keeps running.
            if window.label() == main_window::MAIN_LABEL
                && let WindowEvent::CloseRequested { api, .. } = event
            {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    let pressed_at = now_ms();
                    if shortcut == &toggle_shortcut {
                        let handle = app.clone();
                        // AppKit panel calls must run on the main thread.
                        let _ = app
                            .run_on_main_thread(move || panel::toggle(&handle, Some(pressed_at)));
                    } else if shortcut == &capture_shortcut {
                        capture::capture_then_show(app.clone());
                    }
                })
                .build(),
        )
        .manage(secrets::SecretCache::default())
        .manage(panel::PanelState {
            hide_on_blur: AtomicBool::new(true),
            top_left: std::sync::Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            panel::show_panel,
            panel::hide_panel,
            panel::resize_panel,
            panel::set_hide_on_blur,
            main_window::open_main,
            capture::capture_region,
            capture::read_capture,
            secrets::get_secret,
            secrets::set_secret,
        ])
        .setup(move |app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            panel::init(app.handle())?;
            tray::init(app.handle())?;

            // A shortcut taken by another app must not stop Quickchat from starting.
            let shortcuts = app.global_shortcut();
            for shortcut in [toggle_shortcut, capture_shortcut] {
                if let Err(e) = shortcuts.register(shortcut) {
                    log::warn!("could not register {shortcut:?}: {e}");
                }
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Quickchat")
        .run(|app, event| {
            // Clicking the Dock icon brings the main window back.
            if let RunEvent::Reopen { .. } = event {
                main_window::show(app);
            }
        });
}
