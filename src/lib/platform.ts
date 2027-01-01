export type Os = 'windows' | 'mac' | 'linux';

export function osOf(userAgent: string): Os {
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'mac';
  return /Linux|X11/.test(userAgent) ? 'linux' : 'windows';
}

/** The system yuyomi runs on, for the few keys and texts that differ. */
export const OS: Os = osOf(typeof navigator === 'undefined' ? '' : navigator.userAgent);

/** The key for shortcuts inside the app, as it is printed on the keyboard. */
export const COMMAND_KEY = OS === 'mac' ? '⌘' : 'Ctrl';

type Modifiers = Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>;

/** True while only the command key is held: ⌘ on a Mac, Ctrl elsewhere. */
export function onlyCommandKey(e: Modifiers, os: Os = OS): boolean {
  const [command, other] = os === 'mac' ? [e.metaKey, e.ctrlKey] : [e.ctrlKey, e.metaKey];
  return command && !other && !e.altKey && !e.shiftKey;
}

const ADD_VOICE: Record<Os, (language: string) => string> = {
  windows: (language) => ` Or add one in Windows Settings → Time & language → Language → Add a language → ${language}, with "Text-to-speech" checked, then restart the app.`,
  mac: () => ' Or add one in System Settings → Accessibility, in the list of system voices, then restart the app.',
  linux: () => '',
};

/** What to do when no voice can speak the language. */
export const voiceHelp = (name: string, language: string, os: Os = OS): string =>
  `No ${name} voice found. Download the offline voice in Settings > Sound.${ADD_VOICE[os](language)}`;
