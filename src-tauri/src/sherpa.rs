//! Minimal FFI binding to the sherpa-onnx C API (v2.0.x), loaded at runtime with libloading.
//! We use the C API instead of `sherpa-onnx-offline-tts.exe` because the CLI reads its text
//! argument through the ANSI code page on Windows, which destroys Japanese/Korean text.
#![allow(non_snake_case, dead_code)]

use libloading::{Library, Symbol};
use std::ffi::{c_char, c_void, CString};
use std::path::Path;
use std::ptr::null;

type CStr = *const c_char;

#[repr(C)]
struct Vits { model: CStr, lexicon: CStr, tokens: CStr, data_dir: CStr, noise_scale: f32, noise_scale_w: f32, length_scale: f32, dict_dir: CStr }
#[repr(C)]
struct Matcha { acoustic_model: CStr, vocoder: CStr, lexicon: CStr, tokens: CStr, data_dir: CStr, noise_scale: f32, length_scale: f32, dict_dir: CStr }
#[repr(C)]
struct Kokoro { model: CStr, voices: CStr, tokens: CStr, data_dir: CStr, length_scale: f32, dict_dir: CStr, lexicon: CStr, lang: CStr }
#[repr(C)]
struct Kitten { model: CStr, voices: CStr, tokens: CStr, data_dir: CStr, length_scale: f32, lexicon: CStr }
#[repr(C)]
struct Zipvoice { tokens: CStr, encoder: CStr, decoder: CStr, vocoder: CStr, data_dir: CStr, lexicon: CStr, feat_scale: f32, t_shift: f32, target_rms: f32, guidance_scale: f32 }
#[repr(C)]
struct Pocket { lm_flow: CStr, lm_main: CStr, encoder: CStr, decoder: CStr, text_conditioner: CStr, vocab_json: CStr, token_scores_json: CStr, voice_embedding_cache_capacity: i32 }
#[repr(C)]
struct Supertonic { duration_predictor: CStr, text_encoder: CStr, vector_estimator: CStr, vocoder: CStr, tts_json: CStr, unicode_indexer: CStr, voice_style: CStr }
#[repr(C)]
struct ModelConfig { vits: Vits, num_threads: i32, debug: i32, provider: CStr, matcha: Matcha, kokoro: Kokoro, kitten: Kitten, zipvoice: Zipvoice, pocket: Pocket, supertonic: Supertonic }
#[repr(C)]
struct TtsConfig { model: ModelConfig, rule_fsts: CStr, max_num_sentences: i32, rule_fars: CStr, silence_scale: f32 }
#[repr(C)]
struct GenerationConfig {
    silence_scale: f32, speed: f32, sid: i32, reference_audio: *const f32, reference_audio_len: i32,
    reference_sample_rate: i32, reference_text: CStr, num_steps: i32, extra: CStr,
    phoneme_codepoints: *const i32, phoneme_codepoints_lens: *const i32, phoneme_codepoints_num_sentences: i32,
    tokens: *const CStr, tokens_lens: *const i32, tokens_num_sentences: i32,
}
#[repr(C)]
struct GeneratedAudio { samples: *const f32, n: i32, sample_rate: i32 }

type CreateFn = unsafe extern "C" fn(*const TtsConfig) -> *const c_void;
type DestroyFn = unsafe extern "C" fn(*const c_void);
type GenFn = unsafe extern "C" fn(*const c_void, CStr, *const GenerationConfig, *const c_void, *mut c_void) -> *const GeneratedAudio;
type FreeAudioFn = unsafe extern "C" fn(*const GeneratedAudio);

/// A loaded Supertonic voice engine. Not thread-safe; guard with a Mutex.
pub struct Engine {
    lib: Library,
    tts: *const c_void,
}
unsafe impl Send for Engine {}

pub struct Audio { pub samples: Vec<f32>, pub sample_rate: u32 }

fn cs(p: &Path) -> Result<CString, String> {
    CString::new(p.to_string_lossy().as_bytes()).map_err(|e| e.to_string())
}

