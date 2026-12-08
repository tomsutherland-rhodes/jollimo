# Jollimo voice: bm_lewis

Kokoro-82M narration for Jollimo's Listen control. The model runs on the
generation machine, not on Vercel. The website only reads a manifest and MP3s
from the public `audio` bucket.

## What is installed

- `kokoro-v1.0.int8.onnx` — 92 MB local model
- `voices-male.npz` — the six male Kokoro voices, including `bm_lewis`
- `kokoro-onnx` + `onnxruntime` in the local `tts-venv`
- `ffmpeg` on `PATH`

The local model lives outside this repo at:

```text
C:\Users\south\Documents\deepseek-harness\default-workspace\voice-candidates\kokoro\kokoro-v1.0.int8.onnx
```

Set `KOKORO_MODEL` if it moves.

## Generate one chapter

```powershell
C:\Users\south\Documents\deepseek-harness\default-workspace\tts-venv\Scripts\python.exe voice\generate.py --book araby --chapter 1
```

The worker writes:

```text
audio/<book>/<chapter>/bm_lewis/0.90/p000.mp3
audio/<book>/<chapter>/bm_lewis/0.90/manifest.json
```

and uploads them to the public Supabase `audio` bucket.

## Run the on-demand queue

The reader calls `/listen?book=...&chapter=...`. If the manifest is missing, the
door inserts a `tts-job` event and returns `202 preparing`. This worker polls
that queue and generates the chapter:

```powershell
C:\Users\south\Documents\deepseek-harness\default-workspace\tts-venv\Scripts\python.exe voice\worker.py
```

It must be running for new chapters to become available without a redeploy.

## Cache design

- one MP3 per paragraph, so the reader can highlight the current paragraph;
- keyed by book, chapter, voice and speed;
- manifests and audio are cached permanently;
- cache misses are queued, never synthesized inside Vercel;
- browser `speechSynthesis` remains the fallback if the worker or storage is
  unavailable.

## Privacy and licensing

Only public book text is sent to the generator. Do **not** add pupil notes,
messages or checkpoint answers to this pipeline.

Kokoro is open-source, but the model and official voice pack have their own
licences. Verify the exact model and voice licences before redistributing the
weights or generated audio outside this project.
