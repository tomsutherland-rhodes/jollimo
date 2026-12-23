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
    .replace('<p class="overture-author">William Shakespeare</p>', `<p class="overture-author">${esc(book.author)}</p>`)
    .replace("Nine scenes. Twenty-three lines to find. No marks — just the evidence you notice.", `${scenes.length} ${sceneNoun}. ${entry.stages.length} lines to find. No marks — just the evidence you notice.`)
    .replace("<span>23 lines to find</span>", `<span>${entry.stages.length} lines to find</span>`)
    .replace("<span>9 scenes</span>", `<span>${scenes.length} ${sceneNoun}</span>`);
  writeFileSync(resolve(dir, "index.html"), html);
  const startScene = scenes.find((scene) => scene.stages.length > 0);
  const startUnit = startScene ? book.units[scenes.indexOf(startScene)].index : 1;
  built.push({ id: gameId, book: entry.slug, title: book.title, unit: `${entry.slug}::reading-boost`, scenes: scenes.length, stages: entry.stages.length, startUnit, version: 1 });
  console.log(`${entry.slug}: ${scenes.length} sections · ${lineRows.length} verse lines · ${entry.stages.length} stages`);
}

const merged = { ...GAME_REGISTRY };
for (const entry of built) merged[entry.id] = entry;
for (const game of Object.values(merged)) if (!Number.isInteger(game.startUnit)) game.startUnit = 1;
writeFileSync(
  resolve(ROOT, "lib/game-registry.mjs"),
  `// Published Reading Boost game definitions.\n// Keep this registry in step with games/<book>/poem-content.js: game-session\n// validation uses the expected stage count and the unit-scoped weekly key.\nexport const GAME_REGISTRY = Object.freeze(${JSON.stringify(merged, null, 2)});\n\nexport function gameFor(gameId) {\n  return GAME_REGISTRY[String(gameId || "")] || null;\n}\n`,
);
writeFileSync(resolve(ROOT, "games/registry.json"), JSON.stringify(Object.values(merged), null, 2) + "\n");
const hubGames = Object.values(merged);
const hubTotalStages = hubGames.reduce((sum, game) => sum + game.stages, 0);
const hubTones = [
  ["#a8793d", "rgba(215,169,99,.32)"],
  ["#8862a3", "rgba(160,121,192,.28)"],
  ["#557f7c", "rgba(104,158,153,.25)"],
  ["#aa6667", "rgba(187,112,112,.25)"],
  ["#6674a6", "rgba(119,134,186,.25)"],
];
const hubGenreOf = (game) => {
  const genre = String(bySlug.get(game.book)?.genre || "prose").toLowerCase();
  return genre === "poetry" ? "poetry" : genre === "play" || genre === "drama" ? "plays" : "prose";
};
const hubGenreLabel = (genre) => genre === "poetry" ? "Poetry" : genre === "plays" ? "Play" : "Prose";
const hubGenreCounts = hubGames.reduce((counts, game) => { const genre = hubGenreOf(game); counts[genre] = (counts[genre] || 0) + 1; return counts; }, {});
const hubFilters = [["all", "All", hubGames.length], ["poetry", "Poetry", hubGenreCounts.poetry || 0], ["plays", "Plays", hubGenreCounts.plays || 0], ["prose", "Prose", hubGenreCounts.prose || 0]].filter(([, , count]) => count > 0);
const starterGame = hubGames.find((game) => game.book === "truth-aint-i-woman") || hubGames.find((game) => game.stages === 4) || hubGames[0];
const cards = hubGames.map((game, index) => {
  const author = bySlug.get(game.book)?.author || "Jollimo";
  const genre = hubGenreOf(game);
  const type = hubGenreLabel(genre);
  const [accent, wash] = hubTones[index % hubTones.length];
  return `<a class="game-card rb-card" href="/book/${esc(game.book)}/${game.startUnit || 1}/?boost=1" data-genre="${genre}" data-search="${esc(`${game.title} ${author} ${type} ${game.book}`.toLowerCase())}" style="--rb-accent:${accent};--rb-wash:${wash}">
        <span class="rb-card-top"><span class="rb-card-no" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span><span class="rb-chip">${esc(game.book === "midsummer" ? "The whole play" : type)}</span></span>
        <strong class="rb-card-title">${esc(game.title)}</strong>
        <span class="rb-card-author">${esc(author)}</span>
        <span class="rb-card-foot"><span><b>${game.stages}</b> lines to find<span class="rb-dot"> · </span>${game.scenes} ${game.scenes === 1 ? "section" : "sections"}</span><span class="rb-card-go">Open <span aria-hidden="true">→</span></span></span>
      </a>`;
}).join("");
const hub = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b090e">
  <meta name="description" content="Jollimo Reading Boost: ${hubGames.length} close-reading prompt books. Find a line, follow the evidence, keep the note.">
  <title>Reading Boost — Jollimo</title>
  <style>
    :root { --paper:#f3ede1; --ink:#232019; --muted:#6b6256; --plum:#5b3a6e; --line:rgba(35,32,25,.16); --serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif; --sans:"Space Grotesk",ui-sans-serif,system-ui,sans-serif; }
    * { box-sizing:border-box; } body { margin:0; background:var(--paper); color:var(--ink); font-family:var(--sans); }
    a { color:inherit; } .top { display:flex; align-items:center; gap:16px; min-height:56px; padding:0 max(24px,calc((100vw - 1180px)/2)); background:#0b090e; color:#f1e7d5; }
    .brand { display:inline-flex; align-items:center; gap:9px; color:#f1e7d5; text-decoration:none; font-weight:600; font-size:17px; letter-spacing:-.02em; } .mark { width:24px; height:24px; display:grid; place-items:center; border-radius:7px; background:linear-gradient(145deg,#7b5591,#4d2d61); font:italic 14px/1 var(--serif); } .dot { color:#d6a95f; }
    .tag { margin-left:6px; border:1px solid rgba(242,230,210,.24); border-radius:999px; padding:5px 9px; color:#d6a95f; font-size:11px; font-weight:700; letter-spacing:.14em; text-transform:uppercase; }
    .top nav { margin-left:auto; display:flex; gap:20px; } .top nav a { color:#bfae93; text-decoration:none; font-size:11px; font-weight:650; letter-spacing:.13em; text-transform:uppercase; }
    #rb-hub { width:calc(100% - 48px); margin:0 auto; padding:30px 0 66px; --rb-ink:#2a2118; --rb-soft:#796b5b; --rb-gold:#f1c16c; --rb-night:#0b0711; --rb-line:rgba(54,37,24,.15); }
    #rb-hub [hidden] { display:none !important; }
    #rb-hub .rb-hero { position:relative; isolation:isolate; overflow:hidden; border:1px solid rgba(241,193,108,.24); border-radius:32px; padding:clamp(30px,4.8vw,62px) clamp(24px,4.8vw,62px) 0; background:radial-gradient(75% 92% at 95% 10%,rgba(124,78,169,.48),transparent 68%),radial-gradient(60% 82% at 5% 100%,rgba(195,132,61,.24),transparent 70%),#0b0711; color:#f7edda; box-shadow:0 38px 76px -48px rgba(31,17,37,.9),0 0 0 1px rgba(255,255,255,.03) inset; }
    #rb-hub .rb-hero::before { position:absolute; inset:0; z-index:-1; content:""; opacity:.16; background-image:repeating-linear-gradient(0deg,transparent 0,transparent 37px,rgba(241,193,108,.26) 38px); mask-image:linear-gradient(90deg,transparent 24%,#000 80%); -webkit-mask-image:linear-gradient(90deg,transparent 24%,#000 80%); pointer-events:none; }
    #rb-hub .rb-hero::after { position:absolute; top:clamp(-30px,-3vw,-8px); right:clamp(4px,3vw,44px); z-index:-1; content:attr(data-count); color:rgba(242,193,102,.075); font:400 clamp(180px,26vw,380px)/1 var(--serif); letter-spacing:-.09em; pointer-events:none; }
    #rb-hub .rb-hero-grid { display:grid; grid-template-columns:minmax(0,1.35fr) minmax(270px,.65fr); gap:clamp(24px,4vw,64px); align-items:end; }
    #rb-hub .rb-kicker { margin:0 0 14px; color:var(--rb-gold); font-size:11px; font-weight:750; letter-spacing:.19em; text-transform:uppercase; }
    #rb-hub .rb-hero h1 { margin:0; max-width:850px; color:#f7edda; font:400 clamp(54px,8vw,110px)/.88 var(--serif); letter-spacing:-.06em; }
    #rb-hub .rb-hero h1 em { color:var(--rb-gold); font-weight:400; }
    #rb-hub .rb-lede { max-width:58ch; margin:26px 0 0; color:#cfbeaa; font:20px/1.52 var(--serif); }
    #rb-hub .rb-lede b { color:#f1dfc3; font-weight:500; }
    #rb-hub .rb-actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:28px; }
    #rb-hub .rb-btn { display:inline-flex; align-items:center; justify-content:center; gap:9px; min-height:48px; border:1px solid transparent; border-radius:999px; padding:13px 20px; background:var(--rb-gold); color:#22150d; font:750 11px/1 var(--sans); letter-spacing:.09em; text-decoration:none; text-transform:uppercase; cursor:pointer; transition:transform .2s ease,background .2s ease,border-color .2s ease; }
    #rb-hub .rb-btn:hover { transform:translateY(-2px); background:#ffdb9a; }
    #rb-hub .rb-btn.ghost { border-color:rgba(241,193,108,.25); background:rgba(255,255,255,.045); color:#f2e5cf; }
    #rb-hub .rb-btn.ghost:hover { border-color:rgba(241,193,108,.65); background:rgba(255,255,255,.09); }
    #rb-hub .rb-ladder-card { border:1px solid rgba(241,193,108,.19); border-radius:22px; padding:22px 22px 19px; background:rgba(23,14,32,.58); box-shadow:0 28px 45px -36px rgba(0,0,0,.85); backdrop-filter:blur(5px); }
    #rb-hub .rb-ladder-card h2 { margin:0 0 11px; color:#f2e2c8; font:400 27px/1.06 var(--serif); letter-spacing:-.025em; }
    #rb-hub .rb-ladder-list { display:grid; gap:0; margin:0; padding:0; list-style:none; }
    #rb-hub .rb-ladder-list li { display:grid; grid-template-columns:29px 1fr; gap:11px; align-items:baseline; padding:10px 0; border-top:1px solid rgba(241,193,108,.13); }
    #rb-hub .rb-rung-no { color:var(--rb-gold); font:italic 17px/1 var(--serif); }
    #rb-hub .rb-ladder-list strong { display:block; color:#f4e8d4; font:700 12px/1.2 var(--sans); letter-spacing:.11em; text-transform:uppercase; }
    #rb-hub .rb-ladder-list small { display:block; margin-top:3px; color:#b9a78f; font:13px/1.35 var(--serif); }
    #rb-hub .rb-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:0; margin-top:clamp(34px,4vw,52px); border-top:1px solid rgba(241,193,108,.2); }
    #rb-hub .rb-stat { display:flex; flex-direction:column-reverse; padding:20px 0 24px; border-left:1px solid rgba(241,193,108,.15); padding-left:22px; }
    #rb-hub .rb-stat:first-child { border-left:0; padding-left:0; }
    #rb-hub .rb-stat dd { display:block; margin:0; color:var(--rb-gold); font:500 clamp(32px,4vw,46px)/1 var(--serif); }
    #rb-hub .rb-stat dt { display:block; margin-top:5px; color:#b7a58d; font:11px/1.35 var(--sans); letter-spacing:.05em; }
    #rb-hub .rb-discover { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:18px 30px; padding:54px 4px 20px; }
    #rb-hub .rb-discover .rb-kicker { margin-bottom:9px; color:#8d6330; }
    #rb-hub .rb-discover h2 { margin:0; color:var(--rb-ink); font:400 clamp(38px,4.7vw,62px)/.98 var(--serif); letter-spacing:-.045em; }
    #rb-hub .rb-tools { display:flex; flex-direction:column; align-items:flex-end; gap:12px; }
    #rb-hub .rb-search { position:relative; display:block; width:min(320px,100%); }
    #rb-hub .rb-search label { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
    #rb-hub .rb-search input { width:100%; min-height:44px; border:1px solid rgba(54,37,24,.2); border-radius:999px; padding:11px 17px; background:#fffaf1; color:var(--rb-ink); font:14px/1.2 var(--sans); outline:none; }
    #rb-hub .rb-search input:focus { border-color:#9a6e36; box-shadow:0 0 0 3px rgba(215,169,99,.2); }
    #rb-hub .rb-filter { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; padding:4px; border:1px solid rgba(54,37,24,.12); border-radius:999px; background:rgba(255,250,241,.6); }
        #rb-hub .rb-filter button { min-height:44px; border:0; border-radius:999px; padding:8px 13px; background:transparent; color:#706152; font:700 11px/1 var(--sans); letter-spacing:.08em; text-transform:uppercase; cursor:pointer; }
    #rb-hub .rb-filter button:hover { color:#2b2019; }
    #rb-hub .rb-filter button.is-on { background:#281a32; color:#f4e5cd; box-shadow:0 11px 20px -15px rgba(36,20,46,.8); }
    #rb-hub .rb-count { margin:0 4px 14px; color:#897866; font-size:11px; }
    #rb-hub .rb-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr)); gap:17px; }
    #rb-hub .rb-card { position:relative; display:flex; flex-direction:column; min-height:225px; overflow:hidden; border:1px solid rgba(61,44,25,.14); border-radius:20px; padding:22px 22px 18px; background:linear-gradient(155deg,rgba(255,252,245,.97),rgba(244,233,215,.76)); color:var(--rb-ink); text-decoration:none; box-shadow:0 23px 40px -35px rgba(52,34,12,.56); }
    #rb-hub .rb-card::before { position:absolute; top:-70px; right:-50px; width:190px; height:190px; border-radius:50%; content:""; background:radial-gradient(closest-side,var(--rb-wash),transparent 72%); pointer-events:none; transition:transform .4s ease; }
    #rb-hub .rb-card:hover::before { transform:scale(1.25); }
    #rb-hub .rb-card:hover { border-color:var(--rb-accent); transform:translateY(-4px); box-shadow:0 31px 47px -28px rgba(54,36,15,.4); }
    #rb-hub .rb-card:focus-visible { outline:3px solid var(--rb-accent); outline-offset:3px; }
    #rb-hub .rb-card-top { display:flex; align-items:center; justify-content:space-between; gap:12px; position:relative; }
    #rb-hub .rb-card-no { color:var(--rb-accent); font:italic 25px/1 var(--serif); letter-spacing:-.03em; }
    #rb-hub .rb-chip { border:1px solid rgba(61,44,25,.16); border-radius:999px; padding:5px 9px; color:#7c6753; font:700 11px/1.2 var(--sans); letter-spacing:.11em; text-transform:uppercase; white-space:nowrap; }
    #rb-hub .rb-card-title { position:relative; display:block; margin:17px 0 8px; color:#2a1d14; font:400 clamp(23px,2.3vw,32px)/1.04 var(--serif); letter-spacing:-.035em; }
    #rb-hub .rb-card-author { position:relative; color:#786756; font:13px/1.35 var(--sans); }
    #rb-hub .rb-card-foot { position:relative; display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:10px; margin-top:auto; padding-top:23px; color:#806d58; font-size:11px; }
    #rb-hub .rb-card-foot b { color:var(--rb-accent); font:500 18px/1 var(--serif); }
    #rb-hub .rb-card-go { color:#453153; font:750 11px/1 var(--sans); letter-spacing:.1em; text-transform:uppercase; white-space:nowrap; }
    #rb-hub .rb-card-go span { display:inline-block; margin-left:4px; transition:transform .2s ease; }
    #rb-hub .rb-card:hover .rb-card-go span { transform:translateX(4px); }
    #rb-hub .rb-empty { margin:17px 0 0; border:1px dashed rgba(86,62,34,.26); border-radius:20px; padding:34px 24px; color:#756552; font:21px/1.4 var(--serif); }
    #rb-hub .rb-empty button { margin-left:9px; border:0; border-bottom:1px solid #725030; background:none; color:#725030; font:inherit; cursor:pointer; }
    #rb-hub .rb-outro { display:grid; grid-template-columns:1fr auto; gap:25px; align-items:end; margin-top:44px; border-top:1px solid var(--rb-line); padding-top:32px; }
    #rb-hub .rb-outro h2 { margin:0; color:var(--rb-ink); font:400 clamp(32px,4vw,52px)/.98 var(--serif); letter-spacing:-.04em; }
    #rb-hub .rb-outro h2 em { color:#8d6330; font-weight:400; }
    #rb-hub .rb-outro p { max-width:48ch; margin:10px 0 0; color:var(--rb-soft); font:17px/1.5 var(--serif); }
    #rb-hub .rb-outro a.rb-btn { background:#24172d; color:#f1dfca; }
    #rb-hub .rb-outro a.rb-btn:hover { background:#4b2e61; }
    #rb-hub .rb-back { margin:30px 4px 0; color:#8d7e6f; font-size:11px; }
    #rb-hub .rb-back a { color:#60418a; }
    #rb-hub .rb-legal { margin:20px 4px 0; padding-top:16px; border-top:1px solid var(--rb-line); color:#8d7e6f; font:400 11px/1.55 var(--serif); }
    #rb-hub .rb-legal a { color:#60418a; }
    @media(max-width:980px){ #rb-hub .rb-hero-grid{grid-template-columns:1fr;} #rb-hub .rb-ladder-card{max-width:500px;} #rb-hub .rb-grid{grid-template-columns:repeat(2,minmax(0,1fr));} #rb-hub .rb-tools{align-items:flex-start;} #rb-hub .rb-filter{justify-content:flex-start;} }
    @media(max-width:680px){ #rb-hub{width:calc(100% - 28px); padding-top:18px;} #rb-hub .rb-hero{border-radius:24px; padding-left:22px; padding-right:22px;} #rb-hub .rb-hero h1{font-size:54px;} #rb-hub .rb-lede{font-size:18px; margin-top:21px;} #rb-hub .rb-stats{grid-template-columns:1fr;} #rb-hub .rb-stat,#rb-hub .rb-stat:first-child{border-left:0; border-top:1px solid rgba(241,193,108,.15); padding:16px 0;} #rb-hub .rb-stat:first-child{border-top:0;} #rb-hub .rb-discover{padding-top:36px;} #rb-hub .rb-tools{width:100%; align-items:stretch;} #rb-hub .rb-search{width:100%;} #rb-hub .rb-filter{justify-content:flex-start; border-radius:16px;} #rb-hub .rb-grid{grid-template-columns:1fr;} #rb-hub .rb-card{min-height:195px;} #rb-hub .rb-outro{grid-template-columns:1fr; align-items:start;} }
  </style>
  <link rel="stylesheet" href="/site-glow.css">
</head>
<body>
  <header class="top"><a class="brand" href="/home"><span class="mark" aria-hidden="true">J</span><span>jollimo<span class="dot">.</span></span></a><span class="tag">Reading Boost</span><nav aria-label="Jollimo"><a href="/home">Reading room</a><a href="/shelf">Library</a></nav></header>
  <main id="rb-hub">
    <section class="rb-hero" data-count="${hubTotalStages}" aria-labelledby="rb-title">
      <div class="rb-hero-grid">
        <div class="rb-hero-copy">
          <p class="rb-kicker">Jollimo Reading Boost · ${hubGames.length} prompt books</p>
          <h1 id="rb-title">Read closely.<br><em>Mark a line.</em></h1>
          <p class="rb-lede">A growing set of close-reading prompt books. <b>No grades. No marks.</b> Just the evidence you notice.</p>
          <div class="rb-actions">
            <a class="rb-btn" href="/book/${esc(starterGame?.book || "")}/${starterGame?.startUnit || 1}/?boost=1">Start with a short one <span aria-hidden="true">→</span></a>
            <button class="rb-btn ghost" type="button" data-random-game>Surprise me <span aria-hidden="true">✦</span></button>
            <a class="rb-btn ghost" href="/games/leaderboard">The Boost Board <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <aside class="rb-ladder-card" aria-label="The four-depth ladder">
          <h2>Four passes. One line.</h2>
          <ol class="rb-ladder-list">
            <li><span class="rb-rung-no">01</span><span><strong>Notice</strong><small>See what the wording is doing.</small></span></li>
            <li><span class="rb-rung-no">02</span><span><strong>Interpret</strong><small>Ask what that move means.</small></span></li>
            <li><span class="rb-rung-no">03</span><span><strong>Analyze</strong><small>Name how the whole thing works.</small></span></li>
            <li><span class="rb-rung-no">04</span><span><strong>Synthesize</strong><small>Take one line to the whole text.</small></span></li>
          </ol>
        </aside>
      </div>
      <dl class="rb-stats" aria-label="Reading Boost at a glance">
        <div class="rb-stat"><dt>prompt books</dt><dd>${hubGames.length}</dd></div>
        <div class="rb-stat"><dt>lines to find</dt><dd>${hubTotalStages}</dd></div>
        <div class="rb-stat"><dt>depths · no grades</dt><dd>4</dd></div>
      </dl>
    </section>
    <section class="rb-discover" aria-labelledby="rb-discover-title">
      <div><p class="rb-kicker">Choose your next page</p><h2 id="rb-discover-title">Find a line.</h2></div>
      <div class="rb-tools">
        <div class="rb-search"><label for="rb-search">Search prompt books by title or author</label><input id="rb-search" type="search" placeholder="Search title or author…" autocomplete="off" data-rb-search></div>
        <div class="rb-filter" role="group" aria-label="Filter prompt books by form">${hubFilters.map(([value, label, count], index) => `<button type="button" data-rb-filter="${value}" aria-pressed="${index === 0}" class="${index === 0 ? "is-on" : ""}">${esc(label)} <span>${count}</span></button>`).join("")}</div>
      </div>
    </section>
    <p class="rb-count" id="rb-result-count" aria-live="polite">${hubGames.length} prompt books</p>
    <section class="rb-grid" id="rb-grid" aria-label="Reading Boost prompt books">${cards}</section>
    <p class="rb-empty" id="rb-empty" hidden>No prompt books match that. <button type="button" id="rb-reset">Show all ${hubGames.length}</button></p>
    <section class="rb-outro" aria-labelledby="rb-outro-title">
      <div><p class="rb-kicker">The rule of the room</p><h2 id="rb-outro-title">No grades. No marks.<br><em>Just the line you kept.</em></h2><p>Every correct line becomes a note, and your deepest reading earns a place on the Boost Board. Mistakes cost nothing.</p></div>
      <a class="rb-btn" href="/games/leaderboard">See the Boost Board <span aria-hidden="true">→</span></a>
    </section>
    <p class="rb-back"><a href="/home">← Back to your reading room</a></p>
    <p class="rb-legal">Jollimo is a not-for-profit personal project that aims to improve the quality of my personal book club. Jollimo does not, in any way, profit from its activities. <a href="https://github.com/tomsutherland-rhodes/jollimo" rel="noopener">Source code</a> is free under AGPL-3.0-or-later.</p>
  </main>
<script>
  (function () {
    var hub = document.getElementById("rb-hub");
    if (!hub) return;
    var cards = Array.prototype.slice.call(hub.querySelectorAll(".game-card"));
    var input = hub.querySelector("[data-rb-search]");
    var buttons = Array.prototype.slice.call(hub.querySelectorAll("[data-rb-filter]"));
    var count = document.getElementById("rb-result-count");
    var empty = document.getElementById("rb-empty");
    var reset = document.getElementById("rb-reset");
    var random = hub.querySelector("[data-random-game]");
    var genre = "all";
    function applyFilter() {
      var query = (input && input.value || "").trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (card) {
        var match = (genre === "all" || card.getAttribute("data-genre") === genre) && (!query || card.getAttribute("data-search").indexOf(query) !== -1);
        card.hidden = !match;
        if (match) { shown += 1; card.classList.add("glow-in"); }
      });
      count.textContent = shown === cards.length ? cards.length + " prompt books" : shown + " of " + cards.length + " prompt books";
      empty.hidden = shown !== 0;
    }
    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        genre = button.getAttribute("data-rb-filter");
        buttons.forEach(function (other) { other.classList.toggle("is-on", other === button); other.setAttribute("aria-pressed", other === button ? "true" : "false"); });
        applyFilter();
      });
    });
    if (input) input.addEventListener("input", applyFilter);
    if (reset) reset.addEventListener("click", function () {
      genre = "all";
      if (input) input.value = "";
      buttons.forEach(function (button) { var on = button.getAttribute("data-rb-filter") === "all"; button.classList.toggle("is-on", on); button.setAttribute("aria-pressed", on ? "true" : "false"); });
      applyFilter();
      if (input) input.focus();
    });
    if (random) random.addEventListener("click", function () {
      var visible = cards.filter(function (card) { return !card.hidden; });
      if (!visible.length) return;
      window.location.href = visible[Math.floor(Math.random() * visible.length)].getAttribute("href");
    });
  })();
</script>
<script src="/site-global-nav.js" defer></script>
<script src="/site-glow.js" defer></script>
</body>
</html>
`;
writeFileSync(resolve(ROOT, "games/index.html"), hub);
console.log(`Built ${built.length} pilot games; registry now has ${Object.keys(merged).length} games.`);
