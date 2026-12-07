import { ELEMENTS, PLOT_ELEMENTS, CRAFT_ELEMENTS, ELEMENT_LABELS, elementLabel, boostLabel } from "./claims.mjs";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const when = (value) => {
  const date = new Date(value || 0);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const statusLabel = { provisional: "provisional", super: "super score", challenged: "challenged", overturned: "overturned" };

function voteForm({ claim, value, section, book, chapter, unit, label }) {
  return `<form method="post" action="/claim-vote" class="claim-vote-form">
    <input type="hidden" name="id" value="${esc(claim.id)}">
    <input type="hidden" name="section" value="${esc(section)}">
    <input type="hidden" name="book" value="${esc(book)}">
    <input type="hidden" name="chapter" value="${esc(chapter)}">
    <input type="hidden" name="unit" value="${esc(unit)}">
    <input type="hidden" name="value" value="${value}">
    <button class="claim-vote ${value > 0 ? "up" : "down"}" type="submit">${value > 0 ? "▲" : "▼"} ${esc(label)}</button>
  </form>`;
}

function claimCard(claim, { section, book, chapter, unit, account }) {
  const canVote = claim.account_id !== account.id;
  const challenge = claim.challenge;
  const readerHref = `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter)}/`;
  const challengeHref = `${readerHref}?challenge=${encodeURIComponent(claim.id)}`;
  return `<article class="claim-card status-${esc(claim.status)}" id="claim-${esc(claim.id)}">
    <div class="claim-head">
      <span class="eyebrow">${esc(elementLabel(claim.element))}</span>
      <span class="claim-status">${esc(statusLabel[claim.status] || claim.status)}</span>
    </div>
    ${claim.status === "super" ? `<p class="claim-title">Keeper of the ${esc(elementLabel(claim.element))}</p>` : ""}
    ${account.role === "teacher" ? `<div class="claim-steward">
      <p class="eyebrow">steward decision${claim.verdict ? ` · ${esc(claim.verdict)}` : ""}</p>
      <form method="post" action="/claim-settle" class="claim-steward-form">
        <input type="hidden" name="id" value="${esc(claim.id)}">
        <input type="hidden" name="section" value="${esc(section)}">
        <input type="hidden" name="book" value="${esc(book)}">
        <input type="hidden" name="chapter" value="${esc(chapter)}">
        <input type="hidden" name="unit" value="${esc(unit)}">
        <button class="act small-act" type="submit" name="outcome" value="confirmed">Confirm</button>
        <button class="ghost small-act" type="submit" name="outcome" value="overturned">Overturn</button>
        <button class="ghost small-act" type="submit" name="outcome" value="open">Reopen</button>
      </form>
    </div>` : ""}
    <blockquote>“${esc(claim.quote)}”</blockquote>
    <p class="claim-body">${esc(claim.body)}</p>
    <p class="claim-meta">${esc(claim.penName)} · ${esc(when(claim.created_at))} · ${claim.score > 0 ? "+" : ""}${claim.score} (${claim.voters} vote${claim.voters === 1 ? "" : "s"})</p>
    ${canVote ? `<div class="claim-actions">
      ${voteForm({ claim, value: 1, section, book, chapter, unit, label: "Agree" })}
      ${voteForm({ claim, value: -1, section, book, chapter, unit, label: "Not this" })}
    </div>` : `<p class="small">Your claim. The class decides.</p>`}
    ${claim.account_id !== account.id && !challenge ? `<a class="claim-challenge-link" href="${challengeHref}">Challenge from a different word →</a>` : ""}
    ${challenge ? `<div class="claim-challenge">
      <p class="eyebrow">Challenge · ${esc(challenge.penName)}</p>
      <blockquote>“${esc(challenge.quote)}”</blockquote>
      <p class="claim-body">${esc(challenge.body)}</p>
      <p class="claim-meta">${challenge.open ? "voting now" : challenge.won ? "upheld" : "not upheld"} · ${challenge.score > 0 ? "+" : ""}${challenge.score} (${challenge.voters})</p>
      ${challenge.account_id !== account.id ? `<div class="claim-actions">
        ${voteForm({ claim: challenge, value: 1, section, book, chapter, unit, label: "This instead" })}
        ${voteForm({ claim: challenge, value: -1, section, book, chapter, unit, label: "Keep original" })}
      </div>` : ""}
    </div>` : ""}
  </article>`;
}

export function claimsPage({ book, chapter, unit, section, claims, account, boost, attention = null, prefill = {}, challenge = "", notice = "", error = "" }) {
  const options = `<optgroup label="Plot">${PLOT_ELEMENTS.map((element) => `<option value="${element}">${esc(ELEMENT_LABELS[element])}</option>`).join("")}</optgroup>
    <optgroup label="Craft">${CRAFT_ELEMENTS.map((element) => `<option value="${element}">${esc(ELEMENT_LABELS[element])}</option>`).join("")}</optgroup>`;
  const anchored = Boolean(prefill.quote && prefill.from !== undefined && prefill.to !== undefined && prefill.from !== null);
  const challengeClaim = challenge ? claims.find((item) => item.id === challenge) : null;
  const readerHref = `/book/${encodeURIComponent(book)}/${encodeURIComponent(chapter)}/`;
  const selectHref = challenge ? `${readerHref}?challenge=${encodeURIComponent(challenge)}` : readerHref;
  const anchorBox = `<p class="claim-anchor-quote"><span>anchor</span> “${esc(prefill.quote || "")}”</p>`;
  const composer = challengeClaim
    ? (anchored
      ? `<h2 class="k">challenge the ${esc(elementLabel(challengeClaim.element))}</h2>
        <form method="post" action="/claim-challenge" class="claim-form">
          <input type="hidden" name="id" value="${esc(challengeClaim.id)}">
          <input type="hidden" name="section" value="${esc(section?.id || "")}">
          <input type="hidden" name="book" value="${esc(book)}">
          <input type="hidden" name="chapter" value="${esc(chapter)}">
          <input type="hidden" name="unit" value="${esc(unit)}">
          <input type="hidden" name="from" value="${esc(prefill.from)}">
          <input type="hidden" name="to" value="${esc(prefill.to)}">
          <input type="hidden" name="quote" value="${esc(prefill.quote)}">
          ${anchorBox}
          <label>Why this is the stronger moment <textarea name="body" rows="3" maxlength="400" required></textarea></label>
          <button class="act" type="submit">File challenge</button>
        </form>`
      : `<h2 class="k">challenge the ${esc(elementLabel(challengeClaim.element))}</h2>
        <p class="small">Select the passage you would claim instead in the reading, then return here with <strong>Claim an element</strong>.</p>
        <p><a class="act small-act" href="${selectHref}">Select a different passage →</a></p>`)
    : (anchored
      ? `<h2 class="k">make a claim</h2>
        <form method="post" action="/claim-element" class="claim-form">
          <input type="hidden" name="section" value="${esc(section?.id || "")}">
          <input type="hidden" name="book" value="${esc(book)}">
          <input type="hidden" name="chapter" value="${esc(chapter)}">
          <input type="hidden" name="unit" value="${esc(unit)}">
          <input type="hidden" name="from" value="${esc(prefill.from)}">
          <input type="hidden" name="to" value="${esc(prefill.to)}">
          <input type="hidden" name="quote" value="${esc(prefill.quote)}">
          ${anchorBox}
          <label>Element <select name="element" required>${options}</select></label>
          <label>Why here? <textarea name="body" rows="3" maxlength="400" required placeholder="One sentence: what does this moment do for the text?"></textarea></label>
          <button class="act" type="submit">Claim this element</button>
        </form>`
      : `<h2 class="k">make a claim</h2>
        <p class="small">A claim must be anchored to the text. Open the reading, select the words you mean, then choose <strong>Claim an element</strong>.</p>
        <p><a class="act small-act" href="${readerHref}">Open the reading →</a></p>`);
  return `<div class="claims-page">
    <header class="head claims-head">
      <p class="k">claims · ${esc(section?.name || "reading group")}</p>
      <h1>Name what the text is doing.</h1>
      <p class="lede">Anchor a claim to a word. The class votes. A confirmed claim earns a super score; a challenge can take it.</p>
      <p class="claims-boost ${boost ? "live" : ""}">${boost ? "Boost live · claims and challenges count 2×" : `Boost ${esc(boostLabel())} · claims and challenges count 2×`}</p>
    </header>
    ${notice ? `<p class="notice ok">${esc(notice)}</p>` : ""}
    ${error ? `<p class="notice warn">${esc(error)}</p>` : ""}
    <section class="claim-map" aria-label="Class map">
      <h2 class="k">class map</h2>
      <ul>${ELEMENTS.map((element) => {
        const claim = claims.find((item) => item.element === element);
        return `<li class="${claim ? "has-claim status-" + esc(claim.status) : "open"}"><span>${esc(elementLabel(element))}</span><strong>${claim ? esc(claim.penName) : "open"}</strong></li>`;
      }).join("")}</ul>
    </section>
    ${attention ? `<section class="attention-map" aria-label="Class reading attention">
      <div class="attention-head"><h2 class="k">attention map</h2><span>under-read zone ${attention.underRead + 1} · first claim here earns +2</span></div>
      <div class="attention-bands">${attention.zones.map((zone) => `<span class="attention-band${zone.readers === 0 ? " empty" : ""}${zone.index === attention.underRead ? " under-read" : ""}" title="${zone.readers} ${zone.readers === 1 ? "reader" : "readers"} · ${zone.claims} ${zone.claims === 1 ? "claim" : "claims"}"><b>${zone.index + 1}</b><i>${zone.readers}</i></span>`).join("")}</div>
      <p class="small">Bands run from the opening to the ending. A claim in the thinnest band earns the under-read bounty.</p>
    </section>` : ""}
    <section class="card claim-compose">${composer}</section>
    <section class="claim-list" aria-label="Claims">
      ${claims.length ? claims.map((claim) => claimCard(claim, { section: section?.id || "", book, chapter, unit, account })).join("") : `<p class="small">No claims on this text yet. Be the first.</p>`}
    </section>
    <p class="small"><a href="${readerHref}">Back to the reading</a></p>
  </div>`;
}
