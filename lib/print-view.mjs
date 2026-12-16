// A signed-in reader's print edition. The browser's print dialog writes the PDF.
const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

const entity = (value) => {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (whole, key) => named[key] ?? whole);
};
const textOf = (html) => entity(String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")).replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();

export function readerContent(html) {  const start = html.indexOf('<div class="reading-body"');
  if (start < 0) return null;
  const open = html.indexOf(">", start);
  const close = html.indexOf("</div>", open);
  if (open < 0 || close < 0) return null;
  const tag = html.slice(start, open + 1);
  const body = html.slice(open + 1, close);
  const genre = /data-genre="([^"]*)"/.exec(tag)?.[1] || "";
  const title = textOf(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] || "");
  const meta = textOf(/<p class="reader-meta"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] || "");
  const poetry = /poetry|verse/i.test(genre) || body.includes('class="stanza"');
  if (poetry) {
    const stanzas = [...body.matchAll(/<p class="stanza"[^>]*>([\s\S]*?)<\/p>/g)].map((match) => {
      const inner = match[1];
      const starts = [...inner.matchAll(/<span class="line"[^>]*>/g)];
      const lines = starts.map((lineStart, index) => {
        const from = lineStart.index + lineStart[0].length;
        const to = index + 1 < starts.length ? starts[index + 1].index : inner.length;
        return textOf(inner.slice(from, to));
      }).filter(Boolean);
      return lines;
    }).filter((lines) => lines.length);
    if (stanzas.length) return { title, meta, poetry: true, stanzas };
  }
  const paragraphs = [...body.matchAll(/<p class="paragraph"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => textOf(m[1])).filter(Boolean);
  if (paragraphs.length) return { title, meta, poetry: false, paragraphs };
  return { title, meta, poetry: false, paragraphs: [textOf(body)].filter(Boolean) };
}

