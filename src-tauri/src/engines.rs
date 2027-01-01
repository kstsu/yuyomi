//! The downloaded engines for each system: the voices (sherpa-onnx) and speech recognition (whisper.cpp).
//! Every system gets the same versions, so the voices and the speech check behave the same everywhere.
//! Release files can be uploaded again under the same name, so the hashes are what pin the exact builds.

use crate::install::{ArchiveKind, Bundle, FileSpec};
use crate::net::Pinned;

/// One pinned archive and the files the app keeps from it.
pub struct Engine {
    pub asset: Pinned,
    pub kind: ArchiveKind,
    pub bundle: Bundle,
    /// The folder it is installed in, next to the engine's model.
    pub dir: &'static str,
}

pub use system::{ONNXRUNTIME, SHERPA_ONNX, SPEECH, VOICE, WHISPER_CLI};

#[cfg(windows)]
mod system {
    use super::*;

    pub const ONNXRUNTIME: &str = "onnxruntime.dll";
    pub const SHERPA_ONNX: &str = "sherpa-onnx-c-api.dll";
    pub const WHISPER_CLI: &str = "whisper-cli.exe";

    pub static VOICE: Engine = Engine {
        asset: Pinned {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-win-x64-shared-MT-Release.tar.bz2",
            size: 32_180_449,
            sha256: "1d2414ac8921f718ba3188782f80475f525a3d82eeb59cef75ceb9360fbf8182",
        },
        kind: ArchiveKind::TarBz2,
        bundle: Bundle {
            id: "sherpa-onnx v2.0.3 win-x64-shared-MT",
            files: &[
                FileSpec { name: "sherpa-onnx-c-api.dll", size: 5_480_960, sha256: "db8966222b5304710acc1705665767633afba463d9be327c580e25e71ea603aa" },
                FileSpec { name: "onnxruntime.dll", size: 17_799_168, sha256: "7f66f939a881baf4f46a2216496798edf4a1429878b646d12674aa62f27d8a25" },
                FileSpec { name: "onnxruntime_providers_shared.dll", size: 104_960, sha256: "551d0e1fe4c227d8542314ba718d52f4379e0c7bfe729a37c59833a884e27b4d" },
            ],
        },
        dir: "lib",
    };

    pub static SPEECH: &[Engine] = &[
        Engine {
            asset: Pinned {
                url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
                size: 9_168_428,
                sha256: "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b",
            },
            kind: ArchiveKind::Zip,
            // ggml picks one of the CPU backends at runtime.
            bundle: Bundle {
                id: "whisper.cpp b5907 whisper-bin-x64 (sha256 ecca07b2)",
                files: &[
                    FileSpec { name: "whisper-cli.exe", size: 500_736, sha256: "5d6dfed3346283b7deda6059540903c9fcffb438bdb9691dbbef8703215e74ab" },
                    FileSpec { name: "whisper.dll", size: 1_315_840, sha256: "9b97c86cc0980bf630c673916b2ab7a3f8f591bc8ed59361210d21d111b61e79" },
                    FileSpec { name: "ggml.dll", size: 62_464, sha256: "854b3c776bf7b5dfe12dc64206a81fece241582d49adff87346b934e1f006361" },
                    FileSpec { name: "ggml-base.dll", size: 730_112, sha256: "8d39c07aa87336605b9f635a620dca54717a05ee469a0a8360a98548c13f79f0" },
                    FileSpec { name: "ggml-cpu-alderlake.dll", size: 1_020_928, sha256: "ad8f82b0844638d32ae3430164253c2959c6ced3df91dfe537bf4a4659a78192" },
                    FileSpec { name: "ggml-cpu-cannonlake.dll", size: 1_064_448, sha256: "ee77279108cabd969f343d59e1b276cd4865e253fd9a95ff2964a3ffc8deb1e1" },
                    FileSpec { name: "ggml-cpu-cascadelake.dll", size: 1_069_056, sha256: "5fc36128c3fd4bdd9695a15a6fb107f0ddae8dfdfff5ebeb2c164cb86fab6c44" },
                    FileSpec { name: "ggml-cpu-haswell.dll", size: 1_021_952, sha256: "4f73242546d21ac9d969d7f0b65b59425b6735f200a282217e4bcdb1241b7412" },
                    FileSpec { name: "ggml-cpu-icelake.dll", size: 1_069_056, sha256: "0c81fb0c1eb667d16704db6769746452204765948e0acccf5a4ac0c24d48de87" },
                    FileSpec { name: "ggml-cpu-sandybridge.dll", size: 1_051_136, sha256: "7359322839c10611644a5f4905ae2bf94727f0d75199f7952c0156bbc07428a4" },
                    FileSpec { name: "ggml-cpu-skylakex.dll", size: 1_064_448, sha256: "1677c24c9dfc47e78af1a23151c39d7275198bc6195c6d3c6b303ab845527d48" },
                    FileSpec { name: "ggml-cpu-sse42.dll", size: 854_016, sha256: "12750ca1f363f89aac65897eec07e263f529fd4935d0ee12922663c7904b95e2" },
                    FileSpec { name: "ggml-cpu-x64.dll", size: 859_136, sha256: "c693e520294a5c4c664676d32a5adbd4dd4afc737abd7f722299833d46807ad1" },
                ],
            },
            dir: "bin",
        },
        // whisper.cpp needs the Visual C++ runtime, which a fresh Windows does not have. These are Microsoft's own
        // signed files. Python's package index is where they can be downloaded without an installer.
        Engine {
            asset: Pinned {
                url: "https://files.pythonhosted.org/packages/57/99/0571bb13baed5596b7b941254a51ed1bb70fa81e6f8d2bac25b104a84aa3/msvc_runtime-14.51.36231-cp314-cp314-win_amd64.whl",
                size: 2_110_765,
                sha256: "55a017355394fa78f87dbab6967cf2131398671ca0a77f8c97dadfc6c6f3de38",
            },
            kind: ArchiveKind::Zip,
            bundle: Bundle {
                id: "Visual C++ runtime 14.51.36231 x64",
                files: &[
                    FileSpec { name: "msvcp140.dll", size: 643_512, sha256: "7c26614e1d733892c2deac7e245ce115504b1d80592dd0a01b08e3e5a55f89ca" },
                    FileSpec { name: "vcomp140.dll", size: 212_920, sha256: "95d4ce4a6802d1e18b5e0e1722cc30ea72ca7e033f83828f05c0b7b993fe7cbf" },
                    FileSpec { name: "vcruntime140.dll", size: 178_616, sha256: "d1f4225df2cd877dbf130d5668a021dce3f94118455ff5ec952061c30afc9ce7" },
                    FileSpec { name: "vcruntime140_1.dll", size: 50_112, sha256: "a7146c08f89fe5b04541ab507cdb59ff7b44534d4ba3c668a426c6450a03434e" },
                ],
            },
            dir: "runtime",
        },
    ];
}

