//! Shared HTTP client and integrity-checked downloads.
//!
//! Every request (and every redirect hop) must be HTTPS to an allow-listed host. Downloads of
//! executables and models are pinned to an exact size and SHA-256: the data is hashed while it
//! streams to a `.part` file, and only renamed into place once both match.

use futures_util::{Stream, StreamExt};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::ffi::OsString;
use std::fmt::Display;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use url::Url;

pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
/// Time allowed for the server to send response headers.
pub const RESPONSE_TIMEOUT: Duration = Duration::from_secs(30);
/// Time allowed between two body chunks before a download is treated as stalled.
pub const CHUNK_TIMEOUT: Duration = Duration::from_secs(30);
/// Seconds to wait when the server says "too many requests" without saying for how long. Wikimedia asks for at least 5.
const DEFAULT_RETRY_AFTER: u64 = 5;
const MAX_REDIRECTS: usize = 5;
const PROGRESS_STEP: u64 = 512 * 1024;
const WRITE_BUFFER: usize = 1 << 20;

/// Hosts the app may contact, for the first request and for every redirect hop.
const ALLOWED_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "huggingface.co",
    "upload.wikimedia.org",
    "tatoeba.org",
    "audio.tatoeba.org",
];
/// Hugging Face serves LFS/Xet files from rotating CDN hosts under these domains
/// (for example `us.aws.cdn.hf.co`, `cas-bridge.xethub.hf.co`, `cdn-lfs.huggingface.co`).
const ALLOWED_HOST_SUFFIXES: &[&str] = &[".hf.co", ".huggingface.co"];

/// True if `url` is HTTPS on the default port, has no credentials, and its host is allow-listed.
pub fn host_allowed(url: &Url) -> bool {
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return false;
    }
    match url.host() {
        Some(url::Host::Domain(h)) => {
            let h = h.to_ascii_lowercase();
            ALLOWED_HOSTS.contains(&h.as_str()) || ALLOWED_HOST_SUFFIXES.iter().any(|s| h.ends_with(s))
        }
        _ => false,
    }
}

fn redirect_policy() -> reqwest::redirect::Policy {
    reqwest::redirect::Policy::custom(|attempt| {
        if attempt.previous().len() >= MAX_REDIRECTS {
            attempt.error("too many redirects")
        } else if host_allowed(attempt.url()) {
            attempt.follow()
        } else {
            let to = format!("{}://{}", attempt.url().scheme(), attempt.url().host_str().unwrap_or("?"));
            attempt.error(format!("refused redirect to {to} (not an allowed HTTPS host)"))
        }
    })
}

fn client_builder() -> reqwest::ClientBuilder {
    reqwest::Client::builder()
        .user_agent(concat!("learn-languages-desktop/", env!("CARGO_PKG_VERSION"), " (open-source study app)"))
        .connect_timeout(CONNECT_TIMEOUT)
        .redirect(redirect_policy())
}

/// The app-wide HTTP client, kept in Tauri managed state.
pub struct Http {
    pub client: reqwest::Client,
}

impl Http {
    pub fn new() -> Result<Self, String> {
        let client = client_builder().https_only(true).build().map_err(|e| e.to_string())?;
        Ok(Http { client })
    }
}

/// A download pinned to an immutable URL, an exact size and a SHA-256 digest (lowercase hex).
#[derive(Clone, Copy, Debug)]
pub struct Pinned {
    pub url: &'static str,
    pub size: u64,
    pub sha256: &'static str,
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// `foo.bin` -> `foo.bin.part`
pub fn part_path(dest: &Path) -> PathBuf {
    let mut s: OsString = dest.as_os_str().to_owned();
    s.push(".part");
    PathBuf::from(s)
}

/// Why a download failed. `retry_after` (seconds) is set when the server asked the app to slow down.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchError {
    pub message: String,
    pub retry_after: Option<u64>,
}

impl From<String> for FetchError {
    fn from(message: String) -> Self {
        FetchError { message, retry_after: None }
    }
}

impl From<&str> for FetchError {
    fn from(message: &str) -> Self {
        message.to_string().into()
    }
}

impl From<FetchError> for String {
    fn from(e: FetchError) -> Self {
        e.message
    }
}

/// The wait a "too many requests" answer asks for, or None for any other answer.
fn retry_after(resp: &reqwest::Response) -> Option<u64> {
    if resp.status() != reqwest::StatusCode::TOO_MANY_REQUESTS {
        return None;
    }
    let header = resp.headers().get(reqwest::header::RETRY_AFTER).and_then(|v| v.to_str().ok());
    Some(header.and_then(|v| v.trim().parse().ok()).unwrap_or(DEFAULT_RETRY_AFTER))
}