export function printView({ book, unit, content, href }) {
  const title = content.title || unit.title;
  const kind = content.poetry ? "Poem" : "Part";
  const body = content.poetry
    ? `<div class="print-poem">${content.stanzas.map((lines) => `<div class="print-stanza">${lines.map((line) => `<span class="print-line">${esc(line)}</span>`).join("")}</div>`).join("")}</div>`
    : `<div class="print-prose">${content.paragraphs.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}</div>`;
  const today = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Shanghai" }).format(new Date());
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} — print edition — Jollimo</title>
<style>
  :root{--paper:#f3ede1;--paper-2:#fbf7ee;--ink:#232019;--muted:#6b6256;--faint:#8f8373;--rule:rgba(35,32,25,.18);--brass:#82541f;--plum:#5b3a6e;--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;--display:"Bodoni MT","Didot","Baskerville",Georgia,serif;--sans:"Segoe UI",Inter,system-ui,sans-serif}
  *{box-sizing:border-box}html,body{margin:0;background:#e7ded0;color:var(--ink)}
  body{font-family:var(--serif);-webkit-font-smoothing:antialiased}
  .print-toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:18px;max-width:210mm;margin:0 auto;padding:14px 2px;background:#e7ded0;font-family:var(--sans)}
  .print-toolbar a{color:var(--muted);font-size:11px;letter-spacing:.06em;text-transform:uppercase;text-decoration:none}
  .print-toolbar a:hover{color:var(--ink)}
  .print-actions{display:flex;gap:10px;align-items:center}
  .print-button{background:var(--ink);color:var(--paper);border:0;padding:12px 16px;font:650 10px/1.2 var(--sans);letter-spacing:.12em;text-transform:uppercase;cursor:pointer}
  .print-button:hover{background:var(--plum)}
  .print-hint{margin:0;color:var(--faint);font:10px/1.4 var(--sans)}
  .print-sheet{width:210mm;min-height:297mm;margin:0 auto 34px;padding:18mm 20mm 16mm;background:#fffdf8;box-shadow:0 18px 45px rgba(50,38,25,.14);position:relative}
  .print-cover{min-height:245mm;display:flex;flex-direction:column;page-break-after:always;break-after:page}
  .print-mark{display:flex;align-items:center;gap:9px;color:var(--ink);font:600 16px/1 var(--sans);letter-spacing:-.02em}
  .print-mark i{display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--plum);color:#f9f2e7;font:italic 14px/1 var(--serif)}
  .print-edition{margin:8mm 0 0;color:var(--brass);font:650 8px/1.4 var(--sans);letter-spacing:.2em;text-transform:uppercase}
  .print-cover h1{max-width:150mm;margin:34mm 0 7mm;font:400 34pt/.98 var(--display);letter-spacing:-.035em}
  .print-author{margin:0 0 2mm;font:18pt/1.2 var(--serif);color:var(--ink)}
  .print-book{margin:0;color:var(--muted);font:11pt/1.4 var(--serif)}
  .print-source{margin-top:auto;padding-top:8mm;border-top:1px solid var(--rule);color:var(--muted);font:9pt/1.55 var(--serif)}
  .print-source strong{display:block;margin-bottom:3mm;color:var(--ink);font:650 8pt/1.4 var(--sans);letter-spacing:.14em;text-transform:uppercase}
  .print-source p{margin:0 0 3mm;max-width:150mm}
  .print-mission{border-left:2px solid var(--brass);padding:1mm 0 1mm 5mm;margin:6mm 0 0}
  .print-mission p{margin:0 0 2.5mm}
  .print-mission .label{font:650 8pt/1.4 var(--sans);letter-spacing:.13em;text-transform:uppercase;color:var(--brass)}
  .print-body{max-width:100%}
  .print-running{color:var(--faint);font:8pt/1.4 var(--sans);letter-spacing:.05em;padding-bottom:2mm;border-bottom:1px solid var(--rule);display:flex;justify-content:space-between;gap:20px}
  .print-body h2{margin:12mm 0 4mm;font:400 23pt/1.05 var(--display);letter-spacing:-.025em}
  .print-body h2:first-child{margin-top:0}
  .print-kicker{margin:0 0 2mm;color:var(--brass);font:650 8pt/1.4 var(--sans);letter-spacing:.16em;text-transform:uppercase}
  .print-prose{font-size:11.5pt;line-height:1.65}
  .print-prose p{margin:0 0 .82em;text-indent:1.4em;orphans:3;widows:3}
  .print-prose p:first-child{text-indent:0}
  .print-poem{font-size:11.5pt;line-height:1.55}
  .print-stanza{margin:0 0 1.25em;break-inside:avoid;page-break-inside:avoid}
  .print-line{display:block;white-space:pre-wrap;text-indent:0}
  .print-end{margin:15mm 0 0;padding-top:5mm;border-top:1px solid var(--rule);color:var(--faint);font:9pt/1.5 var(--serif);display:flex;justify-content:space-between;gap:18px}
  .print-end a{color:var(--muted)}
  @media(max-width:760px){.print-sheet{width:auto;min-height:0;margin:0 12px 24px;padding:24px 20px}.print-toolbar{margin:0 12px}.print-hint{display:none}.print-cover{min-height:0}.print-cover h1{margin-top:24mm;font-size:30pt}}
  @media print{
    @page{size:A4;margin:18mm 20mm 17mm}
    html,body{background:#fff;color:#000}
    .print-toolbar{display:none!important}
    .print-sheet{width:auto;min-height:0;margin:0;padding:0;background:#fff;box-shadow:none}
    .print-cover{min-height:245mm;page-break-after:always;break-after:page}
    .print-cover h1{color:#000}
    .print-source{border-color:#bbb;color:#333}
    .print-source strong{color:#000}
    .print-mission{border-color:#8a6226}
    .print-mission .label{color:#6b4b1e}
    .print-running{border-color:#bbb;color:#555}
    .print-body{font-size:11pt;line-height:1.58}
    .print-prose p{orphans:3;widows:3}
    .print-poem{font-size:11pt;line-height:1.5}
    .print-stanza{break-inside:avoid;page-break-inside:avoid}
    .print-end{border-color:#bbb;color:#555}
    .print-body h2,.print-kicker{break-after:avoid}
    .print-line{white-space:pre-wrap}
    a{color:#000;text-decoration:none}
  }
</style></head><body>
<div class="print-toolbar"><a href="${esc(href)}">← Back to reading</a><div class="print-actions"><a href="/print-edition?book=${encodeURIComponent(book.slug)}&amp;unit=all">Whole text</a><p class="print-hint">A4 · formatted for reading · no account details in the PDF</p><button class="print-button" type="button" onclick="window.print()">Print / Save as PDF</button></div></div>
<main class="print-sheet">
  <section class="print-cover">
    <div class="print-mark"><i>J</i><span>jollimo.</span></div>
    <p class="print-edition">Print edition · ${esc(kind)}</p>
    <h1>${esc(title)}</h1>
    <p class="print-author">${esc(book.author)}</p>
    <p class="print-book">${esc(book.title)}${content.meta ? ` · ${esc(content.meta.replace(/ · jollimo reading room/i, ""))}` : ""}</p>
    <div class="print-source">
      <strong>About this edition</strong>
      <p>Printed from Jollimo on ${esc(today)}. Source text: public domain. The Jollimo edition, notes and design are not. This copy is for personal reading and study, not for sale.</p>
      <div class="print-mission">
        <p class="label">Mission</p>
        <p>Jollimo is a not-for-profit reading project. Its mission is to make serious reading communal, unhurried and free.</p>
        <p class="label">Vision</p>
        <p>A reading room where the book, not the feed, sets the pace.</p>
        <p>Please keep this notice with any copy of this PDF.</p>
      </div>
    </div>
  </section>
  <section class="print-body">
    <div class="print-running"><span>${esc(book.title)} · ${esc(book.author)}</span><span>jollimo.com</span></div>
    <p class="print-kicker">${esc(kind)} ${esc(unit.index)}</p>
    <h2>${esc(title)}</h2>
    ${body}
    <footer class="print-end"><span>Jollimo · the reading room</span><span>${esc(content.meta || "")}</span></footer>
  </section>
</main>
</body></html>`;
}

/**
 * One PDF for the whole book. Each unit keeps its own body section and starts
 * on a new page; the cover is the book, not the first chapter.
 */
export function printBookView({ book, entries, href }) {
  if (!entries.length) return printView({ book, unit: { index: 1, title: book.title }, content: { title: book.title, paragraphs: [], poetry: false }, href });
  const first = printView({ book, unit: entries[0].unit, content: entries[0].content, href });
  const coverStart = first.indexOf('<section class="print-cover">');
  const bodyStart = first.indexOf('<section class="print-body">');
  const head = first.slice(0, coverStart)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(book.title)} — print edition — Jollimo</title>`)
    .replace("</head>", '<style>.print-book-unit{page-break-before:always;break-before:page}</style></head>');
  let cover = first.slice(coverStart, bodyStart);
  cover = cover.replace(/<p class="print-edition">[\s\S]*?<\/p>/, '<p class="print-edition">Print edition · Text</p>');
  cover = cover.replace(/<h1>[\s\S]*?<\/h1>/, `<h1>${esc(book.title)}</h1>`);
  cover = cover.replace(/<p class="print-book">[\s\S]*?<\/p>/, `<p class="print-book">${esc(book.author)} · ${entries.length} ${entries.length === 1 ? "part" : "parts"}</p>`);
  const sections = entries.map((entry, index) => {
    const page = printView({ book, unit: entry.unit, content: entry.content, href: entry.href });
    const start = page.indexOf('<section class="print-body">');
    const end = page.lastIndexOf("</section>");
    let section = page.slice(start, end + "</section>".length);
    if (index > 0) section = section.replace('class="print-body"', 'class="print-body print-book-unit"');
    return section;
  });
  return `${head}${cover}${sections.join("")}</main></body></html>`;
}
