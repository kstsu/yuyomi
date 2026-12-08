/** True inside the Tauri desktop app (false in a plain browser, tests and the dev preview). */
export const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
