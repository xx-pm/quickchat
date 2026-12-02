use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::panel;

pub const MAIN_LABEL: &str = "main";

#[derive(Clone, Serialize)]
struct OpenPayload {
    conversation_id: Option<String>,
}

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Shows the main window and, if given, opens a conversation there. Hides the panel.
#[tauri::command]
pub fn open_main(app: AppHandle, conversation_id: Option<String>) {
    panel::hide(&app);
    show(&app);
    let _ = app.emit_to(MAIN_LABEL, "main:open", OpenPayload { conversation_id });
}
