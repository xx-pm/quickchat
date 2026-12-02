use tauri::AppHandle;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;

use crate::panel;

pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "Show panel (⌥Space)", true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open Quickchat", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Quickchat", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &open, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Quickchat")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => panel::show(app, None),
            "open" => crate::main_window::show(app),
            "quit" => app.exit(0),
            _ => {}
        });
    // Monochrome template image: macOS tints it for light and dark menu bars.
    let icon = Image::from_bytes(include_bytes!("../icons/tray-template@2x.png"))?;
    builder = builder.icon_templated(icon);
    builder.build(app)?;
    Ok(())
}
