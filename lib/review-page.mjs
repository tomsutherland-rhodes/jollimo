// THE REVIEW PAGE — steward only. Plain DOM, no counts, no marks.
export const REVIEW_HTML = `<main class="shell">
<header><p class="k">Steward</p><h1>Review</h1>
<p class="lede">Downvotes to judge, and flags to read. Nothing here writes a mark, and a flag is never an automatic action.</p></header>
<section class="card"><h2>Flags</h2><div id="flags"><p class="small">Loading…</p></div></section>
<section class="card"><h2>Downvotes</h2><div id="votes"><p class="small">Loading…</p></div></section>
<script>
(function () {
  const $ = (id) => document.getElementById(id);
  const when = (iso) => {
    const date = new Date(iso);
    return isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const p = (cls, text) => { const node = document.createElement("p"); node.className = cls; node.textContent = text; return node; };
  const button = (label, data, status) => {
    const node = document.createElement("button");
    node.type = "button"; node.textContent = label;
    node.dataset.flag = data.flag; node.dataset.vote = data.vote; node.dataset.outcome = data.outcome; node.dataset.status = status;
    return node;
  };
  const post = async (path, fields) => {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields) });
    return response.json().catch(() => ({}));
  };

  async function drawFlags() {
    const host = $("flags");
    const data = await (await fetch("/flags")).json().catch(() => ({ flags: [] }));
    host.innerHTML = "";
    const flags = data.flags || [];
    if (!flags.length) { host.appendChild(p("small", "No open flags.")); return; }
    for (const flag of flags) {
      const card = document.createElement("article");
      card.className = "review-item" + (flag.urgent ? " urgent" : "");
      card.appendChild(p("k", (flag.note.held ? "HELD · " : "") + (flag.urgent ? "URGENT · " : "") + (flag.categories || []).map((category) => (category === "sexual" ? "adult" : category)).join(" · ")));
      card.appendChild(p("b", flag.note.body));
      card.appendChild(p("small", "“" + flag.note.quote + "” · " + flag.note.author + " · " + flag.note.unit + " · " + when(flag.when)));
      if (flag.rationale) card.appendChild(p("small", "Model note: " + flag.rationale));
      for (const line of flag.guidance || []) card.appendChild(p("guidance", line));
      const row = document.createElement("div"); row.className = "row";
      if (flag.note.held) {
        row.appendChild(button("Release to class", { flag: flag.id }, "release"));
        row.appendChild(button("Hide from class", { flag: flag.id }, "hide"));
      } else {
        row.appendChild(button("Reviewed — no action", { flag: flag.id }, "reviewed"));
        row.appendChild(button("Clear flag", { flag: flag.id }, "cleared"));
      }
      card.appendChild(row);
      host.appendChild(card);
    }
  }

  async function drawVotes() {
    const host = $("votes");
    const data = await (await fetch("/review-votes")).json().catch(() => ({ votes: [] }));
    host.innerHTML = "";
    const votes = data.votes || [];
    if (!votes.length) { host.appendChild(p("small", "No downvotes to review.")); return; }
    for (const vote of votes) {
      const card = document.createElement("article");
      card.className = "review-item";
      card.appendChild(p("k", "downvote · " + vote.reason + " · by " + vote.voter + " · " + when(vote.when)));
      card.appendChild(p("b", vote.thread.body));
      card.appendChild(p("small", "“" + vote.thread.quote + "” · on " + vote.thread.author + "’s reading · " + vote.thread.unit));
      card.appendChild(p("small", "Reason given: " + vote.restatement));
      if (vote.proposal) card.appendChild(p("small", "Automatic check: " + vote.proposal.note));
      if (vote.outcome) {
        card.appendChild(p("k", "already " + vote.outcome));
      } else {
        const row = document.createElement("div"); row.className = "row";
        row.appendChild(button("Uphold", { vote: vote.id, outcome: "upheld" }));
        row.appendChild(button("Fail", { vote: vote.id, outcome: "failed" }));
        if (!vote.proposal) {
          const qwen = document.createElement("button");
          qwen.type = "button";
          qwen.textContent = "Ask for a check";
          qwen.dataset.qwen = vote.id;
          row.appendChild(qwen);
        }
        card.appendChild(row);
      }
      host.appendChild(card);
    }
    for (const pending of votes.filter((vote) => !vote.outcome && !vote.proposal).slice(0, 4)) {
      const ask = host.querySelector('button[data-qwen="' + pending.id + '"]');
      if (ask) setTimeout(() => ask.click(), 120);
    }
  }

  document.addEventListener("click", async (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.flag) {
      await post("/flag-action", { flag: target.dataset.flag, status: target.dataset.status });
      await drawFlags();
    }
    if (target.dataset.qwen) {
      target.disabled = true;
      target.textContent = "Checking…";
      const result = await post("/review-qwen", { vote: target.dataset.qwen });
      if (result.ok) await drawVotes();
      else { target.disabled = false; target.textContent = "Ask again"; }
    }
    if (target.dataset.vote && target.dataset.outcome) {
      await post("/review-vote", { vote: target.dataset.vote, outcome: target.dataset.outcome });
      await drawVotes();
    }
  });

  drawFlags();
  drawVotes();
})();
</script>
</main>`;
