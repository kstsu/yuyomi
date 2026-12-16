//! Desktop features: global hotkeys (quick review #30, look up #31), study nudges and the daily reminder (#32), and
//! start with Windows (#33).
//!
//! The main webview stays the only owner of settings and progress. It pushes what Rust needs with
//! `desktop_configure` (settings) and `desktop_status` (due times, today's reviews); Rust registers the hotkeys,
//! opens the mini window and runs one coarse timer for notifications, so no JavaScript interval keeps the hidden
//! renderer busy.

mod capture;
pub mod deinflect;
pub mod hotkey;
pub mod mini;
pub mod nudge;
mod platform;
pub mod selection;

use mini::{Notice, Placement, Problem, Request};
use nudge::{NudgeSettings, ReminderDecision, ReminderSettings};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt;

/// Notification ids, so a click can be told apart.
pub const NUDGE_ID: i32 = 3001;
pub const REMINDER_ID: i32 = 3002;
/// The scheduler looks at nudges this often. Coarse on purpose: nothing here needs to be punctual.
const TICK_SECS: i64 = 300;
/// Most due times the webview may send; more cards than this are reported as this many.
const MAX_DUE_TIMES: usize = 5000;

// ---- what the main webview sends -------------------------------------------------------------------------------

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyConfig {
    pub enabled: bool,
    pub hotkey: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NudgeConfig {
    pub enabled: bool,
    pub max_per_day: u32,
    pub gap_minutes: u32,
    pub quiet_start: String,
    pub quiet_end: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderConfig {
    pub enabled: bool,
    pub time: String,
    pub goal_reviews: u32,
    pub goal_minutes: u32,
}

/// Look of the mini window, and the language to search when the selection's script says nothing.
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Appearance {
    pub theme: String,
    pub accent: String,
    pub language: String,
}

impl Default for Appearance {
    fn default() -> Self {
        Self { theme: "system".into(), accent: "#c8372d".into(), language: "ja".into() }
    }
}

impl Appearance {
    /// Unknown values fall back to the defaults (the mini page also re-checks them).
    fn validated(self) -> Self {
        let d = Self::default();
        let accent_ok = self.accent.len() == 7
            && self.accent.starts_with('#')
            && self.accent[1..].chars().all(|c| c.is_ascii_hexdigit());
        Self {
            theme: if ["system", "dark", "light"].contains(&self.theme.as_str()) { self.theme } else { d.theme },
            accent: if accent_ok { self.accent.to_ascii_lowercase() } else { d.accent },
            language: if ["ja", "ko"].contains(&self.language.as_str()) { self.language } else { d.language },
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopConfig {
    pub quick_review: HotkeyConfig,
    pub lookup: HotkeyConfig,
    pub nudges: NudgeConfig,
    pub reminder: ReminderConfig,
    pub appearance: Appearance,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyStatus {
    /// Due times of the active language's cards, epoch milliseconds.
    pub due_at: Vec<i64>,
    /// The webview's day key for `reviews_today`.
    pub day: String,
    pub reviews_today: u32,
    pub reminder_sent_on: Option<String>,
}

/// Registration result per hotkey: None = fine (or turned off), Some(message) = shown under the field.
#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HotkeyReport {
    pub quick_review: Option<String>,
    pub lookup: Option<String>,
}

// ---- state -----------------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Action {
    QuickReview,
    Lookup,
}

#[derive(Default)]
struct Slot {
    enabled: bool,
    desired: Option<Shortcut>,
    /// Why `desired` is None although enabled (invalid string, same keys as the other action).
    invalid: Option<String>,
    registered: Option<Shortcut>,
    error: Option<String>,
}

/// Pauses of the hotkeys while Settings records new keys. A count rather than a flag: each pause is matched by
/// one resume, and the two may arrive in either order (async commands, React running an effect twice), so the
/// hotkeys come back once every pause has been resumed instead of whichever call arrived last winning.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
struct PauseCount(i32);

impl PauseCount {
    fn apply(&mut self, paused: bool) {
        self.0 = if paused { self.0.saturating_add(1) } else { self.0.saturating_sub(1) };
    }

    fn is_paused(self) -> bool {
        self.0 > 0
    }
}

#[derive(Default)]
struct Inner {
    configured: bool,
    nudges: NudgeSettings,
    reminder: Option<ReminderSettings>,
    reminder_goal_minutes: u32,
    appearance: Appearance,
    quick: Slot,
    lookup: Slot,
    pause: PauseCount,
    due_at: Vec<i64>,
    status_day: String,
    reviews_today: u32,
    reminder_sent_on: Option<String>,
    has_status: bool,
    /// Check the reminder soon (settings or status just arrived), instead of waiting for the next tick.
    reminder_check_soon: bool,
    nudge_day: String,
    nudges_sent: u32,
    /// Epoch seconds of the last nudge, reminder or quick review.
    last_prompt: Option<i64>,
    next_full_tick: i64,
    mini: mini::MiniSlot,
}

pub struct Desktop {
    inner: Mutex<Inner>,
    /// Serializes hotkey (un)registration; never held by code that runs on the main thread.
    registering: Mutex<()>,
    wake: tokio::sync::Notify,
    lookup_busy: Arc<AtomicBool>,
    started_at: i64,
}

/// Held while a look-up captures the selection. Dropping it (also when the capture panics) allows the next look-up.
struct LookupBusy(Arc<AtomicBool>);

impl LookupBusy {
    /// None when a look-up is already running.
    fn acquire(flag: &Arc<AtomicBool>) -> Option<Self> {
        (!flag.swap(true, Ordering::SeqCst)).then(|| Self(Arc::clone(flag)))
    }
}

impl Drop for LookupBusy {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

impl Default for Desktop {
    fn default() -> Self {
        Self {
            inner: Mutex::default(),
            registering: Mutex::default(),
            wake: tokio::sync::Notify::new(),
            lookup_busy: Arc::default(),
            started_at: now_secs(),
        }
    }
}

fn now_secs() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

fn minutes_since(then: Option<i64>, now: i64) -> Option<u64> {
    then.map(|t| ((now - t).max(0) / 60) as u64)
}

impl Desktop {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Stores what the mini window should show next; returns the request's number.
    pub fn set_mini_request(&self, r: Request) -> u64 {
        self.lock().mini.set(r)
    }

    pub fn mini_request(&self) -> Option<Request> {
        self.lock().mini.request().cloned()
    }

    /// Number of the newest request.
    pub fn mini_gen(&self) -> u64 {
        self.lock().mini.gen()
    }

    /// Forgets the request if it is number `gen` or older; a newer one is kept.
    pub fn clear_mini_request_upto(&self, gen: u64) {
        self.lock().mini.clear_upto(gen);
    }

    pub fn appearance(&self) -> Appearance {
        self.lock().appearance.clone()
    }

    fn action_for(&self, shortcut: &Shortcut) -> Option<Action> {
        let inner = self.lock();
        if inner.quick.registered.as_ref() == Some(shortcut) {
            Some(Action::QuickReview)
        } else if inner.lookup.registered.as_ref() == Some(shortcut) {
            Some(Action::Lookup)
        } else {
            None
        }
    }

    fn mark_prompt(&self) {
        self.lock().last_prompt = Some(now_secs());
    }
}

// ---- hotkeys ---------------------------------------------------------------------------------------------------

/// Parses both hotkey settings into their slots; the same keys for both actions are refused for look-up.
fn plan_hotkeys(inner: &mut Inner, quick: &HotkeyConfig, lookup: &HotkeyConfig) {
    for (slot, cfg) in [(&mut inner.quick, quick), (&mut inner.lookup, lookup)] {
        slot.enabled = cfg.enabled;
        match hotkey::parse(&cfg.hotkey) {
            Ok(h) => {
                slot.desired = Some(h.to_shortcut());
                slot.invalid = None;
            }
            Err(e) => {
                slot.desired = None;
                slot.invalid = Some(format!("These keys can't be used: {e}."));
            }
        }
    }
    if inner.quick.enabled && inner.lookup.enabled && inner.quick.desired.is_some() && inner.quick.desired == inner.lookup.desired {
        inner.lookup.desired = None;
        inner.lookup.invalid = Some("Quick review already uses these keys. Pick other keys.".into());
    }
}

fn report(inner: &Inner) -> HotkeyReport {
    let msg = |s: &Slot| if s.enabled { s.invalid.clone().or_else(|| s.error.clone()) } else { None };
    HotkeyReport { quick_review: msg(&inner.quick), lookup: msg(&inner.lookup) }
}

/// Brings the OS registrations in line with the slots. The state lock is not held while the plugin runs (it
/// waits for the main thread, which may itself be handling a hotkey and need the lock).
fn apply_hotkeys(app: &AppHandle) -> HotkeyReport {
    let desktop = app.state::<Desktop>();
    let _serial = desktop.registering.lock().unwrap_or_else(|e| e.into_inner());
    let shortcuts = app.global_shortcut();
    for which in [Action::QuickReview, Action::Lookup] {
        let (registered, target) = {
            let mut inner = desktop.lock();
            let paused = inner.pause.is_paused();
            let slot = if which == Action::QuickReview { &mut inner.quick } else { &mut inner.lookup };
            let target = if slot.enabled && !paused { slot.desired } else { None };
            if slot.registered == target {
                continue;
            }
            (slot.registered.take(), target)
        };
        if let Some(old) = registered {
            if let Err(e) = shortcuts.unregister(old) {
                eprintln!("could not unregister a hotkey: {e}");
            }
        }
        let (now, error) = match target {
            None => (None, None),
            Some(t) => match shortcuts.register(t) {
                Ok(()) => (Some(t), None),
                Err(e) => {
                    eprintln!("could not register a hotkey: {e}");
                    (None, Some("Windows refused these keys; another app probably uses them. Pick other keys.".to_string()))
                }
            },
        };
        let mut inner = desktop.lock();
        let slot = if which == Action::QuickReview { &mut inner.quick } else { &mut inner.lookup };
        slot.registered = now;
        slot.error = error;
    }
    let result = report(&desktop.lock());
    result
}

/// Global shortcut handler (runs on the main thread: only quick work here).
pub fn on_shortcut(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    match app.state::<Desktop>().action_for(shortcut) {
        Some(Action::QuickReview) => quick_review(app),
        Some(Action::Lookup) => lookup(app, true),
        None => {}
    }
}

pub fn quick_review(app: &AppHandle) {
    app.state::<Desktop>().mark_prompt();
    mini::open(app, Request::Review, Placement::Corner);
}

/// What the look-up window should show for a capture result. Pure, for tests.
pub fn lookup_request(captured: platform::Captured, from_selection: bool) -> Request {
    use platform::CaptureError as E;
    let restore_notice = captured.restore_failed.then_some(Notice::ClipboardNotRestored);
    let (nothing, problem_notice) = match (captured.from_terminal, from_selection) {
        (true, _) => (Problem::Terminal, None),
        (false, true) => (Problem::NoSelection, restore_notice),
        (false, false) => (Problem::EmptyClipboard, restore_notice),
    };
    let notice = if captured.from_terminal { Some(Notice::FromTerminal) } else { restore_notice };
    let problem = |problem| Request::LookupProblem { problem, notice: restore_notice };
    match captured.text {
        Ok(Some(raw)) => match selection::sanitize(&raw) {
            Some(q) => {
                let lang = selection::detect(&q.text);
                let candidates = match lang {
                    Some(selection::Lang::Ja) => deinflect::japanese(&q.text),
                    Some(selection::Lang::Ko) => deinflect::korean(&q.text),
                    None => Vec::new(),
                };
                Request::Lookup { text: q.text, truncated: q.truncated, lang, candidates, notice }
            }
            None => Request::LookupProblem { problem: nothing, notice: problem_notice },
        },
        Ok(None) => Request::LookupProblem { problem: nothing, notice: problem_notice },
        Err(E::Busy) => problem(Problem::ClipboardBusy),
        Err(E::TooLarge | E::Unrestorable) => problem(Problem::ClipboardKept),
        Err(E::Unsupported) => problem(Problem::Unsupported),
    }
}

/// Look-up: copy the selection (hotkey) or read the clipboard (tray), then show the result near the cursor.
pub fn lookup(app: &AppHandle, from_selection: bool) {
    let desktop = app.state::<Desktop>();
    let Some(busy) = LookupBusy::acquire(&desktop.lookup_busy) else {
        return; // a capture is already running
    };
    let cursor = app.cursor_position().ok();
    #[cfg(windows)]
    let owner = app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map_or(0, |h| h.0 as isize);
    #[cfg(not(windows))]
    let owner = 0isize;
    let app = app.clone();
    let placement = cursor.map_or(Placement::Corner, Placement::NearCursor);
    tauri::async_runtime::spawn_blocking(move || {
        let (captured, late) = if from_selection {
            platform::capture_selection(owner)
        } else {
            (platform::Captured::plain(platform::read_clipboard_text(owner)), None)
        };
        // A newer look-up may start while this one still watches for a late copy (platform.rs coordinates them).
        drop(busy);
        mini::open(&app, lookup_request(captured, from_selection), placement);
        // The copy came after all (a slow app): show it, now that the user's clipboard is back.
        if let Some(captured) = late.and_then(platform::LateCopy::wait) {
            mini::open(&app, lookup_request(captured, true), placement);
        }
    });
}

// ---- commands --------------------------------------------------------------------------------------------------

/// Settings from the main webview. Hotkeys are (re-)registered live; the report says which ones failed.
#[tauri::command]
pub async fn desktop_configure(app: AppHandle, config: DesktopConfig) -> Result<HotkeyReport, String> {
    apply_config(&mut app.state::<Desktop>().lock(), config);
    app.state::<Desktop>().wake.notify_one();
    Ok(apply_hotkeys(&app))
}

/// Takes over the settings from the main window (hotkeys are registered by the caller).
fn apply_config(inner: &mut Inner, config: DesktopConfig) {
    plan_hotkeys(inner, &config.quick_review, &config.lookup);
    // The main window sends its settings when it (re)loads: a pause left over from a page that reloaded while
    // recording keys would otherwise keep the hotkeys off until kotoba restarts.
    inner.pause = PauseCount::default();
    let n = &config.nudges;
    inner.nudges = NudgeSettings {
        enabled: n.enabled,
        max_per_day: n.max_per_day,
        gap_minutes: n.gap_minutes,
        quiet_start: nudge::parse_hhmm(&n.quiet_start).unwrap_or(22 * 60),
        quiet_end: nudge::parse_hhmm(&n.quiet_end).unwrap_or(8 * 60),
    }
    .clamped();
    let r = &config.reminder;
    inner.reminder = nudge::parse_hhmm(&r.time).map(|minute| ReminderSettings { enabled: r.enabled, minute, goal_reviews: r.goal_reviews.max(1) });
    inner.reminder_goal_minutes = r.goal_minutes.clamp(1, 240);
    inner.appearance = config.appearance.validated();
    inner.configured = true;
    inner.reminder_check_soon = true;
}

/// Earliest first, then cut: the cap must drop the latest times, whatever order they arrived in.
fn sort_and_cap(due_at: &mut Vec<i64>) {
    due_at.sort_unstable();
    due_at.truncate(MAX_DUE_TIMES);
}

/// Due times and today's reviews from the main webview, sent when they change.
#[tauri::command]
pub fn desktop_status(state: tauri::State<'_, Desktop>, mut status: StudyStatus) {
    sort_and_cap(&mut status.due_at);
    {
        let mut inner = state.lock();
        inner.due_at = status.due_at;
        inner.status_day = status.day;
        inner.reviews_today = status.reviews_today;
        inner.reminder_sent_on = status.reminder_sent_on.filter(|d| d.len() == 10);
        inner.has_status = true;
        inner.reminder_check_soon = true;
    }
    state.wake.notify_one();
}

/// Turns the hotkeys off while Settings records new keys (so pressing the current keys reaches the page). Each
/// `paused: true` must be matched by one `paused: false`; see PauseCount.
#[tauri::command]
pub async fn hotkeys_pause(app: AppHandle, paused: bool) -> Result<HotkeyReport, String> {
    app.state::<Desktop>().lock().pause.apply(paused);
    Ok(apply_hotkeys(&app))
}

#[tauri::command]
pub fn autostart_get(app: AppHandle) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    app.autolaunch().is_enabled().map_err(|e| {
        eprintln!("autostart: {e}");
        "Windows did not say whether kotoba starts at sign-in.".to_string()
    })
}

#[tauri::command]
pub fn autostart_set(app: AppHandle, enabled: bool) -> Result<bool, String> {
    use tauri_plugin_autostart::ManagerExt;
    let manager = app.autolaunch();
    let result = if enabled { manager.enable() } else { manager.disable() };
    result.map_err(|e| {
        eprintln!("autostart: {e}");
        "Windows did not accept the change. Try again, or check Startup apps in Windows Settings.".to_string()
    })?;
    manager.is_enabled().map_err(|e| e.to_string())
}

// ---- notifications ---------------------------------------------------------------------------------------------

fn notify(app: &AppHandle, id: i32, title: &str, body: &str) {
    if let Err(e) = app.notification().builder().id(id).title(title).body(body).show() {
        eprintln!("notification failed: {e}");
    }
}

/// Clicking a nudge opens quick review; clicking the reminder opens kotoba on Today.
pub fn on_notification_click(app: &AppHandle, id: Option<i32>) {
    match id {
        Some(NUDGE_ID) => quick_review(app),
        Some(REMINDER_ID) => crate::show_main(app, Some("dashboard")),
        _ => crate::show_main(app, None),
    }
}

/// How long to sleep and whether the wake-up is a full tick (nudges) or only a reminder check.
/// The next full tick is never more than TICK_SECS away: if the clock was set back, a tick planned by the old
/// time would otherwise be hours ahead and nudges would stop until then.
fn plan_wake(inner: &mut Inner, now: i64, minute_of_day: u32, today: &str) -> (u64, bool) {
    if inner.next_full_tick == 0 || inner.next_full_tick > now + TICK_SECS {
        inner.next_full_tick = now + TICK_SECS;
    }
    let until_full = (inner.next_full_tick - now).clamp(0, TICK_SECS);
    let reminder = inner.reminder.filter(|r| r.enabled && inner.reminder_sent_on.as_deref() != Some(today));
    let until_reminder = reminder.and_then(|r| {
        if inner.reminder_check_soon {
            Some(2)
        } else if minute_of_day < r.minute {
            Some(i64::from(r.minute - minute_of_day) * 60)
        } else {
            None
        }
    });
    match until_reminder {
        Some(r) if r < until_full => (r as u64, false),
        _ => (until_full as u64, true),
    }
}

/// The single coarse timer behind nudges and the daily reminder.
pub fn spawn_scheduler(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let desktop = app.state::<Desktop>();
        loop {
            let local = platform::local_now();
            let (wait, full) = plan_wake(&mut desktop.lock(), now_secs(), local.minute_of_day, &local.day);
            tokio::select! {
                _ = tokio::time::sleep(Duration::from_secs(wait.max(1))) => tick(&app, full),
                _ = desktop.wake.notified() => {}
            }
        }
    });
}

fn tick(app: &AppHandle, full: bool) {
    let desktop = app.state::<Desktop>();
    let local = platform::local_now();
    let now = now_secs();

    // The daily reminder.
    let reminder = {
        let mut inner = desktop.lock();
        inner.reminder_check_soon = false;
        if !(inner.configured && inner.has_status) {
            None
        } else {
            inner.reminder.map(|r| {
                let reviews = if inner.status_day == local.day { inner.reviews_today } else { 0 };
                let d = nudge::reminder_decision(&r, &inner.nudges, &local.day, inner.reminder_sent_on.as_deref(), local.minute_of_day, reviews, minutes_since(inner.last_prompt, now));
                if matches!(d, ReminderDecision::Send | ReminderDecision::Handled) {
                    inner.reminder_sent_on = Some(local.day.clone());
                    if d == ReminderDecision::Send {
                        inner.last_prompt = Some(now);
                    }
                }
                (d, inner.reminder_goal_minutes)
            })
        }
    };
    if let Some((d, minutes)) = reminder {
        if d == ReminderDecision::Send {
            notify(app, REMINDER_ID, "Time to study!", &format!("Keep your streak going: study for {minutes} minutes today."));
        }
        if matches!(d, ReminderDecision::Send | ReminderDecision::Handled) {
            let _ = app.emit_to("main", "reminder-handled", local.day.clone());
        }
    }
    if !full {
        return;
    }

    // Nudges. The OS queries run without the lock.
    let in_app = app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false));
    let (idle, presence) = (platform::idle_secs(), platform::presence());
    let send = {
        let mut inner = desktop.lock();
        inner.next_full_tick = now + TICK_SECS;
        if inner.nudge_day != local.day {
            inner.nudge_day = local.day.clone();
            inner.nudges_sent = 0;
        }
        if !(inner.configured && inner.has_status) {
            None
        } else {
            let due = nudge::count_due(&inner.due_at, now * 1000);
            let inputs = nudge::NudgeInputs {
                minute_of_day: local.minute_of_day,
                due,
                idle_secs: idle,
                presence,
                in_app,
                sent_today: inner.nudges_sent,
                since_last_prompt_min: minutes_since(inner.last_prompt, now),
                since_start_min: ((now - desktop.started_at).max(0) / 60) as u64,
            };
            nudge::nudge_decision(&inner.nudges, &inputs).ok().map(|()| {
                inner.nudges_sent += 1;
                inner.last_prompt = Some(now);
                due
            })
        }
    };
    if let Some(due) = send {
        let (title, body) = nudge::nudge_text(due);
        notify(app, NUDGE_ID, &title, &body);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg(enabled: bool, hotkey: &str) -> HotkeyConfig {
        HotkeyConfig { enabled, hotkey: hotkey.into() }
    }

    #[test]
    fn keeps_the_earliest_due_times_when_over_the_cap() {
        let mut due: Vec<i64> = (0..MAX_DUE_TIMES as i64 + 3).rev().collect();
        sort_and_cap(&mut due);
        assert_eq!(due.len(), MAX_DUE_TIMES);
        assert_eq!((due[0], due[MAX_DUE_TIMES - 1]), (0, MAX_DUE_TIMES as i64 - 1));
    }

    #[test]
    fn plans_valid_hotkeys_and_reports_invalid_ones() {
        let mut inner = Inner::default();
        plan_hotkeys(&mut inner, &cfg(true, "Ctrl+Alt+K"), &cfg(true, "Ctrl+L"));
        assert!(inner.quick.desired.is_some());
        assert!(inner.lookup.desired.is_none());
        let r = report(&inner);
        assert_eq!(r.quick_review, None);
        assert!(r.lookup.unwrap().contains("at least two"));
    }

    #[test]
    fn refuses_the_same_keys_twice() {
        let mut inner = Inner::default();
        plan_hotkeys(&mut inner, &cfg(true, "Ctrl+Alt+K"), &cfg(true, "alt+ctrl+k"));
        assert!(inner.lookup.desired.is_none());
        assert!(report(&inner).lookup.unwrap().contains("Quick review already uses"));
        // Only a conflict when both are on.
        plan_hotkeys(&mut inner, &cfg(false, "Ctrl+Alt+K"), &cfg(true, "Ctrl+Alt+K"));
        assert!(inner.lookup.desired.is_some());
    }

    #[test]
    fn a_disabled_hotkey_reports_nothing() {
        let mut inner = Inner::default();
        plan_hotkeys(&mut inner, &cfg(false, "nonsense"), &cfg(false, ""));
        assert_eq!(report(&inner), HotkeyReport::default());
    }

    #[test]
    fn hotkeys_resume_once_every_pause_is_resumed() {
        let mut p = PauseCount::default();
        p.apply(true);
        p.apply(true); // an effect run twice
        p.apply(false);
        assert!(p.is_paused());
        p.apply(false);
        assert!(!p.is_paused());
    }

    #[test]
    fn a_resume_arriving_before_its_pause_leaves_the_hotkeys_on() {
        let mut p = PauseCount::default();
        p.apply(false);
        p.apply(true);
        assert!(!p.is_paused());
    }

    fn config() -> DesktopConfig {
        DesktopConfig {
            quick_review: cfg(true, "Ctrl+Alt+K"),
            lookup: cfg(true, "Ctrl+Alt+L"),
            nudges: NudgeConfig { enabled: true, max_per_day: 3, gap_minutes: 60, quiet_start: "22:00".into(), quiet_end: "08:00".into() },
            reminder: ReminderConfig { enabled: true, time: "19:00".into(), goal_reviews: 20, goal_minutes: 10 },
            appearance: Appearance::default(),
        }
    }

    #[test]
    fn configure_clears_a_pause_left_over_from_a_reload() {
        let mut inner = Inner::default();
        inner.pause.apply(true);
        apply_config(&mut inner, config());
        assert!(!inner.pause.is_paused());
        assert!(inner.configured);
    }

    #[test]
    fn appearance_is_validated() {
        let a = Appearance { theme: "neon".into(), accent: "red; x".into(), language: "fr".into() }.validated();
        assert_eq!(a, Appearance::default());
        let a = Appearance { theme: "dark".into(), accent: "#AABBCC".into(), language: "ko".into() }.validated();
        assert_eq!((a.theme.as_str(), a.accent.as_str(), a.language.as_str()), ("dark", "#aabbcc", "ko"));
    }

    fn captured(text: Result<Option<String>, platform::CaptureError>) -> platform::Captured {
        platform::Captured::plain(text)
    }

    fn problem(problem: Problem) -> Request {
        Request::LookupProblem { problem, notice: None }
    }

    #[test]
    fn lookup_requests_from_capture_results() {
        match lookup_request(captured(Ok(Some("  「食べました」 ".into()))), true) {
            Request::Lookup { text, lang, candidates, truncated, notice } => {
                assert_eq!(text, "食べました");
                assert_eq!(lang, Some(selection::Lang::Ja));
                assert!(candidates.iter().any(|c| c == "食べる"));
                assert!(!truncated);
                assert_eq!(notice, None);
            }
            other => panic!("{other:?}"),
        }
        assert_eq!(lookup_request(captured(Ok(None)), true), problem(Problem::NoSelection));
        assert_eq!(lookup_request(captured(Ok(Some("\u{200B} ".into()))), false), problem(Problem::EmptyClipboard));
        assert_eq!(lookup_request(captured(Err(platform::CaptureError::TooLarge)), true), problem(Problem::ClipboardKept));
        assert_eq!(lookup_request(captured(Err(platform::CaptureError::Busy)), true), problem(Problem::ClipboardBusy));
        match lookup_request(captured(Ok(Some("water".into()))), false) {
            Request::Lookup { lang, candidates, .. } => assert!(lang.is_none() && candidates.is_empty()),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn a_clipboard_that_was_not_put_back_is_reported() {
        let lost = |text| platform::Captured { restore_failed: true, ..captured(text) };
        match lookup_request(lost(Ok(Some("食べる".into()))), true) {
            Request::Lookup { notice, .. } => assert_eq!(notice, Some(Notice::ClipboardNotRestored)),
            other => panic!("{other:?}"),
        }
        let busy = lookup_request(lost(Err(platform::CaptureError::Busy)), true);
        assert_eq!(busy, Request::LookupProblem { problem: Problem::ClipboardBusy, notice: Some(Notice::ClipboardNotRestored) });
        assert_eq!(lookup_request(lost(Ok(None)), true), Request::LookupProblem { problem: Problem::NoSelection, notice: Some(Notice::ClipboardNotRestored) });
    }

    #[test]
    fn a_terminal_look_up_uses_the_clipboard_and_says_so() {
        let term = |text| platform::Captured { from_terminal: true, ..captured(text) };
        match lookup_request(term(Ok(Some("勉強".into()))), true) {
            Request::Lookup { text, notice, .. } => {
                assert_eq!(text, "勉強");
                assert_eq!(notice, Some(Notice::FromTerminal));
            }
            other => panic!("{other:?}"),
        }
        assert_eq!(lookup_request(term(Ok(None)), true), problem(Problem::Terminal));
        assert_eq!(lookup_request(term(Ok(Some(" ".into()))), true), problem(Problem::Terminal));
    }

    #[test]
    fn a_second_look_up_is_refused_while_the_first_holds_the_guard() {
        let flag: Arc<AtomicBool> = Arc::default();
        let first = LookupBusy::acquire(&flag);
        assert!(first.is_some());
        assert!(LookupBusy::acquire(&flag).is_none());
        // A refused try must not free the flag for a third one.
        assert!(LookupBusy::acquire(&flag).is_none());
        drop(first);
        assert!(LookupBusy::acquire(&flag).is_some());
    }

    #[test]
    fn the_guard_is_released_when_the_capture_panics() {
        let flag: Arc<AtomicBool> = Arc::default();
        let held = Arc::clone(&flag);
        let result = std::panic::catch_unwind(move || {
            let _busy = LookupBusy::acquire(&held).unwrap();
            panic!("capture failed");
        });
        assert!(result.is_err());
        assert!(LookupBusy::acquire(&flag).is_some());
    }

    #[test]
    fn wakes_for_the_reminder_before_the_next_full_tick() {
        let mut inner = Inner {
            reminder: Some(ReminderSettings { enabled: true, minute: 19 * 60, goal_reviews: 20 }),
            next_full_tick: 1000 + TICK_SECS,
            ..Inner::default()
        };
        assert_eq!(plan_wake(&mut inner, 1000, 19 * 60 - 2, "d"), (120, false));
        // After the reminder time (and not checking soon) only full ticks remain.
        assert_eq!(plan_wake(&mut inner, 1000, 19 * 60 + 5, "d"), (TICK_SECS as u64, true));
        inner.reminder_check_soon = true;
        assert_eq!(plan_wake(&mut inner, 1000, 19 * 60 + 5, "d"), (2, false));
        inner.reminder_sent_on = Some("d".into());
        assert_eq!(plan_wake(&mut inner, 1000, 19 * 60 + 5, "d"), (TICK_SECS as u64, true));
    }

    #[test]
    fn a_clock_set_back_never_delays_the_next_tick_past_one_interval() {
        let mut inner = Inner { next_full_tick: 100_000 + TICK_SECS, ..Inner::default() };
        // The clock jumps back three hours.
        let now = 100_000 - 3 * 3600;
        assert_eq!(plan_wake(&mut inner, now, 600, "d"), (TICK_SECS as u64, true));
        assert_eq!(inner.next_full_tick, now + TICK_SECS);
    }

    #[test]
    fn a_tick_already_due_wakes_at_once() {
        let mut inner = Inner { next_full_tick: 900, ..Inner::default() };
        assert_eq!(plan_wake(&mut inner, 1000, 600, "d"), (0, true));
        // A tick inside the interval is kept as planned.
        inner.next_full_tick = 1100;
        assert_eq!(plan_wake(&mut inner, 1000, 600, "d"), (100, true));
    }
}
