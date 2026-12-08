"""Poll the Jollimo TTS queue and turn requests into cached bm_lewis audio.

Run this on the machine with the Kokoro model:

    C:\\Users\\south\\Documents\\deepseek-harness\\default-workspace\\tts-venv\\Scripts\\python.exe voice\\worker.py

The web app only enqueues a job when a chapter has no manifest. This process does
the synthesis and writes the result to Supabase Storage.
"""
from __future__ import annotations

import json
import os
import time
import urllib.parse
import urllib.request

from generate import env, generate, generate_word

BASE = env("SUPABASE_URL").rstrip("/")
KEY = env("SUPABASE_SERVICE_ROLE_KEY")


def call(path: str, method: str = "GET", body=None):
    headers = {
        "apikey": KEY,
        "Authorization": f"Bearer {KEY}",
        "Accept-Profile": "door",
        "Content-Profile": "door",
        "Content-Type": "application/json",
    }
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(BASE + "/rest/v1" + path, data=data, method=method, headers=headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        text = response.read().decode("utf-8")
        return json.loads(text) if text else None


def mark(event_id: int, status: str, **extra) -> None:
    call(
        f"/events?id=eq.{int(event_id)}",
        "PATCH",
        {"meta": {"voice": "bm_lewis", "status": status, **extra}},
    )


def once() -> int:
    rows = call("/events?kind=eq.tts-job&select=id,unit,meta&order=at.asc&limit=20") or []
    processed = 0
    for row in rows:
        meta = row.get("meta") or {}
        if meta.get("status") not in (None, "queued"):
            continue
        try:
            book = str(meta.get("book") or "").strip()
            chapter = int(meta.get("chapter") or 0)
            if not book or chapter < 1:
                mark(row["id"], "error", error="bad job")
                continue
            mark(row["id"], "processing")
            result = generate(book, chapter)
            mark(row["id"], "done", paragraphs=result.get("paragraphs"), cached=result.get("cached", False))
            print(json.dumps({"event": row["id"], "unit": row.get("unit"), **result}), flush=True)
            processed += 1
        except Exception as error:
            mark(row["id"], "error", error=str(error)[:300])
            print(json.dumps({"event": row["id"], "error": str(error)[:300]}), flush=True)
    word_rows = call("/events?kind=eq.tts-word&select=id,unit,meta&order=at.asc&limit=40") or []
    for row in word_rows:
        meta = row.get("meta") or {}
        if meta.get("status") not in (None, "queued"):
            continue
        try:
            word = str(meta.get("word") or "").strip()
            if not word:
                mark(row["id"], "error", error="bad word")
                continue
            mark(row["id"], "processing")
            result = generate_word(word)
            mark(row["id"], "done", **result)
            print(json.dumps({"event": row["id"], "unit": row.get("unit"), **result}), flush=True)
            processed += 1
        except Exception as error:
            mark(row["id"], "error", error=str(error)[:300])
            print(json.dumps({"event": row["id"], "error": str(error)[:300]}), flush=True)
    return processed


if __name__ == "__main__":
    print("bm_lewis worker ready", flush=True)
    while True:
        try:
            handled = once()
        except Exception as error:
            print(json.dumps({"worker_error": str(error)[:300]}), flush=True)
            handled = 0
        time.sleep(8 if handled else 12)