impl Engine {
    /// `lib_dir` contains sherpa-onnx-c-api.dll + onnxruntime.dll, `model_dir` the Supertonic files.
    pub fn load(lib_dir: &Path, model_dir: &Path) -> Result<Engine, String> {
        unsafe {
            // Load onnxruntime first so the C API DLL finds it regardless of the search path.
            let _ort = Library::new(lib_dir.join("onnxruntime.dll")).map_err(|e| format!("onnxruntime: {e}"))?;
            std::mem::forget(_ort);
            let lib = Library::new(lib_dir.join("sherpa-onnx-c-api.dll")).map_err(|e| format!("sherpa-onnx: {e}"))?;
            let f = |n: &str| cs(&model_dir.join(n));
            let (dp, te, ve, vo, tj, ui, vs) = (f("duration_predictor.int8.onnx")?, f("text_encoder.int8.onnx")?,
                f("vector_estimator.int8.onnx")?, f("vocoder.int8.onnx")?, f("tts.json")?, f("unicode_indexer.bin")?, f("voice.bin")?);
            let cpu = CString::new("cpu").unwrap();
            let mut cfg: TtsConfig = std::mem::zeroed();
            cfg.model.num_threads = 2;
            cfg.model.provider = cpu.as_ptr();
            cfg.model.supertonic = Supertonic {
                duration_predictor: dp.as_ptr(), text_encoder: te.as_ptr(), vector_estimator: ve.as_ptr(),
                vocoder: vo.as_ptr(), tts_json: tj.as_ptr(), unicode_indexer: ui.as_ptr(), voice_style: vs.as_ptr(),
            };
            cfg.max_num_sentences = 1;
            cfg.silence_scale = 0.2;
            let create: Symbol<CreateFn> = lib.get(b"SherpaOnnxCreateOfflineTts\0").map_err(|e| e.to_string())?;
            let tts = create(&cfg);
            if tts.is_null() {
                return Err("failed to create the voice engine (model files damaged?)".into());
            }
            Ok(Engine { lib, tts })
        }
    }

    pub fn generate(&self, text: &str, lang: &str, sid: i32, speed: f32) -> Result<Audio, String> {
        let text = CString::new(text).map_err(|e| e.to_string())?;
        let extra = CString::new(format!("{{\"lang\":\"{lang}\"}}")).unwrap();
        unsafe {
            let mut g: GenerationConfig = std::mem::zeroed();
            g.silence_scale = 0.2;
            g.speed = speed;
            g.sid = sid;
            g.num_steps = 8;
            g.extra = extra.as_ptr();
            let gen: Symbol<GenFn> = self.lib.get(b"SherpaOnnxOfflineTtsGenerateWithConfig\0").map_err(|e| e.to_string())?;
            let free: Symbol<FreeAudioFn> = self.lib.get(b"SherpaOnnxDestroyOfflineTtsGeneratedAudio\0").map_err(|e| e.to_string())?;
            let a = gen(self.tts, text.as_ptr(), &g, null(), std::ptr::null_mut());
            if a.is_null() {
                return Err("speech generation failed".into());
            }
            let r = &*a;
            let samples = if r.n > 0 { std::slice::from_raw_parts(r.samples, r.n as usize).to_vec() } else { vec![] };
            let out = Audio { samples, sample_rate: r.sample_rate as u32 };
            free(a);
            Ok(out)
        }
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        unsafe {
            if let Ok(d) = self.lib.get::<DestroyFn>(b"SherpaOnnxDestroyOfflineTts\0") {
                d(self.tts);
            }
        }
    }
}

/// Encode mono float samples as 16-bit PCM WAV bytes.
pub fn wav_bytes(a: &Audio) -> Vec<u8> {
    let n = a.samples.len() as u32;
    let mut v = Vec::with_capacity(44 + n as usize * 2);
    v.extend_from_slice(b"RIFF");
    v.extend_from_slice(&(36 + n * 2).to_le_bytes());
    v.extend_from_slice(b"WAVEfmt ");
    v.extend_from_slice(&16u32.to_le_bytes());
    v.extend_from_slice(&1u16.to_le_bytes());
    v.extend_from_slice(&1u16.to_le_bytes());
    v.extend_from_slice(&a.sample_rate.to_le_bytes());
    v.extend_from_slice(&(a.sample_rate * 2).to_le_bytes());
    v.extend_from_slice(&2u16.to_le_bytes());
    v.extend_from_slice(&16u16.to_le_bytes());
    v.extend_from_slice(b"data");
    v.extend_from_slice(&(n * 2).to_le_bytes());
    for s in &a.samples {
        v.extend_from_slice(&((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    v
}
