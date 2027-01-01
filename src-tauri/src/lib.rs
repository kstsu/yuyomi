// Note: the Tauri identifier in tauri.conf.json (com.learnjapanese.desktop) keeps the pre-rename name on purpose.
// It decides the app data folder, so changing it would hide saved progress and downloaded models.
mod anki;
mod cache;
mod deck_store;
mod desktop;
mod engines;
mod export;
mod install;
mod net;
mod progress_store;
mod safe_file;
mod sherpa;
mod tts;
mod whisper;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, Emitter, Manager, WindowEvent,
};
use tauri_plugin_notification::NotificationExt;

/// The Mac menu bar. Tauri's own Quit exits at once, so this one saves first. The Edit items make Cmd+C, Cmd+V and
/// the others work in text fields.
#[cfg(target_os = "macos")]
fn mac_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    use tauri::menu::Submenu;
    let quit = MenuItem::with_id(app, "quit", "Quit yuyomi", true, Some("Cmd+Q"))?;
    let line = PredefinedMenuItem::separator(app)?;
    let main = Submenu::with_items(
        app,
        "yuyomi",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &line,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &line,
            &quit,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &line,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &PredefinedMenuItem::fullscreen(app, None)?,
            &line,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;
    Menu::with_items(app, &[&main, &edit, &window])
}

/// WebKitGTK keeps the microphone off unless the app turns it on, and asks the app about every use. The page is
/// yuyomi's own, and it only records while the user practises speaking.
#[cfg(target_os = "linux")]
fn allow_microphone(app: &App) {
    use webkit2gtk::{glib::prelude::Cast, PermissionRequestExt, SettingsExt, UserMediaPermissionRequest, UserMediaPermissionRequestExt, WebViewExt};
    let Some(window) = app.get_webview_window("main") else { return };
    let result = window.with_webview(|webview| {
        let view = webview.inner();
        if let Some(settings) = WebViewExt::settings(&view) {
            settings.set_enable_media_stream(true);
        }
        view.connect_permission_request(|_, request| {
            let microphone = request.downcast_ref::<UserMediaPermissionRequest>().is_some_and(|r| r.is_for_audio_device() && !r.is_for_video_device());
            if microphone {
                request.allow();
            }
            microphone
        });
    });
    if let Err(e) = result {
        eprintln!("the microphone could not be turned on: {e}");
    }
}

/// Passed by the "start when I sign in" entry: start hidden in the tray.
const MINIMIZED_ARG: &str = "--minimized";

/// Set once the tray icon exists; closing the window only hides it to the tray in that case.
struct TrayReady(AtomicBool);

/// Set once Quit was chosen in the tray.
#[derive(Default)]
struct Quitting(AtomicBool);

/// Asks the main window to write pending progress before the app exits (see src/lib/storage.ts).
const QUIT_EVENT: &str = "app:quit-requested";
/// Exit anyway if the main window has not confirmed by then (still loading, or not answering).
const QUIT_SAVE_WAIT: Duration = Duration::from_secs(5);

/// Tray "Quit": saving is debounced in the webview, so let it write the last change first. The main window
/// answers with `quit_ready`; choosing Quit again, or the time limit, exits without waiting.
fn request_quit(app: &tauri::AppHandle) {
    if app.state::<Quitting>().0.swap(true, Ordering::SeqCst) || app.get_webview_window("main").is_none() {
        app.exit(0);
        return;
    }
    if let Err(e) = app.emit_to("main", QUIT_EVENT, ()) {
        eprintln!("could not ask the main window to save before quitting: {e}");
        app.exit(0);
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(QUIT_SAVE_WAIT).await;
        eprintln!("the main window did not confirm saving in time; quitting anyway");
        app.exit(0);
    });
}

/// The main window has written its pending progress after a tray Quit.
#[tauri::command]
fn quit_ready(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() != "main" || !app.state::<Quitting>().0.load(Ordering::SeqCst) {
        return Err("Not quitting.".into());
    }
    app.exit(0);
    Ok(())
}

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
        .tooltip("yuyomi")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "study" => show_main(app, Some("study-now")),
            "quick" => desktop::quick_review(app),
            "lookup" => desktop::lookup(app, false),
            "open" => show_main(app, None),
            "quit" => request_quit(app),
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
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.menu(mac_menu).on_menu_event(|app, event| {
        if event.id.as_ref() == "quit" {
            request_quit(app);
        }
    });
    builder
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
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(http)
        .manage(install::Busy::default())
        .manage(tts::TtsState::default())
        .manage(TrayReady(AtomicBool::new(false)))
        .manage(Quitting::default())
        .manage(desktop::Desktop::default())
        .manage(deck_store::DeckFiles::default())
        .manage(progress_store::ProgressWriteLock::default())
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
            export::save_json,
            anki::deck_import_pick,
            deck_store::decks_read,
            deck_store::decks_write,
            deck_store::decks_set_aside,
            progress_store::progress_read,
            progress_store::progress_write,
            progress_store::progress_copy_unreadable,
            desktop::desktop_configure,
            desktop::desktop_status,
            desktop::hotkeys_pause,
            desktop::autostart_get,
            desktop::autostart_set,
            desktop::mini::mini_init,
            desktop::mini::mini_ready,
            desktop::mini::mini_close,
            desktop::mini::mini_open_main,
            desktop::mini::mini_send,
            quit_ready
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
            #[cfg(target_os = "linux")]
            allow_microphone(app);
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
                    WindowEvent::CloseRequested { .. } => desktop::mini::on_close_requested(window.app_handle()),
                    // Forget what it showed (look-up text) as soon as the window is gone.
                    WindowEvent::Destroyed => desktop::mini::on_destroyed(window.app_handle()),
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
        .build(tauri::generate_context!())
        .expect("error while starting yuyomi")
        .run(|_app, _event| {
            // Clicking the Dock icon brings back a window that was closed to the menu bar.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { has_visible_windows: false, .. } = _event {
                show_main(_app, None);
            }
        });
}
