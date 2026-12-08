//! When to send a study nudge or the daily reminder. Pure functions, so every rule has a unit test; the scheduler in
//! mod.rs gathers the inputs (clock, idle time, Windows' "busy" state) and acts on the decision.

/// The user counts as "at the PC" when the last keyboard or mouse input is at most this old.
pub const IDLE_LIMIT_SECS: u64 = 120;
/// No nudge in the first minutes after kotoba starts (e.g. right after signing in to Windows).
pub const STARTUP_GRACE_MIN: u64 = 10;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NudgeSettings {
    pub enabled: bool,
    pub max_per_day: u32,
    pub gap_minutes: u32,
    /// Quiet hours as minutes after midnight; equal values mean "no quiet hours".
    pub quiet_start: u32,
    pub quiet_end: u32,
}

impl Default for NudgeSettings {
    fn default() -> Self {
        Self { enabled: false, max_per_day: 3, gap_minutes: 90, quiet_start: 22 * 60, quiet_end: 8 * 60 }
    }
}

impl NudgeSettings {
    /// Clamps values from the webview to the same ranges as the settings page (defense in depth).
    pub fn clamped(self) -> Self {
        Self {
            enabled: self.enabled,
            max_per_day: self.max_per_day.clamp(1, 12),
            gap_minutes: self.gap_minutes.clamp(15, 720),
            quiet_start: self.quiet_start.min(24 * 60 - 1),
            quiet_end: self.quiet_end.min(24 * 60 - 1),
        }
    }
}

