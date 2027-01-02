import { isTauri } from './env';

export interface WhisperStatus { supported: boolean; binary: boolean; model: boolean; /** What the setup still has to download. */ missing_bytes: number }
export interface WhisperProgress { stage: 'engine' | 'model'; downloaded: number; total: number }

export async function whisperStatus(model: string): Promise<WhisperStatus | null> {
  if (!isTauri()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<WhisperStatus>('whisper_status', { model });
}

export async function setupWhisper(model: string, onProgress: (p: WhisperProgress) => void): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  const { listen } = await import('@tauri-apps/api/event');
  const un = await listen<WhisperProgress>('whisper-progress', (e) => onProgress(e.payload));
  try {
    await invoke('whisper_setup', { model });
  } finally {
    un();
  }
}

export async function transcribe(wavBase64: string, model: string, language: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('transcribe', { wavBase64, model, language });
}
