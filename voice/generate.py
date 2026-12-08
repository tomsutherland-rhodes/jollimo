"""Generate bm_lewis chapter audio and cache it in Supabase Storage.

This is the local half of the Jollimo voice pipeline. It never runs on Vercel.

    python voice/generate.py --book araby --chapter 1
    python voice/generate.py --book frankenstein --chapter 5 --force

The generated manifest is:
    audio/<book>/<chapter>/bm_lewis/<speed>/manifest.json

Each paragraph is one MP3 so the reader can highlight the paragraph it is playing.
"""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent
MODEL = Path(
    os.environ.get(
        "KOKORO_MODEL",
        r"C:\Users\south\Documents\deepseek-harness\default-workspace\voice-candidates\kokoro\kokoro-v1.0.int8.onnx",
    )
)
VOICES = Path(os.environ.get("KOKORO_VOICES", str(ROOT / "voices-male.npz")))
SITE = os.environ.get("JOLLIMO_SITE", "https://jollimo.com")
VOICE = "bm_lewis"
SPEED = 0.9
SAMPLE_RATE = 24000


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if value:
        return value
    secrets = Path(r"C:\Users\south\.dsh\secrets\jollimo-retired.env")
    if secrets.exists():
        for line in secrets.read_text(encoding="utf-8").splitlines():
            if line.startswith(name + "="):
                return line.split("=", 1)[1].strip()
    raise SystemExit(f"missing {name}")


def patched_create_audio(self, phonemes, voice, speed):
    """The installed kokoro_onnx sends speed as int32; this export wants float."""
    tokens = np.array(self.tokenizer.tokenize(phonemes), dtype=np.int64)[:510]
    style = voice[len(tokens)]
    inputs = {
        "input_ids": [[0, *tokens, 0]],
        "style": np.array(style, dtype=np.float32),
        "speed": np.array([speed], dtype=np.float32),
    }
    audio = self.sess.run(None, inputs)[0]
    return np.asarray(audio).reshape(-1), SAMPLE_RATE


def fetch_paragraphs(book: str, chapter: int) -> list[str]:
    url = f"{SITE}/book/{urllib.parse.quote(book)}/{chapter}/"
    req = urllib.request.Request(url, headers={"User-Agent": "JollimoVoice/1.0"})
    with urllib.request.urlopen(req, timeout=45) as response:
        source = response.read().decode("utf-8", "replace")
    source = re.sub(
        r'<(?:span|div)[^>]*class="[^"]*(?:interlinear-gloss|glossed|reader-checkpoint)[^"]*"[^>]*>.*?</(?:span|div)>',
        " ",
        source,
        flags=re.S | re.I,
    )
    paragraphs = []
    for raw in re.findall(r'<p class="(?:paragraph|stanza)"[^>]*>(.*?)</p>', source, re.S | re.I):
        text = re.sub(r"<[^>]+>", " ", raw)
        text = html.unescape(text)
        text = re.sub(r"\s+", " ", text).strip()
        if len(text) > 1:
            paragraphs.append(text)
    return paragraphs


def chunks(text: str, limit: int = 900) -> list[str]:
    sentences = re.split(r"(?<=[.!?])\s+", text)
    out, current = [], ""
    for sentence in sentences:
        if not sentence:
            continue
        if len(sentence) > limit:
            sentence = sentence[:limit]
        if current and len(current) + 1 + len(sentence) > limit:
            out.append(current.strip())
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        out.append(current.strip())
    return out or [text[:limit]]


def wav_to_mp3(samples: np.ndarray, path: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / "paragraph.wav"
        with __import__("wave").open(str(wav_path), "wb") as handle:
            handle.setnchannels(1)
            handle.setsampwidth(2)
            handle.setframerate(SAMPLE_RATE)
            handle.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
        subprocess.run(
            ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "64k", str(path)],
            check=True,
        )


def synthesize(engine: Kokoro, text: str) -> tuple[np.ndarray, float]:
    pieces = []
    for part in chunks(text):
        samples, _ = engine.create(part, voice=VOICE, speed=SPEED, lang="en-us")
        pieces.append(np.asarray(samples, dtype=np.float32))
        pieces.append(np.zeros(int(0.12 * SAMPLE_RATE), dtype=np.float32))
    audio = np.concatenate(pieces) if pieces else np.zeros(0, dtype=np.float32)
    return audio, len(audio) / SAMPLE_RATE


