const esc = (value) => String(value ?? "").replace(/[<>&"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

export function reportsView({ section }) {
  const q = section ? `?section=${esc(section.id)}` : "";
  return `<main class="console-report-page">
    <header class="console-report-head">
      <p class="k">reports · ${esc(section?.name || "class")}</p>
      <h1>Take the record with you.</h1>
      <p class="lede">Reports are exports and weekly evidence, not another daily dashboard.</p>
      <p class="small"><a href="/console${q}">← back to today</a></p>
    </header>
    <section class="console-report-grid">
      <a class="console-report-card" href="/export.csv${q}"><p class="k">weekly reading</p><h2>Weekly reading CSV</h2><p>Reading minutes, active days, notes and last read per reader.</p><span>Download →</span></a>
      <a class="console-report-card" href="/console/checkpoints${q}"><p class="k">teacher judgment</p><h2>Checkpoint drafts</h2><p>Review AI drafts and write the teacher's final judgment.</p><span>Open queue →</span></a>
      <a class="console-report-card" href="/reputation${q}"><p class="k">class standing</p><h2>The room</h2><p>Weekly reading scores and the class's reading community.</p><span>Open the room →</span></a>
    </section>
  </main>`;
}