async fn send(client: &reqwest::Client, url: &Url) -> Result<reqwest::Response, FetchError> {
    if !host_allowed(url) {
        return Err(format!("refusing to download from {} (not an allowed HTTPS host)", url.host_str().unwrap_or("?")).into());
    }
    let resp = tokio::time::timeout(RESPONSE_TIMEOUT, client.get(url.clone()).send())
        .await
        .map_err(|_| "the server did not respond in time".to_string())?
        .map_err(|e| format!("download failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(FetchError {
            message: format!("download failed: HTTP {} from {}", resp.status(), url.host_str().unwrap_or("?")),
            retry_after: retry_after(&resp),
        });
    }
    Ok(resp)
}

/// Downloads a pinned asset to `dest`. `progress(downloaded, total)` is called periodically.
/// On any failure the `.part` file is removed and `dest` is left untouched.
pub async fn download_pinned(
    client: &reqwest::Client,
    asset: &Pinned,
    dest: &Path,
    progress: impl FnMut(u64, u64),
) -> Result<(), String> {
    let url = Url::parse(asset.url).map_err(|e| e.to_string())?;
    let resp = send(client, &url).await?;
    let total = resp.content_length().unwrap_or(0);
    if total > 0 && total != asset.size {
        return Err(format!("download failed: unexpected size {total} (expected {})", asset.size));
    }
    save_verified(resp.bytes_stream(), total, asset, dest, progress).await
}

/// Streams `stream` into `dest` via a `.part` file, enforcing the pinned size and hash.
pub(crate) async fn save_verified<S, B, E>(
    stream: S,
    total: u64,
    asset: &Pinned,
    dest: &Path,
    progress: impl FnMut(u64, u64),
) -> Result<(), String>
where
    S: Stream<Item = Result<B, E>> + Unpin,
    B: AsRef<[u8]>,
    E: Display,
{
    let tmp = part_path(dest);
    let result = async {
        let (n, digest) = stream_to_file(stream, &tmp, asset.size, total, progress).await?;
        if n != asset.size {
            return Err(format!("download incomplete: got {n} of {} bytes", asset.size));
        }
        if !digest.eq_ignore_ascii_case(asset.sha256) {
            return Err("the downloaded file failed its integrity check (SHA-256 mismatch); please try again".to_string());
        }
        tokio::fs::rename(&tmp, dest).await.map_err(|e| format!("could not save download: {e}"))
    }
    .await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(&tmp).await;
    }
    result
}

/// Writes a byte stream to `path`, hashing as it goes. Fails if more than `cap` bytes arrive,
/// if a chunk takes longer than [`CHUNK_TIMEOUT`], or if fewer than `total` (when known) arrive.
/// Returns (bytes written, SHA-256 hex).
async fn stream_to_file<S, B, E>(
    mut stream: S,
    path: &Path,
    cap: u64,
    total: u64,
    mut progress: impl FnMut(u64, u64),
) -> Result<(u64, String), String>
where
    S: Stream<Item = Result<B, E>> + Unpin,
    B: AsRef<[u8]>,
    E: Display,
{
    let file = tokio::fs::File::create(path).await.map_err(|e| e.to_string())?;
    let mut out = tokio::io::BufWriter::with_capacity(WRITE_BUFFER, file);
    let mut hasher = Sha256::new();
    let (mut downloaded, mut last_emit) = (0u64, 0u64);
    loop {
        let next = tokio::time::timeout(CHUNK_TIMEOUT, stream.next())
            .await
            .map_err(|_| "download stalled (no data received for 30 seconds)".to_string())?;
        let Some(chunk) = next else { break };
        let chunk = chunk.map_err(|e| format!("download interrupted: {e}"))?;
        let chunk = chunk.as_ref();
        downloaded += chunk.len() as u64;
        if downloaded > cap {
            return Err("download is larger than expected".into());
        }
        hasher.update(chunk);
        out.write_all(chunk).await.map_err(|e| e.to_string())?;
        if downloaded - last_emit >= PROGRESS_STEP {
            last_emit = downloaded;
            progress(downloaded, total);
        }
    }
    out.flush().await.map_err(|e| e.to_string())?;
    let file = out.into_inner();
    file.sync_all().await.map_err(|e| e.to_string())?;
    drop(file);
    progress(downloaded, total);
    if total > 0 && downloaded != total {
        return Err(format!("download truncated: got {downloaded} of {total} bytes"));
    }
    Ok((downloaded, hex(&hasher.finalize())))
}

