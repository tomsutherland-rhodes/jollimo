import { boostStandingOrder } from "./boost-leaderboard.mjs";

const esc = (value) => String(value == null ? "" : value).replace(/[<>&"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[char]));
const initial = (name) => String(name || "?").trim().charAt(0).toUpperCase();

const CSS = `
  .bb-page{--bb-gold:#f2c66e;--bb-cream:#f6eddc;--bb-violet:#a37ae0;--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;--sans:"Space Grotesk",ui-sans-serif,system-ui,sans-serif;position:relative;padding:28px 0 64px}
  .bb-page *{box-sizing:border-box}
  .bb-back{display:inline-flex;align-items:center;min-height:40px;color:var(--bb-brass,#b98334);font-size:12px;font-weight:650;letter-spacing:.09em;text-decoration:none;text-transform:uppercase}
  .bb-back:hover{color:var(--ink)}
  .bb-hero{position:relative;isolation:isolate;overflow:hidden;margin-top:12px;padding:clamp(30px,4.2vw,56px) clamp(24px,4.2vw,52px) clamp(68px,6vw,90px);border:1px solid rgba(242,198,110,.24);border-radius:30px;background:#0a0710;color:var(--bb-cream);box-shadow:0 36px 65px -44px rgba(20,10,26,.85),0 0 0 1px rgba(255,255,255,.03) inset}
  .bb-hero::before{position:absolute;inset:-40% -10% auto auto;width:75%;height:130%;z-index:-1;content:"";border-radius:50%;background:radial-gradient(closest-side,rgba(163,122,224,.5),rgba(163,122,224,0) 70%);filter:blur(6px)}
  .bb-hero::after{position:absolute;inset:auto auto -46% -15%;width:70%;height:110%;z-index:-1;content:"";border-radius:50%;background:radial-gradient(closest-side,rgba(214,158,75,.3),rgba(214,158,75,0) 72%);filter:blur(8px)}
  .bb-kicker{margin:0 0 10px;color:var(--bb-gold);font-size:11px;font-weight:750;letter-spacing:.18em;text-transform:uppercase}
  .bb-hero h1{margin:0;max-width:780px;color:var(--bb-cream);font:400 clamp(48px,7vw,88px)/.94 var(--serif);letter-spacing:-.05em}
  .bb-hero h1 em{color:var(--bb-gold);font-weight:400}
  .bb-lede{max-width:650px;margin:20px 0 0;color:#c8b9a6;font:17px/1.55 var(--serif)}
  .bb-rule{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
  .bb-rule span{border:1px solid rgba(242,198,110,.21);border-radius:999px;padding:7px 11px;color:#dacbb5;font-size:11px;font-weight:650;letter-spacing:.07em}
  .bb-rule b{color:var(--bb-gold)}
  .bb-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}
  .bb-action{display:inline-flex;align-items:center;min-height:44px;border-radius:999px;padding:10px 17px;background:var(--bb-gold);color:#1b130d;font-size:12px;font-weight:750;letter-spacing:.05em;text-decoration:none}
  .bb-action.secondary{border:1px solid rgba(242,198,110,.27);background:rgba(255,255,255,.04);color:var(--bb-cream)}
  .bb-tabs{display:flex;gap:4px;margin:28px 0 16px;padding:4px;width:max-content;border:1px solid rgba(35,25,15,.12);border-radius:999px;background:rgba(255,250,242,.62)}
  .bb-tabs a{min-height:40px;border-radius:999px;padding:12px 17px;color:var(--muted);font-size:11px;font-weight:750;letter-spacing:.08em;text-decoration:none;text-transform:uppercase}
  .bb-tabs a.is-on{background:#23162f;color:#f5e9d4;box-shadow:0 10px 24px -16px rgba(35,22,47,.9)}
  .bb-me{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:16px;align-items:center;margin:0 0 16px;padding:16px 19px;border:1px solid rgba(183,131,54,.28);border-radius:20px;background:linear-gradient(120deg,#fffaf0,rgba(247,236,217,.8));box-shadow:0 18px 38px -34px rgba(50,31,12,.55)}
  .bb-me-avatar{display:grid;place-items:center;width:47px;height:47px;border-radius:15px;background:linear-gradient(145deg,#23162f,#5d3c73);color:#f2d399;font:italic 25px/1 var(--serif)}
  .bb-me small{display:block;color:var(--muted);font-size:11px;font-weight:700;letter-spacing:.13em;text-transform:uppercase}
  .bb-me strong{display:block;margin-top:3px;color:var(--ink);font:400 23px/1 var(--serif)}
  .bb-me-score{text-align:right}
  .bb-me-score b{display:block;color:#3a1c50;font:500 33px/1 var(--serif)}
  .bb-me-score span{color:var(--muted);font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
  .bb-podium{display:grid;grid-template-columns:1fr 1.12fr 1fr;gap:13px;align-items:end;margin:0 0 18px}
  .bb-podium.bb-count-1{grid-template-columns:minmax(0,430px);justify-content:center}
  .bb-podium.bb-count-2{grid-template-columns:repeat(2,minmax(0,1fr))}
  .bb-podium-card{position:relative;min-height:250px;overflow:hidden;border:1px solid rgba(185,139,64,.24);border-radius:22px;padding:22px 20px 20px;background:linear-gradient(165deg,rgba(255,252,245,.95),rgba(247,236,218,.88));box-shadow:0 24px 45px -34px rgba(43,26,10,.55)}
  .bb-place-1{min-height:285px;border-color:rgba(214,169,95,.55);background:linear-gradient(160deg,#2a1839 0%,#160e22 65%,#25132f 100%);color:#f6e8cf}
  .bb-place-1::before{position:absolute;inset:-45% 5% auto auto;width:70%;height:100%;content:"";border-radius:50%;background:radial-gradient(closest-side,rgba(242,193,102,.38),transparent 70%)}
  .bb-figure{display:flex;align-items:center;justify-content:space-between;gap:12px;position:relative}
  .bb-rank{color:var(--bb-brass,#a8752c);font:italic 400 32px/1 var(--serif)}
  .bb-place-1 .bb-rank{color:var(--bb-gold)}
  .bb-avatar{display:grid;place-items:center;width:55px;height:55px;border-radius:18px;background:linear-gradient(145deg,#f0cf91,#9b6d40);color:#29170f;font:italic 600 28px/1 var(--serif);box-shadow:0 14px 24px -15px rgba(88,44,10,.5)}
  .bb-place-1 .bb-avatar{background:linear-gradient(145deg,#ffe1a4,#b38248);color:#20130d}
  .bb-podium-card h2{margin:20px 0 5px;color:var(--ink);font:400 26px/1.04 var(--serif);letter-spacing:-.025em}
  .bb-place-1 h2{color:#f7ebd7}
  .bb-podium-points{display:flex;align-items:baseline;gap:7px;margin-top:17px}
  .bb-podium-points strong{color:#29182c;font:500 41px/1 var(--serif)}
  .bb-place-1 .bb-podium-points strong{color:var(--bb-gold)}
  .bb-podium-points span{color:var(--muted);font-size:11px;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
  .bb-place-1 .bb-podium-points span{color:#c6b398}
  .bb-podium-detail{margin:6px 0 0;color:var(--muted);font-size:11px}
  .bb-place-1 .bb-podium-detail{color:#bba98c}
  .bb-table-card{overflow:hidden;border:1px solid rgba(35,25,15,.12);border-radius:22px;background:rgba(255,250,240,.72);box-shadow:0 30px 55px -48px rgba(43,26,10,.55)}
  .bb-table-head{display:flex;align-items:end;justify-content:space-between;gap:16px;padding:22px 24px 15px;border-bottom:1px solid rgba(35,25,15,.1)}
  .bb-table-head h2{margin:0;color:var(--ink);font:400 30px/1 var(--serif)}
  .bb-table-head p{margin:0;color:var(--muted);font-size:11px}
  .bb-table{width:100%;border-collapse:collapse}
  .bb-table th{padding:12px 18px 10px;color:var(--muted);font-size:11px;font-weight:750;letter-spacing:.15em;text-align:left;text-transform:uppercase}
  .bb-table th:last-child,.bb-table td:last-child{text-align:right;padding-right:24px}
  .bb-table td{padding:13px 18px;border-top:1px solid rgba(35,25,15,.075);color:var(--ink-soft);font-size:14px;vertical-align:middle}
  .bb-table tbody tr:first-child td{border-top:0}
  .bb-table tr.is-me{background:linear-gradient(90deg,rgba(214,169,95,.15),rgba(214,169,95,.02))}
  .bb-table .bb-row-person{display:flex;align-items:center;gap:11px;min-width:160px}
  .bb-mini-avatar{display:grid;place-items:center;flex:0 0 auto;width:32px;height:32px;border-radius:10px;background:#ead9c0;color:#4b2a55;font:italic 19px/1 var(--serif)}
  .bb-row-name{font:18px/1.1 var(--serif)}
  .bb-row-sub{display:block;margin-top:2px;color:var(--muted);font:11px/1.2 var(--sans);letter-spacing:.03em}
  .bb-points{color:#3d1d4d;font:500 22px/1 var(--serif);font-variant-numeric:tabular-nums}
  .bb-points small{margin-left:3px;color:var(--muted);font:600 11px/1 var(--sans);letter-spacing:.08em}
  .bb-bar{height:6px;min-width:110px;overflow:hidden;border-radius:999px;background:rgba(35,25,15,.08)}
  .bb-bar span{display:block;height:100%;width:var(--bb-p);border-radius:inherit;background:linear-gradient(90deg,#7a4b9d,#d4a54f);box-shadow:0 0 14px rgba(212,165,79,.3)}
  .bb-empty{padding:30px 24px;color:var(--muted);font:21px/1.3 var(--serif)}
  .bb-empty a{color:var(--plum);font-weight:650}
  .bb-foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:16px;color:var(--muted);font-size:11px}
  .bb-foot a{color:var(--plum)}
  @media(max-width:720px){.bb-hero{border-radius:22px}.bb-hero h1{font-size:49px}.bb-podium,.bb-podium.bb-count-1,.bb-podium.bb-count-2{grid-template-columns:1fr}.bb-place-1{min-height:0}.bb-me{grid-template-columns:auto 1fr}.bb-me-score{grid-column:1/-1;text-align:left}.bb-table th,.bb-table td{padding-left:16px;padding-right:14px}.bb-table th:last-child,.bb-table td:last-child{padding-right:16px}.bb-table th:nth-child(1),.bb-table td:nth-child(1),.bb-table th:nth-child(4),.bb-table td:nth-child(4){display:none}}
`;

function podiumCard(row, place, range, topPoints) {
  const points = Number(range === "all" ? row.lifetimePoints : row.weekPoints) || 0;
  const games = Number(range === "all" ? row.lifetimeGames : row.weekGames) || 0;
  const clean = Number(range === "all" ? row.lifetimeClean : row.weekClean) || 0;
  return `<article class="bb-podium-card bb-place-${place}" aria-label="${esc(row.penName)}, place ${place}, ${points} points">
    <div class="bb-figure"><span class="bb-avatar" aria-hidden="true">${esc(initial(row.penName))}</span><span class="bb-rank">0${place}</span></div>
    <h2>${esc(row.penName)}</h2>
    <div class="bb-podium-points"><strong>${points}</strong><span>points</span></div>
    <p class="bb-podium-detail">${games} game${games === 1 ? "" : "s"} · ${clean} clean run${clean === 1 ? "" : "s"}</p>
    ${place === 1 && topPoints ? '<p class="bb-podium-detail">top of the page</p>' : ""}
  </article>`;
}

export function boostLeaderboardView({ meId, rows, range = "week", since = new Date().toISOString() }) {
  const allTime = range === "all";
  const sorted = boostStandingOrder(rows, range);
  const top = sorted.slice(0, 3);
  const topPoints = top.length ? Number(allTime ? top[0].lifetimePoints : top[0].weekPoints) || 0 : 0;
  const me = rows.find((row) => row.id === meId) || null;
  const myRank = me ? sorted.findIndex((row) => row.id === meId) + 1 : 0;
  const pointsOf = (row) => Number(allTime ? row.lifetimePoints : row.weekPoints) || 0;
  const gamesOf = (row) => Number(allTime ? row.lifetimeGames : row.weekGames) || 0;
  const stagesOf = (row) => Number(allTime ? row.lifetimeStages : row.weekStages) || 0;
  const cleanOf = (row) => Number(allTime ? row.lifetimeClean : row.weekClean) || 0;
  const worksOf = (row) => Number(allTime ? row.lifetimeWorks : row.weekWorks) || 0;
  const rangeLabel = allTime ? "All time" : "This week";
  const when = new Date(since);
  const weekLabel = Number.isFinite(when.getTime()) ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", day: "numeric", month: "short" }).format(when) : "";
  const tableRows = sorted.map((row, index) => {
    const points = pointsOf(row);
    const pct = topPoints ? Math.max(points ? 4 : 0, Math.round((points / topPoints) * 100)) : 0;
    return `<tr${row.id === meId ? ' class="is-me"' : ""}>
      <td><span class="bb-mini-avatar" aria-hidden="true">${esc(initial(row.penName))}</span></td>
      <td><span class="bb-row-person"><span><span class="bb-row-name">${esc(row.penName)}</span><span class="bb-row-sub">${worksOf(row)} work${worksOf(row) === 1 ? "" : "s"} · ${cleanOf(row)} clean · ${stagesOf(row)} lines</span></span></span></td>
      <td><span class="bb-points">${points}<small>PTS</small></span></td>
      <td><span class="bb-bar" role="img" aria-label="${pct}% of the leader's points"><span style="--bb-p:${pct}%"></span></span></td>
      <td>#${String(index + 1).padStart(2, "0")}</td>
    </tr>`;
  }).join("");
  const podium = top.length && topPoints
    ? `<section class="bb-podium bb-count-${top.length}" aria-label="Top three readers">${(top.length === 1 ? [top[0]] : top.length === 2 ? [top[0], top[1]] : [top[1], top[0], top[2]]).map((row) => {
        const place = sorted.indexOf(row) + 1;
        return podiumCard(row, place, range, topPoints);
      }).join("")}</section>`
    : `<section class="bb-table-card"><div class="bb-empty">The first page is blank${allTime ? "" : " this week"}. <a href="/games/">Open a prompt book</a> and leave the first mark.</div></section>`;
  return `<style>${CSS}</style>
  <div class="bb-page">
    <a class="bb-back" href="/games/">← Reading Boost</a>
    <section class="bb-hero">
      <p class="bb-kicker">Reading Boost · ${esc(rangeLabel)} leaderboard</p>
      <h1>The page is<br><em>the arena.</em></h1>
      <p class="bb-lede">Every solved line earns ten points. A clean run — no wrong lines — adds a 20% close-reading bonus. Mistakes never subtract. No grades. Just evidence and momentum.</p>
      <div class="bb-rule"><span><b>10</b> points per solved stage</span><span><b>+20%</b> for a clean run</span><span>first completion counts each week</span></div>
      <div class="bb-actions"><a class="bb-action" href="/games/">Choose a prompt book →</a><a class="bb-action secondary" href="/leaderboard">Class leaderboard</a></div>
    </section>
    <nav class="bb-tabs" aria-label="Leaderboard range"><a class="${allTime ? "" : "is-on"}" href="/games/leaderboard">This week</a><a class="${allTime ? "is-on" : ""}" href="/games/leaderboard?range=all">All time</a></nav>
    ${me ? `<section class="bb-me" aria-label="Your Reading Boost standing">
      <span class="bb-me-avatar" aria-hidden="true">${esc(initial(me.penName))}</span>
      <span><small>${allTime ? "your all-time" : "your week"} · #${myRank || "—"}</small><strong>${esc(me.penName || "Your reading")}</strong></span>
      <span class="bb-me-score"><b>${pointsOf(me)}</b><span>Reading Boost points</span></span>
    </section>` : ""}
    ${podium}
    ${top.length && topPoints ? `<section class="bb-table-card" aria-label="Full Reading Boost standings">
      <div class="bb-table-head"><h2>${allTime ? "The whole reading room" : "This week's page"}</h2><p>${allTime ? "Every completed game counts." : "Week of " + esc(weekLabel) + " · first completion per game counts."}</p></div>
      <table class="bb-table"><thead><tr><th>Reader</th><th>Name</th><th>Points</th><th>Distance from the top</th><th>Rank</th></tr></thead><tbody>${tableRows}</tbody></table>
    </section>` : ""}
    <footer class="bb-foot"><span>Points follow completed stages, not speed. A clean run is one with no wrong lines.</span><span><a href="/leaderboard">Reading, recognised →</a> · <a href="/games/">All games →</a></span></footer>
  </div>`;
}
