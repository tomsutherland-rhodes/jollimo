#!/usr/bin/env node
// Build the Reading Boost pilot packs from a reviewed spec.
// Usage: node scripts/build-reading-boost-games.mjs [--spec scripts/reading-boost-pilot-spec.json]
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GAME_REGISTRY } from "../lib/game-registry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BOOKS = JSON.parse(readFileSync(resolve(ROOT, "rebuild-src/src/data/books.json"), "utf8"));
const specArg = process.argv.indexOf("--spec");
const SPEC_PATH = specArg >= 0 ? resolve(ROOT, process.argv[specArg + 1]) : resolve(ROOT, "scripts/reading-boost-pilot-spec.json");
const spec = JSON.parse(readFileSync(SPEC_PATH, "utf8"));
const bySlug = new Map(BOOKS.map((book) => [book.slug, book]));
const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
const allText = (line) => line.text;
const tokenCount = (text) => String(text || "").trim().split(/\s+/).filter(Boolean).length;

function ordinaryLines(book) {
  const speech = /^[A-Z][A-Z0-9 .'’\-]{1,38}\.?$/.test(book.genre === "poetry" ? "" : "");
  const sections = [];
  for (const unit of book.units) {
    const lines = [];
    let n = 0;
    if (book.genre === "poetry") {
      for (const raw of String(unit.text || "").split(/\r?\n/)) {
        const text = raw.trim();
        if (!text) continue;
        n += 1;
        lines.push({ type: "verse", id: `${book.slug}-${unit.index}-L${n}`, number: n, text });
      }
    } else if (book.genre === "play" || book.genre === "drama") {
      for (const raw of String(unit.text || "").split(/\r?\n/)) {
        const text = raw.trim();
        if (!text) continue;
        if (/^\[.*\]$/.test(text) || /^\(.*\)$/.test(text)) {
          lines.push({ type: "stage", text });
          continue;
        }
        if (/^[A-Z][A-Z0-9 .'’\-]{1,38}\.?$/.test(text) && !/^(?:ACT|SCENE|PART)\b/.test(text)) {
          lines.push({ type: "speaker", text: text.replace(/\.$/, "") });
          continue;
        }
        n += 1;
        lines.push({ type: "verse", id: `${book.slug}-${unit.index}-L${n}`, number: n, text });
      }
    } else {
      for (const block of unit.blocks || []) {
        const paragraph = (block.lines || []).join(" ").replace(/\s+/g, " ").trim();
        if (!paragraph) continue;
        const sentences = paragraph.match(/[^.!?…]+[.!?…]+["'”’)\]]*|[^.!?…]+$/g) || [paragraph];
        for (const raw of sentences) {
          const text = raw.trim();
          if (text.length < 12) continue;
          n += 1;
          lines.push({ type: "verse", id: `${book.slug}-${unit.index}-L${n}`, number: n, text });
        }
      }
    }
    sections.push({
      id: `${book.slug}-${unit.index}`,
      label: unit.title || `Section ${unit.index}`,
      short: String(unit.index),
      setting: "",
      lines,
      stages: [],
    });
  }
  return sections;
}

function readerTokens(unit) {
  const tokens = [];
  for (const block of unit.blocks || []) {
    if (block.kind === "stanza") {
      for (const line of block.lines || []) tokens.push(...String(line).trim().split(/\s+/).filter(Boolean));
    } else {
      tokens.push(...String((block.lines || []).join(" ")).trim().split(/\s+/).filter(Boolean));
    }
  }
  return tokens;
}

function noteFor(book, unit, quote) {
  const tokens = readerTokens(unit);
  const wanted = String(quote || "").trim().split(/\s+/).filter(Boolean);
  const hits = [];
  for (let index = 0; index <= tokens.length - wanted.length; index += 1) {
    if (wanted.every((word, offset) => tokens[index + offset] === word)) hits.push(index);
  }
  if (hits.length !== 1) throw new Error(`${book.slug} :: ${unit.title}: note anchor matched ${hits.length} times for "${quote}"`);
  return {
    book: book.slug,
    chapter: unit.index,
    unit: unit.title,
    fromWord: hits[0],
    toWord: hits[0] + wanted.length - 1,
    quote: wanted.join(" "),
  };
}

const built = [];
for (const entry of spec) {
  const book = bySlug.get(entry.slug);
  if (!book) throw new Error(`Unknown pilot work: ${entry.slug}`);
  const scenes = ordinaryLines(book);
  const lineRows = scenes.flatMap((scene) => scene.lines.filter((line) => line.type === "verse").map((line) => ({ scene, line, text: line.text })));
  entry.stages.forEach((stage, index) => {
    const matches = lineRows.filter((row) => allText(row.line).includes(stage.target));
    if (matches.length !== 1) throw new Error(`${entry.slug}: target matched ${matches.length} lines: ${stage.target}`);
    const { scene, line } = matches[0];
    const unit = book.units[scenes.indexOf(scene)];
    if (!unit) throw new Error(`${entry.slug}: no reader unit for target scene`);
    scene.stages.push({
      id: `${entry.slug}-s${index + 1}`,
      annotation: stage.annotation,
      prompt: stage.prompt,
      targetLineIds: [line.id],
      success: stage.success,
      hint: stage.hint,
      depth: stage.depth || "",
      note: noteFor(book, unit, line.text),
    });
  });
  const gameId = `${entry.slug}-reading-boost`;
  const content = {
    version: 1,
    id: gameId,
    placeholder: false,
    title: book.title,
    section: "Reading Boost pilot",
    author: book.author,
    source: book.source || "Jollimo reading text",
    scenes,
    reflection: entry.reflection || "Which line did you keep? Use one of your marked lines as your evidence.",
    idleLabel: "Pause",
  };
  const dir = resolve(ROOT, "games", entry.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "poem-content.js"), `window.POEM_LAB_CONTENT = ${JSON.stringify(content)};\n`);
  cpSync(resolve(ROOT, "games/midsummer/shell.css"), resolve(dir, "shell.css"));
  cpSync(resolve(ROOT, "games/midsummer/game.js"), resolve(dir, "game.js"));
  const sceneNoun = /play|drama/i.test(book.genre) ? "scenes" : "sections";
  let html = readFileSync(resolve(ROOT, "games/midsummer/index.html"), "utf8");
  html = html
    .replace("<title>Reading Boost — A Midsummer Night's Dream</title>", `<title>Reading Boost — ${esc(book.title)}</title>`)
    .replace('<h1 id="overture-title">A Midsummer Night\'s Dream</h1>', `<h1 id="overture-title">${esc(book.title)}</h1>`)
    .replace("Nine scenes. Twenty-three lines to find. No marks — just the evidence you notice.", `${scenes.length} ${sceneNoun}. ${entry.stages.length} lines to find. No marks — just the evidence you notice.`)
    .replace("<span>23 lines to find</span>", `<span>${entry.stages.length} lines to find</span>`)
    .replace("<span>9 scenes</span>", `<span>${scenes.length} ${sceneNoun}</span>`);
  writeFileSync(resolve(dir, "index.html"), html);
  built.push({ id: gameId, book: entry.slug, title: book.title, unit: `${entry.slug}::reading-boost`, scenes: scenes.length, stages: entry.stages.length, version: 1 });
  console.log(`${entry.slug}: ${scenes.length} sections · ${lineRows.length} verse lines · ${entry.stages.length} stages`);
}

const merged = { ...GAME_REGISTRY };
for (const entry of built) merged[entry.id] = entry;
writeFileSync(
  resolve(ROOT, "lib/game-registry.mjs"),
  `// Published Reading Boost game definitions.\n// Keep this registry in step with games/<book>/poem-content.js: game-session\n// validation uses the expected stage count and the unit-scoped weekly key.\nexport const GAME_REGISTRY = Object.freeze(${JSON.stringify(merged, null, 2)});\n\nexport function gameFor(gameId) {\n  return GAME_REGISTRY[String(gameId || "")] || null;\n}\n`,
);
writeFileSync(resolve(ROOT, "games/registry.json"), JSON.stringify(Object.values(merged), null, 2) + "\n");
const cards = Object.values(merged).map((game) => `<a class="game-card" href="/games/${esc(game.book)}/"><span class="game-kicker">${esc(game.book === "midsummer" ? "The whole play" : "Pilot edition")}</span><strong>${esc(game.title)}</strong><span class="game-meta">${game.stages} lines to find · ${game.scenes} sections</span><span class="game-go">Open the prompt book →</span></a>`).join("");
const hub = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b090e">
  <title>Reading Boost — Jollimo</title>
  <style>
    :root { --paper:#f3ede1; --ink:#232019; --muted:#6b6256; --plum:#5b3a6e; --line:rgba(35,32,25,.16); --serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif; --sans:"Space Grotesk",ui-sans-serif,system-ui,sans-serif; }
    * { box-sizing:border-box; } body { margin:0; background:radial-gradient(900px 480px at 12% 0,rgba(91,58,110,.10),transparent 65%),var(--paper); color:var(--ink); font-family:var(--sans); }
    a { color:inherit; } .top { display:flex; align-items:center; gap:16px; min-height:56px; padding:0 max(24px,calc((100vw - 1180px)/2)); background:#0b090e; color:#f1e7d5; }
    .brand { display:inline-flex; align-items:center; gap:9px; color:#f1e7d5; text-decoration:none; font-weight:600; font-size:17px; letter-spacing:-.02em; } .mark { width:24px; height:24px; display:grid; place-items:center; border-radius:7px; background:linear-gradient(145deg,#7b5591,#4d2d61); font:italic 14px/1 var(--serif); } .dot { color:#d6a95f; }
    .tag { margin-left:6px; border:1px solid rgba(242,230,210,.24); border-radius:999px; padding:5px 9px; color:#d6a95f; font-size:9px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; }
    .top nav { margin-left:auto; display:flex; gap:20px; } .top nav a { color:#bfae93; text-decoration:none; font-size:9px; font-weight:650; letter-spacing:.13em; text-transform:uppercase; }
    .wrap { width:min(1180px,calc(100% - 32px)); margin:0 auto; padding:42px 0 56px; } .hero { border-bottom:1px solid var(--line); padding:0 0 28px; }
    .kicker { margin:0 0 10px; color:var(--plum); font-size:10px; font-weight:700; letter-spacing:.16em; text-transform:uppercase; } h1 { margin:0; font:400 clamp(40px,5vw,68px)/.97 var(--serif); letter-spacing:-.045em; } .lede { max-width:56ch; margin:14px 0 0; color:var(--muted); font:18px/1.55 var(--serif); }
    .hero-board { margin:21px 0 0; } .hero-board a { display:inline-flex; align-items:center; gap:10px; border-radius:999px; padding:13px 19px; background:#1b1424; color:#f4e5c9; text-decoration:none; font-size:10px; font-weight:750; letter-spacing:.11em; text-transform:uppercase; box-shadow:0 18px 32px -23px rgba(35,20,40,.85); transition:transform 160ms ease,background 160ms ease; } .hero-board a:hover { transform:translateY(-1px); background:#4f2f64; }
    .grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:18px; padding-top:28px; } .game-card { display:flex; flex-direction:column; min-height:170px; padding:18px 18px 16px; border:1px solid var(--line); border-radius:12px; background:rgba(251,247,238,.78); text-decoration:none; transition:transform 160ms ease,border-color 160ms ease,box-shadow 160ms ease; }
    .game-card:hover { transform:translateY(-3px); border-color:rgba(91,58,110,.55); box-shadow:0 16px 32px -24px rgba(35,29,22,.4); } .game-kicker { color:var(--plum); font-size:9px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; }
    .game-card strong { margin:14px 0 8px; font:400 24px/1.05 var(--serif); letter-spacing:-.025em; } .game-meta { color:var(--muted); font-size:11px; } .game-go { margin-top:auto; padding-top:18px; color:var(--plum); font-size:9px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }
    .foot { margin-top:30px; color:var(--muted); font-size:11px; } .foot a { color:var(--plum); }
    @media(max-width:820px){ .grid{grid-template-columns:repeat(2,minmax(0,1fr));} .top nav{display:none;} .wrap{padding-top:30px;} }
    @media(max-width:520px){ .grid{grid-template-columns:1fr;} h1{font-size:42px;} .game-card{min-height:145px;} }
  </style>
  <link rel="stylesheet" href="/site-glow.css">
</head>
<body>
  <header class="top"><a class="brand" href="/home"><span class="mark" aria-hidden="true">J</span><span>jollimo<span class="dot">.</span></span></a><span class="tag">Reading Boost</span><nav aria-label="Jollimo"><a href="/home">Reading room</a><a href="/shelf">Library</a></nav></header>
  <main class="wrap"><header class="hero"><p class="kicker">Jollimo Reading Boost</p><h1>Read closely. Mark a line.</h1><p class="lede">A growing set of close-reading prompt books. No grades. No marks. Just the evidence you notice.</p><p class="hero-board"><a href="/games/leaderboard">Open the Boost Board <span aria-hidden="true">→</span></a></p></header><section class="grid" aria-label="Reading Boost games">${cards}</section><p class="foot"><a href="/home">← Back to your reading room</a></p></main>
<script src="/site-global-nav.js" defer></script>
<script src="/site-glow.js" defer></script>
</body>
</html>
`;
writeFileSync(resolve(ROOT, "games/index.html"), hub);
console.log(`Built ${built.length} pilot games; registry now has ${Object.keys(merged).length} games.`);
