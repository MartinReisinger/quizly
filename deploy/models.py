"""Install verified Pocket TTS assets in a dedicated directory outside the image."""
import hashlib
import json
import struct
import subprocess
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

revision = "71a4d6d11a76e26b98709fa163477c77d16bdbdb"
base = f"https://huggingface.co/Alias-Alias/pocket-3-3-0-tts-onnx/resolve/{revision}"
root = Path(sys.argv[1])


def first_voice(data):
    # The binary bundle contains a length-prefixed name and a list of tensors per voice.
    offset = 9

    def read(fmt):
        nonlocal offset
        values = struct.unpack_from("<" + fmt, data, offset)
        offset += struct.calcsize("<" + fmt)
        return values[0]

    def skip(n):
        nonlocal offset
        offset += n

    skip(read("H"))
    for _ in range(read("H")):
        skip(read("H"))
        skip(1)
        skip(read("B") * 4)
        skip(read("I"))
    if not 9 < offset <= len(data):
        raise ValueError("Invalid voice state")
    return data[:offset]


def install(lang):
    folder = root / lang
    folder.mkdir(exist_ok=True, parents=True)

    def download(name):
        return subprocess.check_output(["curl", "-fsSL", "--retry", "4", f"{base}/{lang}/{name}"])

    manifest = download("package-manifest.json")
    for name, info in json.loads(manifest)["files"].items():
        if Path(name).name != name or name in ("validation.json", "frontend-fixtures.json"):
            continue
        file = folder / name
        data = file.read_bytes() if file.exists() else b""
        if hashlib.sha256(data).hexdigest() != info["sha256"]:
            data = download(name)
            if hashlib.sha256(data).hexdigest() != info["sha256"]:
                raise ValueError(f"Bad checksum for {lang}/{name}")
            if name == "voices.bin":
                data = first_voice(data)
            file.write_bytes(data)
    (folder / "package-manifest.json").write_bytes(manifest)
    print(lang, sum(f.stat().st_size for f in folder.iterdir()), flush=True)


with ThreadPoolExecutor(3) as pool:
    list(pool.map(install, "en de es it fr pt nl".split()))
