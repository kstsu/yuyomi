// App commands are listed here so each window only gets the ones its capability grants
// (capabilities/default.json for the main window, capabilities/mini.json for the mini window).
const COMMANDS: &[&str] = &[
    "whisper_status",
    "whisper_setup",
    "transcribe",
    "tts_status",
    "tts_setup",
    "tts_delete",
    "tts_speak",
    "audio_fetch",
    "audio_clear_native",
    "save_png",
    "save_json",
    "deck_import_pick",
    "decks_read",
    "decks_write",
    "decks_set_aside",
    "progress_read",
    "progress_write",
    "progress_copy_unreadable",
    "desktop_configure",
    "desktop_status",
    "hotkeys_pause",
    "autostart_get",
    "autostart_set",
    "mini_init",
    "mini_ready",
    "mini_close",
    "mini_open_main",
    "mini_send",
    "quit_ready",
];

fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)))
        .expect("failed to run tauri-build");
}
