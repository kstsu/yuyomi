/** How long stop() waits for the MediaRecorder "stop" event before using what it has. */
const STOP_TIMEOUT_MS = 3000;

/** Records microphone audio and returns a 16 kHz mono 16-bit PCM WAV. */
export class Recorder {
  private media?: MediaRecorder;
  private chunks: Blob[] = [];
  private stream?: MediaStream;

  /** Always releases the microphone, whatever state the recorder is in. */
  private release(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
  }

  async start(): Promise<void> {
    if (this.media) throw new Error('already recording');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    try {
      this.stream = stream;
      this.chunks = [];
      const media = new MediaRecorder(stream);
      media.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
      media.start();
      this.media = media;
    } catch (e) {
      this.release(); // the stream would otherwise keep the mic open
      throw e;
    }
  }

  /** Abandon the recording (e.g. on navigation): stops the mic and discards the audio. */
  cancel(): void {
    const media = this.media;
    this.media = undefined;
    this.chunks = [];
    if (media) {
      media.ondataavailable = null;
      media.onstop = null;
      try { if (media.state !== 'inactive') media.stop(); } catch { /* already stopped */ }
    }
    this.release();
  }

  async stop(): Promise<Blob> {
    const media = this.media;
    if (!media) throw new Error('not recording');
    this.media = undefined;
    try {
      if (media.state !== 'inactive') {
        await new Promise<void>((res) => {
          const timer = setTimeout(res, STOP_TIMEOUT_MS); // some engines never fire "stop"
          const done = () => { clearTimeout(timer); res(); };
          media.onstop = done;
          media.onerror = done;
          media.stop();
        });
      }
    } finally {
      this.release();
    }
    if (!this.chunks.length) throw new Error('No audio was recorded.');
    const blob = new Blob(this.chunks, { type: media.mimeType });
    this.chunks = [];
    return toWav16k(await blob.arrayBuffer());
  }
}

export async function toWav16k(encoded: ArrayBuffer): Promise<Blob> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(encoded);
  } finally {
    await ctx.close().catch(() => undefined); // a failed decode must not leave the context (and the audio service) open
  }
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return encodeWav(rendered.getChannelData(0), rate);
}

export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export async function blobToBase64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