def upload(path: str, data: bytes, content_type: str) -> str:
    base = env("SUPABASE_URL").rstrip("/")
    key = env("SUPABASE_SERVICE_ROLE_KEY")
    target = f"{base}/storage/v1/object/audio/{urllib.parse.quote(path, safe='/')}"
    request = urllib.request.Request(
        target,
        data=data,
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": content_type,
            "x-upsert": "true",
        },
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        if response.status not in (200, 201):
            raise RuntimeError(f"upload failed {response.status}")
    return f"{base}/storage/v1/object/public/audio/{urllib.parse.quote(path, safe='/')}"


def clean_word(value: str) -> str:
    import re
    return re.sub(r"^[^\w]+|[^\w']+$", "", " ".join(str(value or "").split()), flags=re.UNICODE).lower()


def word_url(word: str) -> tuple[str, str]:
    cleaned = clean_word(word)
    digest = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()
    path = f"words/{digest}/bm_lewis.mp3"
    base = env("SUPABASE_URL").rstrip("/")
    return cleaned, f"{base}/storage/v1/object/public/audio/{path}"


def generate_word(word: str) -> dict:
    cleaned, url = word_url(word)
    if not cleaned:
        raise SystemExit("empty word")
    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            if response.status == 200:
                return {"state": "ready", "cached": True, "word": cleaned, "url": url}
    except Exception:
        pass
    engine = Kokoro(str(MODEL), str(VOICES))
    engine._create_audio = patched_create_audio.__get__(engine, Kokoro)
    samples, _ = engine.create(cleaned, voice=VOICE, speed=0.9, lang="en-us")
    with tempfile.TemporaryDirectory() as tmp:
        mp3 = Path(tmp) / "word.mp3"
        wav_to_mp3(np.asarray(samples, dtype=np.float32), mp3)
        url = upload(f"words/{hashlib.sha256(cleaned.encode('utf-8')).hexdigest()}/bm_lewis.mp3", mp3.read_bytes(), "audio/mpeg")
    return {"state": "ready", "cached": False, "word": cleaned, "url": url}


def manifest_is_ready(book: str, chapter: int) -> bool:
    path = f"{book}/{chapter}/{VOICE}/{SPEED:.2f}/manifest.json"
    url = f"{env('SUPABASE_URL').rstrip('/')}/storage/v1/object/public/audio/{path}"
    try:
        with urllib.request.urlopen(url, timeout=15) as response:
            return response.status == 200
    except Exception:
        return False


def generate(book: str, chapter: int, force: bool = False) -> dict:
    if not force and manifest_is_ready(book, chapter):
        return {"state": "ready", "cached": True, "book": book, "chapter": chapter}
    paragraphs = fetch_paragraphs(book, chapter)
    if not paragraphs:
        raise SystemExit("no paragraphs found")
    engine = Kokoro(str(MODEL), str(VOICES))
    engine._create_audio = patched_create_audio.__get__(engine, Kokoro)
    base_path = f"{book}/{chapter}/{VOICE}/{SPEED:.2f}"
    manifest = {"book": book, "chapter": chapter, "voice": VOICE, "speed": SPEED, "paragraphs": []}
    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = Path(tmp)
        for index, text in enumerate(paragraphs):
            audio, duration = synthesize(engine, text)
            mp3 = tmpdir / f"p{index:03d}.mp3"
            wav_to_mp3(audio, mp3)
            url = upload(f"{base_path}/p{index:03d}.mp3", mp3.read_bytes(), "audio/mpeg")
            manifest["paragraphs"].append({"index": index, "text": text, "url": url, "duration": round(duration, 2)})
    upload(f"{base_path}/manifest.json", json.dumps(manifest, ensure_ascii=False).encode("utf-8"), "application/json")
    return {"state": "ready", "cached": False, "book": book, "chapter": chapter, "paragraphs": len(paragraphs)}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--book", required=True)
    parser.add_argument("--chapter", type=int, required=True)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    print(json.dumps(generate(args.book, args.chapter, args.force), indent=2))


if __name__ == "__main__":
    main()
