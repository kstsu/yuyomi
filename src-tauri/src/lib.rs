// Note: the Tauri identifier in tauri.conf.json (com.learnjapanese.desktop) keeps the pre-rename name on purpose.
// It decides the app data folder, so changing it would hide saved progress and downloaded models.
mod cache;
mod desktop;
mod export;
mod install;
mod net;
mod sherpa;
mod tts;
mod whisper;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Emitter, Manager, WindowEvent,
};
use tauri_plugin_notification::NotificationExt;

/// Passed by the "start with Windows" entry: start hidden in the tray.
const MINIMIZED_ARG: &str = "--minimized";

/// Set once the tray icon exists; closing the window only hides it to the tray in that case.
struct TrayReady(AtomicBool);

pub(crate) fn show_main(app: &tauri::AppHandle, route: Option<&str>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
    if let Some(r) = route {
        let _ = app.emit("navigate", r.to_string());
    }
}

fn build_tray(app: &App) -> tauri::Result<()> {
    let study = MenuItem::with_id(app, "study", "Study now", true, None::<&str>)?;
    let quick = MenuItem::with_id(app, "quick", "Quick review", true, None::<&str>)?;
    let lookup = MenuItem::with_id(app, "lookup", "Look up clipboard", true, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&study, &quick, &lookup, &sep, &open, &quit])?;
    let mut tray = TrayIconBuilder::with_id("main-tray")
        .tooltip("kotoba")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "study" => show_main(app, Some("flashcards")),
            "quick" => desktop::quick_review(app),
            "lookup" => desktop::lookup(app, false),
            "open" => show_main(app, None),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle(), None);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let http = net::Http::new().expect("failed to initialise the HTTP client");
    tauri::Builder::default()
        // Must be registered first: a second launch just focuses the running window. A second launch from the
        // sign-in entry (--minimized) leaves it where it is.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if !argv.iter().any(|a| a == MINIMIZED_ARG) {
                show_main(app, None);
            }
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| desktop::on_shortcut(app, shortcut, event.state()))
                .build(),
        )
        .plugin(tauri_plugin_autostart::Builder::new().arg(MINIMIZED_ARG).build())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(http)
        .manage(install::Busy::default())
        .manage(tts::TtsState::default())
        .manage(TrayReady(AtomicBool::new(false)))
        .manage(desktop::Desktop::default())
        .manage(desktop::mini::MiniTiming::default())
        .invoke_handler(tauri::generate_handler![
            whisper::whisper_status,
            whisper::whisper_setup,
            whisper::transcribe,
            tts::tts_status,
            tts::tts_setup,
            tts::tts_delete,
            tts::tts_speak,
            tts::audio_fetch,
            tts::audio_clear_native,
            export::save_png,
            desktop::desktop_configure,
            desktop::desktop_status,
            desktop::hotkeys_pause,
            desktop::autostart_get,
            desktop::autostart_set,
            desktop::mini::mini_init,
            desktop::mini::mini_ready,
            desktop::mini::mini_close,
            desktop::mini::mini_open_main
        ])
        .setup(|app| {
            // Remove leftovers of interrupted downloads/installs and old temp files. Holding the
            // install guards keeps a setup command from racing with the cleanup.
            if let Ok(data) = app.path().app_data_dir() {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let busy = handle.state::<install::Busy>();
                    let _guards = (busy.tts.lock().await, busy.whisper.lock().await, busy.native.lock().await);
                    let _ = tauri::async_runtime::spawn_blocking(move || install::cleanup_stale(&data)).await;
                });
            }
            tts::spawn_idle_unloader(app.handle().clone());
            desktop::spawn_scheduler(app.handle().clone());
            let handle = app.handle().clone();
            let _ = app.notification().on_action(move |action| {
                if action.action_id() == "tap" {
                    desktop::on_notification_click(&handle, action.notification().map(|n| n.id()));
                }
            });
            let tray = match build_tray(app) {
                Ok(()) => {
                    app.state::<TrayReady>().0.store(true, Ordering::SeqCst);
                    true
                }
                Err(e) => {
                    eprintln!("system tray unavailable, closing the window will quit: {e}");
                    false
                }
            };
            // The main window is created hidden (tauri.conf.json) so a sign-in start never flashes it. Show it
            // unless we were started with --minimized and there is a tray icon to bring it back from.
            let minimized = std::env::args().any(|a| a == MINIMIZED_ARG);
            if !(minimized && tray) {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == desktop::mini::LABEL {
                match event {
                    WindowEvent::Focused(focused) => desktop::mini::on_focus_change(window.app_handle(), *focused),
                    // Forget what it showed (look-up text) as soon as the window is gone.
                    WindowEvent::Destroyed if window.app_handle().get_webview_window(desktop::mini::LABEL).is_none() => {
                        window.app_handle().state::<desktop::Desktop>().set_mini_request(None)
                    }
                    _ => {}
                }
                return;
            }
            // Closing the main window hides it to the tray so reminders and hotkeys keep working. Without a
            // tray there would be no way back, so the close goes ahead and the app exits.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.app_handle().state::<TrayReady>().0.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