/// Fetches a small resource into memory, refusing anything larger than `cap` bytes.
pub async fn fetch_capped(client: &reqwest::Client, url: &Url, cap: u64) -> Result<Vec<u8>, FetchError> {
    let resp = send(client, url).await?;
    let total = resp.content_length().unwrap_or(0);
    if total > cap {
        return Err("the file is too large".into());
    }
    Ok(collect_capped(resp.bytes_stream(), cap, total).await?)
}

async fn collect_capped<S, B, E>(mut stream: S, cap: u64, total: u64) -> Result<Vec<u8>, String>
where
    S: Stream<Item = Result<B, E>> + Unpin,
    B: AsRef<[u8]>,
    E: Display,
{
    let mut buf = Vec::with_capacity(total.min(cap) as usize);
    loop {
        let next = tokio::time::timeout(CHUNK_TIMEOUT, stream.next())
            .await
            .map_err(|_| "download stalled".to_string())?;
        let Some(chunk) = next else { break };
        let chunk = chunk.map_err(|e| format!("download interrupted: {e}"))?;
        if buf.len() as u64 + chunk.as_ref().len() as u64 > cap {
            return Err("the file is too large".into());
        }
        buf.extend_from_slice(chunk.as_ref());
    }
    if total > 0 && buf.len() as u64 != total {
        return Err("download truncated".into());
    }
    Ok(buf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::stream;
    use std::io::{Read, Write};

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    fn sha(data: &[u8]) -> String {
        hex(&Sha256::digest(data))
    }

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lj-net-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn chunks(data: &[u8], size: usize) -> impl Stream<Item = Result<Vec<u8>, String>> + Unpin {
        stream::iter(data.chunks(size).map(|c| Ok(c.to_vec())).collect::<Vec<_>>())
    }

    fn leak(s: String) -> &'static str {
        Box::leak(s.into_boxed_str())
    }

    #[test]
    fn host_allow_list() {
        assert!(host_allowed(&u("https://github.com/k2-fsa/x")));
        assert!(host_allowed(&u("https://release-assets.githubusercontent.com/abc")));
        assert!(host_allowed(&u("https://huggingface.co/ggerganov/whisper.cpp/resolve/x/y")));
        assert!(host_allowed(&u("https://us.aws.cdn.hf.co/xet-bridge-us/abc")));
        assert!(host_allowed(&u("https://cas-bridge.xethub.hf.co/abc")));
        assert!(host_allowed(&u("https://cdn-lfs.huggingface.co/abc")));
        assert!(host_allowed(&u("https://GitHub.com/x")));
        assert!(host_allowed(&u("https://github.com:443/x"))); // default port is normalized away
        // Wrong scheme, look-alike hosts, credentials, ports, IPs.
        assert!(!host_allowed(&u("http://github.com/x")));
        assert!(!host_allowed(&u("https://evilhf.co/x")));
        assert!(!host_allowed(&u("https://github.com.evil.example/x")));
        assert!(!host_allowed(&u("https://evil.example/github.com")));
        assert!(!host_allowed(&u("https://user:pw@github.com/x")));
        assert!(!host_allowed(&u("https://github.com:8443/x")));
        assert!(!host_allowed(&u("https://127.0.0.1/x")));
        assert!(!host_allowed(&u("file:///C:/Windows/win.ini")));
    }

    /// A one-shot local HTTP server that answers every request with a redirect to `location`.
    fn redirect_server(location: &'static str) -> std::net::SocketAddr {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        std::thread::spawn(move || {
            if let Ok((mut s, _)) = listener.accept() {
                let mut buf = [0u8; 2048];
                let _ = s.read(&mut buf);
                let _ = write!(s, "HTTP/1.1 302 Found\r\nLocation: {location}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            }
        });
        addr
    }

    #[test]
    fn redirects_to_plain_http_or_unknown_hosts_are_refused() {
        // The production client is https-only; build one without that so a local plain-HTTP
        // server can exercise the redirect policy itself.
        let client = client_builder().build().unwrap();
        for target in ["http://github.com/x", "https://evil.example/x"] {
            let addr = redirect_server(target);
            let err = tauri::async_runtime::block_on(client.get(format!("http://{addr}/")).send()).unwrap_err();
            assert!(err.is_redirect(), "{target}: {err}");
        }
    }

    fn answer(status: u16, retry_after: Option<&str>) -> reqwest::Response {
        let mut b = tauri::http::Response::builder().status(status);
        if let Some(v) = retry_after {
            b = b.header("retry-after", v);
        }
        b.body("").unwrap().into()
    }

    #[test]
    fn too_many_requests_says_how_long_to_wait() {
        assert_eq!(retry_after(&answer(429, Some("600"))), Some(600));
        assert_eq!(retry_after(&answer(429, None)), Some(DEFAULT_RETRY_AFTER));
        assert_eq!(retry_after(&answer(429, Some("Fri, 01 Jan 2027 15:00:00 GMT"))), Some(DEFAULT_RETRY_AFTER));
        assert_eq!(retry_after(&answer(404, Some("600"))), None);
    }

    #[test]
    fn production_client_refuses_non_allowed_start_urls() {
        let http = Http::new().unwrap();
        let asset = Pinned { url: "http://127.0.0.1:9/x.bin", size: 1, sha256: "00" };
        let dir = tmpdir("start");
        let err = tauri::async_runtime::block_on(download_pinned(&http.client, &asset, &dir.join("x.bin"), |_, _| {}))
            .unwrap_err();
        assert!(err.contains("not an allowed"), "{err}");
    }

    #[test]
    fn verified_download_is_renamed_into_place() {
        let dir = tmpdir("ok");
        let data = vec![7u8; 3 * 1024 * 1024 + 5];
        let asset = Pinned { url: "", size: data.len() as u64, sha256: leak(sha(&data)) };
        let dest = dir.join("model.bin");
        let mut calls = 0;
        tauri::async_runtime::block_on(save_verified(chunks(&data, 64 * 1024), data.len() as u64, &asset, &dest, |_, _| calls += 1))
            .unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), data);
        assert!(!part_path(&dest).exists());
        assert!(calls >= 6);
    }

    #[test]
    fn hash_mismatch_is_rejected_and_part_removed() {
        let dir = tmpdir("mismatch");
        let data = b"tampered payload".to_vec();
        let asset = Pinned { url: "", size: data.len() as u64, sha256: leak(sha(b"original payload")) };
        let dest = dir.join("whisper-cli.zip");
        let err = tauri::async_runtime::block_on(save_verified(chunks(&data, 4), 0, &asset, &dest, |_, _| {})).unwrap_err();
        assert!(err.contains("integrity"), "{err}");
        assert!(!dest.exists());
        assert!(!part_path(&dest).exists());
    }

    #[test]
    fn oversized_and_truncated_downloads_are_rejected() {
        let dir = tmpdir("size");
        let data = vec![1u8; 1000];
        let dest = dir.join("a.bin");
        // More bytes than pinned: stops at the cap.
        let small = Pinned { url: "", size: 999, sha256: leak(sha(&data[..999])) };
        let err = tauri::async_runtime::block_on(save_verified(chunks(&data, 100), 0, &small, &dest, |_, _| {})).unwrap_err();
        assert!(err.contains("larger"), "{err}");
        // Server announced 2000 bytes but the connection closed after 1000.
        let big = Pinned { url: "", size: 2000, sha256: leak(sha(&data)) };
        let err = tauri::async_runtime::block_on(save_verified(chunks(&data, 100), 2000, &big, &dest, |_, _| {})).unwrap_err();
        assert!(err.contains("truncated"), "{err}");
        // No Content-Length and short body: caught by the pinned size.
        let err = tauri::async_runtime::block_on(save_verified(chunks(&data, 100), 0, &big, &dest, |_, _| {})).unwrap_err();
        assert!(err.contains("incomplete"), "{err}");
        // A stream error mid-way also cleans up.
        let failing = stream::iter(vec![Ok(vec![0u8; 10]), Err("connection reset".to_string())]);
        let err = tauri::async_runtime::block_on(save_verified(failing, 0, &big, &dest, |_, _| {})).unwrap_err();
        assert!(err.contains("interrupted"), "{err}");
        assert!(!dest.exists() && !part_path(&dest).exists());
    }

    #[test]
    fn capped_fetch_limits_memory() {
        let data = vec![0u8; 100];
        assert_eq!(tauri::async_runtime::block_on(collect_capped(chunks(&data, 10), 100, 0)).unwrap().len(), 100);
        assert!(tauri::async_runtime::block_on(collect_capped(chunks(&data, 10), 99, 0)).is_err());
        assert!(tauri::async_runtime::block_on(collect_capped(chunks(&data, 10), 1000, 200)).is_err());
    }
}
