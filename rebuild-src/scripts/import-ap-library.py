#!/usr/bin/env python3
"""Import the catalogued AP English Library EPUBs into Jollimo's units.json format.

Dry run is the default. It never writes into Passage Reading/books unless --install is passed.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
import zipfile
from collections import Counter
from html import unescape
from pathlib import Path

from lxml import etree, html

LIBRARY = Path(r"D:\AP-English-Library")
EXISTING = Path(r"C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\rebuild\src\data\books.json")
DEST = Path(r"C:\Users\south\Documents\40 Tooling\4 Websites\Passage Reading\books")
REPORT = Path(r"C:\Users\south\Documents\40 Tooling\4 Websites\Jollimo\rebuild\.data\ap-library-import.json")

FORM_GENRE = {
    "poetry": "poetry",
    "drama": "play",
    "novel": "prose",
    "short fiction": "prose",
    "essay / nonfiction": "prose",
}

BLOCK_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6", "p", "blockquote", "li", "pre"}
STRUCTURAL = re.compile(r"\b(CHAPTER|Chapter|BOOK|Book|PART|Part|ACT|Act|SCENE|Scene|ESSAY|Essay|LECTURE|Lecture|SECTION|Section)\b")
NOISE = re.compile(
    r"(Project Gutenberg|gutenberg\.org|This eBook is for the use|START OF (THE|THIS) PROJECT|END OF (THE|THIS) PROJECT|"
    r"Transcriber|Produced by|Character set encoding|\*\*\* ?START|\*\*\* ?END)",
    re.I,
)


def norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", str(value or "")).lower())


def slugify(value: str) -> str:
    value = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    value = re.sub(r"[^a-zA-Z0-9]+", "-", value).strip("-").lower()
    return value or "untitled"


def file_text(node) -> str:
    raw = etree.tostring(node, encoding="unicode", method="html")
    raw = re.sub(r"<br\s*/?>", "\n", raw, flags=re.I)
    raw = re.sub(r"<[^>]+>", "", raw)
    raw = unescape(raw).replace("\xa0", " ").replace("\r", "")
    lines = []
    for line in raw.split("\n"):
        line = re.sub(r"[ \t]+", " ", line).strip()
        if line:
            lines.append(line)
    return "\n".join(lines)


def blocks_of(path: Path):
    root = html.fromstring(path.read_bytes())
    body = root.find(".//body")
    if body is None:
        return []
    nodes = body.xpath(".//h1|.//h2|.//h3|.//h4|.//h5|.//h6|.//p|.//blockquote|.//li|.//pre")
    out = []
    for node in nodes:
        if any(a.tag in BLOCK_TAGS for a in node.iterancestors() if a is not body):
            continue
        text = file_text(node)
        if not text or NOISE.search(text):
            continue
        tag = node.tag.lower()
        out.append({"tag": tag, "heading": tag in {"h1", "h2", "h3", "h4", "h5", "h6"}, "text": text})
    if not out:
        text = file_text(body)
        if text and not NOISE.search(text):
            out.append({"tag": "p", "heading": False, "text": text})
    found_words = sum(words(block["text"]) for block in out)
    body_text = file_text(body)
    if body_text and words(body_text) > max(800, found_words * 2):
        out = [{"tag": "p", "heading": False, "text": body_text}]
    return out


def read_epub(path: Path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        opf_name = next((name for name in names if name.lower().endswith(".opf")), None)
        if not opf_name:
            return []
        opf = etree.fromstring(archive.read(opf_name))
        ns = {"opf": "http://www.idpf.org/2007/opf"}
        base = opf_name.rsplit("/", 1)[0] + "/" if "/" in opf_name else ""
        manifest = {item.get("id"): item.get("href") for item in opf.findall(".//opf:manifest/opf:item", ns)}
        spine = [item.get("idref") for item in opf.findall(".//opf:spine/opf:itemref", ns)]
        docs = []
        for idref in spine:
            href = manifest.get(idref)
            if not href:
                continue
            member = base + href
            if member not in names:
                continue
            with archive.open(member) as handle:
                docs.append(blocks_of_path(handle))
        return docs


def blocks_of_path(handle):
    root = html.fromstring(handle.read())
    body = root.find(".//body")
    if body is None:
        return []
    nodes = body.xpath(".//h1|.//h2|.//h3|.//h4|.//h5|.//h6|.//p|.//blockquote|.//li|.//pre")
    out = []
    for node in nodes:
        if any(a.tag in BLOCK_TAGS for a in node.iterancestors() if a is not body):
            continue
        text = file_text(node)
        if not text or NOISE.search(text):
            continue
        tag = node.tag.lower()
        out.append({"tag": tag, "heading": tag in {"h1", "h2", "h3", "h4", "h5", "h6"}, "text": text})
    if not out:
        text = file_text(body)
        if text and not NOISE.search(text):
            out.append({"tag": "p", "heading": False, "text": text})
    found_words = sum(words(block["text"]) for block in out)
    body_text = file_text(body)
    if body_text and words(body_text) > max(800, found_words * 2):
        out = [{"tag": "p", "heading": False, "text": body_text}]
    return out


def words(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9\u2019'-]+", text))


def structural_title(text: str):
    match = STRUCTURAL.search(text)
    if not match:
        return None
    title = text[match.start():].strip()
    title = re.sub(r"\s+", " ", title)
    return title[:160]


def split_blocks(blocks, genre: str, fallback_title: str):
    units = []
    current = []
    title = fallback_title
    structural_mode = genre != "poetry"

    def flush():
        nonlocal current, title
        text = "\n\n".join(block["text"] for block in current).strip()
        if words(text) >= 25:
            units.append({"title": title or fallback_title, "text": text})
        current = []

    if genre == "poetry":
        # Each spine document is normally one poem. Within a document, headings start poems.
        for doc in blocks:
            for block in doc:
                if block["heading"]:
                    if current:
                        flush()
                    title = block["text"].split("\n", 1)[0].strip()[:160]
                else:
                    current.append(block)
            if current:
                flush()
        return units

    flat = [block for doc in blocks for block in doc]
    starts = []
    for index, block in enumerate(flat):
        if block["heading"]:
            found = structural_title(block["text"])
            if found:
                starts.append((index, found))
    if starts:
        first = starts[0][0]
        flat = flat[first:]
        starts = [(index - first, found) for index, found in starts]
        section = ""
        for n, (index, found) in enumerate(starts):
            kind = found.split(maxsplit=1)[0].upper()
            if kind in {"BOOK", "PART", "ACT"}:
                section = found
            end = starts[n + 1][0] if n + 1 < len(starts) else len(flat)
            body = flat[index + 1:end]
            text = "\n\n".join(block["text"] for block in body).strip()
            if words(text) >= 25:
                unit_title = found
                if section and not found.upper().startswith(section.upper()):
                    unit_title = f"{section} — {found}"
                units.append({"title": unit_title, "text": text})
        return units

    # No structural headings: one unit, or split very long prose into readable parts.
    text = "\n\n".join(block["text"] for block in flat).strip()
    if not text:
        return []
    if words(text) > 7000:
        paragraphs = [block["text"] for block in flat]
        chunk = []
        chunk_words = 0
        part = 1
        for paragraph in paragraphs:
            w = words(paragraph)
            if chunk and chunk_words + w > 2800:
                units.append({"title": f"{fallback_title} · part {part}", "text": "\n\n".join(chunk)})
                part += 1
                chunk, chunk_words = [], 0
            chunk.append(paragraph)
            chunk_words += w
        if chunk:
            units.append({"title": f"{fallback_title} · part {part}", "text": "\n\n".join(chunk)})
    else:
        units.append({"title": fallback_title, "text": text})
    return units


def dedupe_units(units):
    seen = set()
    clean = []
    for unit in units:
        key = hashlib.sha256(norm(unit["text"]).encode("utf-8")).hexdigest()
        if key in seen:
            continue
        seen.add(key)
        clean.append(unit)
    return clean


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()

    catalog = list(csv.DictReader((LIBRARY / "catalog.csv").open(encoding="utf-8-sig")))
    existing = json.loads(EXISTING.read_text(encoding="utf-8"))
    existing_keys = {f"{norm(book.get('author'))}|{norm(book.get('title'))}" for book in existing}
    existing_slugs = {book.get("slug") for book in existing}
    used_slugs = set(existing_slugs)
    report = {"catalog": len(catalog), "skipped_existing": [], "errors": [], "books": []}
    selected = 0
    for row in catalog:
        if args.limit and selected >= args.limit:
            break
        title = (row.get("Title") or "").strip()
        author = (row.get("Author") or "").strip() or "Unknown"
        key = f"{norm(author)}|{norm(title)}"
        if key in existing_keys:
            report["skipped_existing"].append({"title": title, "author": author})
            continue
        form = (row.get("Form") or "").strip().lower()
        genre = FORM_GENRE.get(form)
        if not genre:
            report["errors"].append({"title": title, "author": author, "error": f"unknown form {form}"})
            continue
        path = LIBRARY / row["Folder"] / row["File"]
        if not path.exists():
            report["errors"].append({"title": title, "author": author, "error": "file missing"})
            continue
        try:
            docs = read_epub(path)
            units = dedupe_units(split_blocks(docs, genre, title))
        except Exception as error:  # noqa: BLE001 - the report is the point
            report["errors"].append({"title": title, "author": author, "error": type(error).__name__ + ": " + str(error)})
            continue
        if not units:
            report["errors"].append({"title": title, "author": author, "error": "no readable units"})
            continue
        slug = "ap-" + slugify(title)
        if slug in used_slugs:
            slug += "-" + slugify(author)
        suffix = 2
        base_slug = slug
        while slug in used_slugs:
            slug = f"{base_slug}-{suffix}"
            suffix += 1
        used_slugs.add(slug)
        year = (row.get("Year") or "").strip()
        try:
            year = int(year) if year else None
        except ValueError:
            year = None
        book = {
            "slug": slug,
            "title": title,
            "author": author,
            "year": year,
            "genre": genre,
            "section": "Poetry" if genre == "poetry" else "Plays" if genre == "play" else "Prose",
            "source": "AP English Library · " + (row.get("Source") or "Project Gutenberg"),
            "courses": row.get("Courses") or "",
            "catalog_file": row["File"],
            "units": units,
        }
        report["books"].append({**{k: v for k, v in book.items() if k != "units"}, "units": [{"title": unit["title"], "words": words(unit["text"])} for unit in units]})
        selected += 1
        if args.install:
            folder = DEST / slug
            folder.mkdir(parents=True, exist_ok=True)
            raw = {
                "slug": slug,
                "title": title,
                "author": author,
                "year": year,
                "genre": genre,
                "source": book["source"],
                "units": [
                    {
                        "title": unit["title"],
                        "text": unit["text"],
                        "words": words(unit["text"]),
                        "lines": len(unit["text"].splitlines()),
                    }
                    for unit in units
                ],
            }
            (folder / "units.json").write_text(json.dumps(raw, ensure_ascii=False, indent=2), encoding="utf-8")

    report["imported"] = len(report["books"])
    report["total_units"] = sum(len(book["units"]) for book in report["books"])
    report["total_words"] = sum(unit["words"] for book in report["books"] for unit in book["units"])
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "catalog": report["catalog"],
        "imported": report["imported"],
        "skipped_existing": len(report["skipped_existing"]),
        "errors": len(report["errors"]),
        "units": report["total_units"],
        "words": report["total_words"],
        "report": str(REPORT),
    }, indent=2))
    if report["errors"]:
        for error in report["errors"][:20]:
            print("ERR", error, file=sys.stderr)


if __name__ == "__main__":
    main()