/// What Windows says about the user (SHQueryUserNotificationState).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Presence {
    Available,
    /// Full-screen app, game, presentation mode or Focus/quiet time.
    Busy,
    /// Locked or screen saver.
    Away,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NudgeInputs {
    pub minute_of_day: u32,
    pub due: usize,
    pub idle_secs: u64,
    pub presence: Presence,
    /// kotoba's own window is visible and focused: the user is already studying.
    pub in_app: bool,
    pub sent_today: u32,
    /// Minutes since the last nudge, reminder or quick review, if any.
    pub since_last_prompt_min: Option<u64>,
    pub since_start_min: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Skip {
    Disabled,
    NothingDue,
    QuietHours,
    DailyLimit,
    TooSoon,
    StartingUp,
    Away,
    Idle,
    Busy,
    InApp,
}

/// True when `minute` falls in [start, end), wrapping past midnight when start > end (22:00-08:00).
pub fn in_quiet_hours(minute: u32, start: u32, end: u32) -> bool {
    match start.cmp(&end) {
        std::cmp::Ordering::Equal => false,
        std::cmp::Ordering::Less => minute >= start && minute < end,
        std::cmp::Ordering::Greater => minute >= start || minute < end,
    }
}

/// Ok(()) when a nudge may be sent now; otherwise the first rule that says no.
pub fn nudge_decision(s: &NudgeSettings, i: &NudgeInputs) -> Result<(), Skip> {
    if !s.enabled {
        return Err(Skip::Disabled);
    }
    if i.due == 0 {
        return Err(Skip::NothingDue);
    }
    if in_quiet_hours(i.minute_of_day, s.quiet_start, s.quiet_end) {
        return Err(Skip::QuietHours);
    }
    if i.sent_today >= s.max_per_day {
        return Err(Skip::DailyLimit);
    }
    if i.since_last_prompt_min.is_some_and(|m| m < u64::from(s.gap_minutes)) {
        return Err(Skip::TooSoon);
    }
    if i.since_start_min < STARTUP_GRACE_MIN {
        return Err(Skip::StartingUp);
    }
    match i.presence {
        Presence::Away => return Err(Skip::Away),
        Presence::Busy => return Err(Skip::Busy),
        Presence::Available => {}
    }
    if i.idle_secs > IDLE_LIMIT_SECS {
        return Err(Skip::Idle);
    }
    if i.in_app {
        return Err(Skip::InApp);
    }
    Ok(())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ReminderSettings {
    pub enabled: bool,
    /// Reminder time, minutes after midnight.
    pub minute: u32,
    pub goal_reviews: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReminderDecision {
    /// Nothing to do yet (off, before the time, or already handled today).
    Wait,
    /// The goal is already met: mark today as done without a notification (as before).
    Handled,
    /// A nudge went out recently: try again on a later tick so two notifications never arrive close together.
    Defer,
    Send,
}

/// The once-a-day reminder, unchanged from the old in-page version except that it now waits for the nudge gap.
pub fn reminder_decision(
    r: &ReminderSettings,
    nudges: &NudgeSettings,
    today: &str,
    sent_on: Option<&str>,
    minute_of_day: u32,
    reviews_today: u32,
    since_last_prompt_min: Option<u64>,
) -> ReminderDecision {
    if !r.enabled || sent_on == Some(today) || minute_of_day < r.minute {
        return ReminderDecision::Wait;
    }
    if reviews_today >= r.goal_reviews {
        return ReminderDecision::Handled;
    }
    if nudges.enabled && since_last_prompt_min.is_some_and(|m| m < u64::from(nudges.gap_minutes)) {
        return ReminderDecision::Defer;
    }
    ReminderDecision::Send
}

/// "HH:MM" (24-hour) to minutes after midnight.
pub fn parse_hhmm(s: &str) -> Option<u32> {
    let (h, m) = s.split_once(':')?;
    if h.len() != 2 || m.len() != 2 {
        return None;
    }
    let (h, m): (u32, u32) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

/// Cards due at `now_ms`, given due times (epoch ms) sorted ascending.
pub fn count_due(sorted_due_ms: &[i64], now_ms: i64) -> usize {
    sorted_due_ms.partition_point(|&t| t <= now_ms)
}

/// Title and body of a nudge.
pub fn nudge_text(due: usize) -> (String, String) {
    let title = if due == 1 { "1 card is due".to_string() } else { format!("{due} cards are due") };
    (title, "Got 30 seconds? Click to review them in a small window.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn on() -> NudgeSettings {
        NudgeSettings { enabled: true, ..NudgeSettings::default() }
    }

    fn ready() -> NudgeInputs {
        NudgeInputs {
            minute_of_day: 14 * 60,
            due: 3,
            idle_secs: 5,
            presence: Presence::Available,
            in_app: false,
            sent_today: 0,
            since_last_prompt_min: None,
            since_start_min: 60,
        }
    }

    #[test]
    fn quiet_hours_wrap_past_midnight() {
        let (s, e) = (22 * 60, 8 * 60);
        assert!(in_quiet_hours(23 * 60, s, e));
        assert!(in_quiet_hours(0, s, e));
        assert!(in_quiet_hours(7 * 60 + 59, s, e));
        assert!(!in_quiet_hours(8 * 60, s, e));
        assert!(!in_quiet_hours(21 * 60 + 59, s, e));
        assert!(in_quiet_hours(22 * 60, s, e));
    }

    #[test]
    fn quiet_hours_within_one_day_and_none() {
        assert!(in_quiet_hours(13 * 60, 12 * 60, 14 * 60));
        assert!(!in_quiet_hours(14 * 60, 12 * 60, 14 * 60));
        assert!(!in_quiet_hours(11 * 60, 12 * 60, 14 * 60));
        assert!(!in_quiet_hours(9 * 60, 9 * 60, 9 * 60));
    }

    #[test]
    fn sends_when_every_rule_passes() {
        assert_eq!(nudge_decision(&on(), &ready()), Ok(()));
    }

    #[test]
    fn off_by_default_and_needs_due_cards() {
        assert_eq!(nudge_decision(&NudgeSettings::default(), &ready()), Err(Skip::Disabled));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { due: 0, ..ready() }), Err(Skip::NothingDue));
    }

    #[test]
    fn respects_quiet_hours() {
        assert_eq!(nudge_decision(&on(), &NudgeInputs { minute_of_day: 23 * 60, ..ready() }), Err(Skip::QuietHours));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { minute_of_day: 6 * 60, ..ready() }), Err(Skip::QuietHours));
    }

    #[test]
    fn stops_at_the_daily_maximum() {
        let s = NudgeSettings { max_per_day: 3, ..on() };
        assert_eq!(nudge_decision(&s, &NudgeInputs { sent_today: 2, ..ready() }), Ok(()));
        assert_eq!(nudge_decision(&s, &NudgeInputs { sent_today: 3, ..ready() }), Err(Skip::DailyLimit));
    }

    #[test]
    fn keeps_the_minimum_gap() {
        let s = NudgeSettings { gap_minutes: 90, ..on() };
        assert_eq!(nudge_decision(&s, &NudgeInputs { since_last_prompt_min: Some(89), ..ready() }), Err(Skip::TooSoon));
        assert_eq!(nudge_decision(&s, &NudgeInputs { since_last_prompt_min: Some(90), ..ready() }), Ok(()));
    }

    #[test]
    fn only_when_the_user_is_active_and_not_busy() {
        assert_eq!(nudge_decision(&on(), &NudgeInputs { idle_secs: IDLE_LIMIT_SECS, ..ready() }), Ok(()));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { idle_secs: IDLE_LIMIT_SECS + 1, ..ready() }), Err(Skip::Idle));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { presence: Presence::Busy, ..ready() }), Err(Skip::Busy));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { presence: Presence::Away, ..ready() }), Err(Skip::Away));
        assert_eq!(nudge_decision(&on(), &NudgeInputs { in_app: true, ..ready() }), Err(Skip::InApp));
    }

    #[test]
    fn waits_after_startup() {
        assert_eq!(nudge_decision(&on(), &NudgeInputs { since_start_min: 3, ..ready() }), Err(Skip::StartingUp));
    }

    #[test]
    fn clamps_values_from_the_webview() {
        let s = NudgeSettings { enabled: true, max_per_day: 0, gap_minutes: 1, quiet_start: 5000, quiet_end: 0 }.clamped();
        assert_eq!((s.max_per_day, s.gap_minutes, s.quiet_start), (1, 15, 24 * 60 - 1));
        let s = NudgeSettings { max_per_day: 99, gap_minutes: 9999, ..on() }.clamped();
        assert_eq!((s.max_per_day, s.gap_minutes), (12, 720));
    }

    fn reminder() -> ReminderSettings {
        ReminderSettings { enabled: true, minute: 19 * 60, goal_reviews: 20 }
    }

    #[test]
    fn reminder_fires_once_after_its_time_when_the_goal_is_open() {
        let n = NudgeSettings::default();
        let r = reminder();
        assert_eq!(reminder_decision(&r, &n, "2026-12-08", None, 18 * 60 + 59, 0, None), ReminderDecision::Wait);
        assert_eq!(reminder_decision(&r, &n, "2026-12-08", None, 19 * 60, 0, None), ReminderDecision::Send);
        assert_eq!(reminder_decision(&r, &n, "2026-12-08", Some("2026-12-08"), 20 * 60, 0, None), ReminderDecision::Wait);
        assert_eq!(reminder_decision(&r, &n, "2026-12-08", Some("2026-12-07"), 20 * 60, 0, None), ReminderDecision::Send);
    }

    #[test]
    fn reminder_is_skipped_when_the_goal_is_met_or_it_is_off() {
        let n = NudgeSettings::default();
        assert_eq!(reminder_decision(&reminder(), &n, "d", None, 20 * 60, 20, None), ReminderDecision::Handled);
        let off = ReminderSettings { enabled: false, ..reminder() };
        assert_eq!(reminder_decision(&off, &n, "d", None, 20 * 60, 0, None), ReminderDecision::Wait);
    }

    #[test]
    fn reminder_never_lands_right_after_a_nudge() {
        let n = on();
        assert_eq!(reminder_decision(&reminder(), &n, "d", None, 20 * 60, 0, Some(30)), ReminderDecision::Defer);
        assert_eq!(reminder_decision(&reminder(), &n, "d", None, 20 * 60, 0, Some(95)), ReminderDecision::Send);
        // Without nudges there is nothing to space out from.
        let off = NudgeSettings::default();
        assert_eq!(reminder_decision(&reminder(), &off, "d", None, 20 * 60, 0, Some(1)), ReminderDecision::Send);
    }

    #[test]
    fn parses_times() {
        assert_eq!(parse_hhmm("22:00"), Some(1320));
        assert_eq!(parse_hhmm("08:05"), Some(485));
        assert_eq!(parse_hhmm("00:00"), Some(0));
        assert_eq!(parse_hhmm("24:00"), None);
        assert_eq!(parse_hhmm("7:00"), None);
        assert_eq!(parse_hhmm("07:60"), None);
        assert_eq!(parse_hhmm("ab:cd"), None);
    }

    #[test]
    fn counts_due_cards() {
        let due = [10, 20, 30, 40];
        assert_eq!(count_due(&due, 5), 0);
        assert_eq!(count_due(&due, 20), 2);
        assert_eq!(count_due(&due, 100), 4);
        assert_eq!(count_due(&[], 100), 0);
    }

    #[test]
    fn nudge_text_counts_cards() {
        assert_eq!(nudge_text(1).0, "1 card is due");
        assert_eq!(nudge_text(4).0, "4 cards are due");
    }
}