#[cfg(target_os = "macos")]
mod system {
    use super::*;

    pub const ONNXRUNTIME: &str = "libonnxruntime.dylib";
    pub const SHERPA_ONNX: &str = "libsherpa-onnx-c-api.dylib";
    pub const WHISPER_CLI: &str = "whisper-cli";

    /// For Apple silicon and Intel.
    pub static VOICE: Engine = Engine {
        asset: Pinned {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-osx-universal2-shared-lib.tar.bz2",
            size: 19_337_885,
            sha256: "852bacb8f69598e9fd8fa8d3ea9a0423c018e6b58940a88a940b8ca4ab0f2505",
        },
        kind: ArchiveKind::TarBz2,
        bundle: Bundle {
            id: "sherpa-onnx v2.0.3 osx-universal2-shared",
            files: &[
                FileSpec { name: "libsherpa-onnx-c-api.dylib", size: 10_385_200, sha256: "c11a8cd37a314b52605eafb6de5c02b01eede44e76d2cf34effc9475f40cc33b" },
                FileSpec { name: "libonnxruntime.dylib", size: 61_117_136, sha256: "0181c2458590a90540a64ec218a78c9a4879f55747349253e54fa97d0d8de7eb" },
            ],
        },
        dir: "lib",
    };

    /// whisper.cpp publishes no Mac program, so the app contains one (scripts/build-whisper-macos.sh).
    pub static SPEECH: &[Engine] = &[];
}

#[cfg(not(any(windows, target_os = "macos")))]
mod system {
    use super::*;

    pub const ONNXRUNTIME: &str = "libonnxruntime.so";
    pub const SHERPA_ONNX: &str = "libsherpa-onnx-c-api.so";
    pub const WHISPER_CLI: &str = "whisper-cli";

    pub static VOICE: Engine = Engine {
        asset: Pinned {
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-linux-x64-shared-lib.tar.bz2",
            size: 10_072_252,
            sha256: "898e710a00ae0ed64e82d8696f65e40969e18c65e664b41fa80c52c4d865bd33",
        },
        kind: ArchiveKind::TarBz2,
        bundle: Bundle {
            id: "sherpa-onnx v2.0.3 linux-x64-shared",
            files: &[
                FileSpec { name: "libsherpa-onnx-c-api.so", size: 5_795_392, sha256: "f45e3c716dcaaf910b344f834d96f362868c00a75898e0a14845410ab57fd853" },
                FileSpec { name: "libonnxruntime.so", size: 27_026_609, sha256: "4b3607aebd1784b26b6f9b20e4bd974c7ab8287043e4d095cb7d2cb40b5e566e" },
            ],
        },
        dir: "lib",
    };

