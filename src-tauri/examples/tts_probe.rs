// Dev probe: cargo run --example tts_probe -- <onnxruntime> <sherpa_onnx> <model_dir> <out_dir>
#[path = "../src/sherpa.rs"]
mod sherpa;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let [_, onnxruntime, sherpa_onnx, model_dir, out_dir] = args.as_slice() else {
        eprintln!("usage: cargo run --example tts_probe -- <onnxruntime> <sherpa_onnx> <model_dir> <out_dir>");
        eprintln!("  onnxruntime, sherpa_onnx   the two library files, for example onnxruntime.dll and sherpa-onnx-c-api.dll");
        eprintln!("  model_dir folder with the Supertonic model files");
        eprintln!("  out_dir   folder to write the generated WAV files to");
        std::process::exit(2);
    };
    let e = match sherpa::Engine::load(onnxruntime.as_ref(), sherpa_onnx.as_ref(), model_dir.as_ref()) {
        Ok(e) => e,
        Err(err) => {
            eprintln!("could not load the voice engine: {err}");
            std::process::exit(1);
        }
    };
    let samples = [("ja", 0, "まいにちパンをたべます。"), ("ja", 0, "毎日パンを食べます。"), ("ko", 0, "한국어는 어렵지만 재미있어요."), ("ko", 1, "안녕하세요"), ("ja", 1, "こんにちは")];
    for (i, (lang, sid, text)) in samples.iter().enumerate() {
        let t = std::time::Instant::now();
        let au = e.generate(text, lang, *sid, 1.0).expect("gen");
        std::fs::write(format!("{out_dir}/out{i}_{lang}.wav"), sherpa::wav_bytes(&au)).expect("write wav");
        println!("{i} {lang} sid{sid} {} samples @{}Hz in {:?}", au.samples.len(), au.sample_rate, t.elapsed());
    }
}
