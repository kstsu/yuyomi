// Dev probe: cargo run --example tts_probe -- <lib_dir> <model_dir> <out_dir>
#[path = "../src/sherpa.rs"]
mod sherpa;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let e = sherpa::Engine::load(a[1].as_ref(), a[2].as_ref()).expect("load");
    for (i, (lang, sid, text)) in [("ja", 0, "まいにちパンをたべます。"), ("ja", 0, "毎日パンを食べます。"), ("ko", 0, "한국어는 어렵지만 재미있어요."), ("ko", 1, "안녕하세요"), ("ja", 1, "こんにちは")].iter().enumerate() {
        let t = std::time::Instant::now();
        let au = e.generate(text, lang, *sid, 1.0).expect("gen");
        std::fs::write(format!("{}/out{i}_{lang}.wav", a[3]), sherpa::wav_bytes(&au)).unwrap();
        println!("{i} {lang} sid{sid} {} samples @{}Hz in {:?}", au.samples.len(), au.sample_rate, t.elapsed());
    }
}