    pub static SPEECH: &[Engine] = &[Engine {
        asset: Pinned {
            url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-ubuntu-x64.tar.gz",
            size: 10_413_708,
            sha256: "a6199027fe5b4239c84171d2bca4c0ff44ec86a515494d5a39b237b212d429bd",
        },
        kind: ArchiveKind::TarGz,
        // ggml picks one of the CPU backends at runtime.
        bundle: Bundle {
            id: "whisper.cpp b5907 whisper-bin-ubuntu-x64 (sha256 a6199027)",
            files: &[
                FileSpec { name: "whisper-cli", size: 976_112, sha256: "83dc7b79be42a240583f83ee7f8ebfe7b5e06b527a8f217c18a1d4101d215dff" },
                FileSpec { name: "libggml-base.so.1", size: 937_456, sha256: "82129799e23c20a8b7c6ae813ac548130a48e2c8841fafcf57408623ab90d8ea" },
                FileSpec { name: "libggml.so.1", size: 51_040, sha256: "149bbd3ffe568ec2843be25f742ac4141c77b64cbb12d0fca7cc6ab1775313d3" },
                FileSpec { name: "libwhisper.so.1", size: 620_168, sha256: "ce06f4d79c391f8128f8a51c885295db88be1ddba5be3efa6d4357d3265f2f1e" },
                FileSpec { name: "libggml-cpu-alderlake.so", size: 1_289_752, sha256: "6dd37efbfd9f23cb3d4ba04a6f127d16491ca59e0f69f87d6b4bcc1dfd3ff635" },
                FileSpec { name: "libggml-cpu-cannonlake.so", size: 1_367_680, sha256: "4052be28aa65ad5a4aa7fd8c52066c9a47f0e2b06a3420328db2b6bc7c33af7c" },
                FileSpec { name: "libggml-cpu-cascadelake.so", size: 1_383_768, sha256: "514b7fdecf230ac949e30a6d27fb41a40cc408689538f284aaf87a52adb4c535" },
                FileSpec { name: "libggml-cpu-cooperlake.so", size: 1_383_768, sha256: "2407a276a533845bce473979d583964b5fd50c4080a9d83e577d987880d39b00" },
                FileSpec { name: "libggml-cpu-haswell.so", size: 1_289_752, sha256: "dd11c26406af789121d3d5be61247d2925f2cb01bbcd3f9ef9c93bf22e4b9664" },
                FileSpec { name: "libggml-cpu-icelake.so", size: 1_383_768, sha256: "4bb370e92365d244d3d6ceb8be2c87f4eaf04efc3fc6028472044a7de437f6f7" },
                FileSpec { name: "libggml-cpu-ivybridge.so", size: 1_222_568, sha256: "8c6a5cd0e1ba1447ee0e695abac1ce4e693058928359f2be2293fdb4121df4f7" },
                FileSpec { name: "libggml-cpu-piledriver.so", size: 1_222_568, sha256: "96c8948d0e1dca13bb405722e051ed9397dc6a237c1f548a411340cc882fe2be" },
                FileSpec { name: "libggml-cpu-sandybridge.so", size: 1_235_024, sha256: "1cf09ea7e4da6c9f9145e383ac636feacbf820556d2520fedd145c398048c0c9" },
                FileSpec { name: "libggml-cpu-sapphirerapids.so", size: 1_650_104, sha256: "38064a45a0187027333568b60480d8a5a1e859950ecaa0a22faf613a22e2ab30" },
                FileSpec { name: "libggml-cpu-skylakex.so", size: 1_367_680, sha256: "9402bd891b83264ffdc03ea521adaf5fcd03597a423f569995a21e1eb9101d4f" },
                FileSpec { name: "libggml-cpu-sse42.so", size: 972_104, sha256: "2a5c2e229f277ea2e2832966ee7a509bf3bcfd0095a9a46938dc308d288c3722" },
                FileSpec { name: "libggml-cpu-x64.so", size: 972_184, sha256: "e67fea5634b1300d56f2b5152b10ef882ee75c0f2ad66066b84462422914d7de" },
                FileSpec { name: "libggml-cpu-zen4.so", size: 1_383_768, sha256: "64aa60f5d321ec708fef38b8425d0727a8be48e6f97962aa1f054c6286459dfb" },
            ],
        },
        dir: "bin",
    }];
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{install, net};

    #[test]
    fn engines_are_pinned_and_downloadable() {
        for e in SPEECH.iter().chain([&VOICE]) {
            assert_eq!(e.asset.sha256.len(), 64, "{}", e.bundle.id);
            assert!(net::host_allowed(&url::Url::parse(e.asset.url).unwrap()), "{}", e.asset.url);
            for f in e.bundle.files {
                assert_eq!(f.sha256.len(), 64, "{}", f.name);
                assert!(install::valid_windows_name(f.name) && install::is_code(f), "{}", f.name);
            }
        }
        for name in [ONNXRUNTIME, SHERPA_ONNX] {
            assert!(VOICE.bundle.files.iter().any(|f| f.name == name), "{name}");
        }
        assert!(SPEECH.is_empty() || SPEECH[0].bundle.files.iter().any(|f| f.name == WHISPER_CLI));
    }
}
