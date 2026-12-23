// Scoped console desk, loaded after /theme.css by consoleView.
export const CONSOLE_DESK_CSS = String.raw`
html:has(#console-desk) { background: #f3ede1 !important; }
html[data-theme] body:has(#console-desk) {
  --paper:#f3ede1;--paper-2:#fbf7ee;--ink:#232019;--ink-soft:#3b342b;--muted:#6b6256;--faint:#8f8373;
  --rule:rgba(35,32,25,.15);--rule-strong:rgba(35,32,25,.28);--brass:#82541f;--plum:#5b3a6e;--good:#2f6b4a;--bad:#8d2f2a;
  background:radial-gradient(1000px 600px at 10% -10%,rgba(154,106,47,.10),transparent 60%),var(--paper) !important;
  color:var(--ink) !important;color-scheme:light;
}
html[data-theme] body:has(#console-desk) .sheet { max-width:1200px;padding:0 26px 40px; }
html[data-theme] body:has(#console-desk) .brand-bar { position:static;display:inline-flex;margin:18px 0 0;color:var(--ink) !important; }
html[data-theme] body:has(#console-desk) .brand-word,
html[data-theme] body:has(#console-desk) .brand-dot { color:var(--ink) !important; }
html[data-theme] body:has(#console-desk) .doorfoot { background:#e9dfd0 !important;border-top:1px solid var(--rule);color:var(--muted) !important; }
html[data-theme] body:has(#console-desk) .doorfoot a { color:var(--plum) !important; }
html[data-theme] body:has(#console-desk) .doorfoot-legal { color:var(--muted) !important; }
#console-desk { max-width:1160px;margin:0 auto;padding:10px 0 56px; }
#console-desk .kicker { margin:0 0 10px;color:var(--brass);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase; }
#console-desk h1,#console-desk h2,#console-desk h3 { color:var(--ink); }
#console-desk a { color:inherit; }
#console-desk .console-hero { display:grid;grid-template-columns:minmax(0,1fr) auto;gap:clamp(28px,5vw,74px);align-items:end;border-top:1px solid var(--rule);padding:clamp(28px,5vh,52px) 0 26px; }
#console-desk .console-hero h1 { margin:0 0 12px;font:400 clamp(48px,6vw,82px)/.9 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:-.055em;max-width:760px; }
#console-desk .console-hero .lede { max-width:590px;margin:0;color:var(--muted);font:16px/1.55 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif; }
#console-desk .console-hero-side { min-width:250px;display:flex;flex-direction:column;align-items:flex-end;gap:15px; }
#console-desk .console-primary { display:inline-flex;align-items:center;gap:10px;background:var(--ink);color:var(--paper) !important;padding:13px 17px;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;white-space:nowrap; }
#console-desk .console-primary:hover { background:var(--plum); }
#console-desk .console-secondary { color:var(--muted) !important;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.11em;text-transform:uppercase;text-decoration:none;border-bottom:1px solid var(--rule-strong);padding-bottom:3px; }
#console-desk .console-secondary:hover { color:var(--ink) !important; }
#console-desk .console-code { width:100%;text-align:right;border-top:1px solid var(--rule);padding-top:12px; }
#console-desk .console-code span { display:block;color:var(--faint);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase; }
#console-desk .console-code strong { display:block;margin-top:2px;color:var(--ink);font:650 22px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.16em; }
#console-desk .console-code a { display:inline-block;margin-top:6px;color:var(--plum);font:11px/1.4 "Segoe UI",system-ui,sans-serif;text-decoration:none;border-bottom:1px solid rgba(91,58,110,.3); }

#console-desk .console-review { border: 0 !important; border-top: 1px solid var(--rule) !important; border-bottom: 1px solid var(--rule) !important; background: transparent !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-review * { color: inherit; }
#console-desk .console-review-head h2 { color: var(--ink) !important; }
#console-desk .console-review-total { color: var(--brass) !important; }
#console-desk .console-review .review-number { color: var(--plum) !important; }
#console-desk .console-review .review-label { color: var(--ink) !important; }
#console-desk .console-review .review-detail { color: var(--muted) !important; }
#console-desk .console-review .review-arrow { color: var(--faint) !important; }
#console-desk .card { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-tabs a, #console-desk .console-tabs summary { background: transparent !important; border: 0 !important; }
#console-desk .console-tabs a.on { background: transparent !important; color: var(--ink) !important; border-bottom: 1px solid var(--ink) !important; }
#console-desk .console-tabs a:hover { background: transparent !important; color: var(--ink) !important; }
#console-desk .console-filter a { background: transparent !important; }
#console-desk .flag { background: transparent !important; border: 0 !important; }
#console-desk .pill { background: transparent !important; border: 1px solid var(--rule-strong) !important; color: var(--ink-soft) !important; border-radius: 0 !important; }
#console-desk .pill:hover { background: var(--ink) !important; color: var(--paper) !important; }
#console-desk input, #console-desk textarea, #console-desk select { background: #fffdf8 !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#console-desk input::placeholder, #console-desk textarea::placeholder { color: var(--faint) !important; }
#console-desk .console-tabs { background: transparent !important; border-left: 0 !important; border-right: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding-left: 0; padding-right: 0; }
#console-desk .console-tabs a, #console-desk .console-tabs summary, #console-desk .console-tabs .class-name { color: var(--muted) !important; }
#console-desk .console-tabs a.on { color: var(--ink) !important; }
#console-desk .flag { border: 0 !important; background: transparent !important; border-radius: 0 !important; padding: 0 !important; }
#console-desk .live-dot { background: var(--good) !important; }
#console-desk .console-filter a { border-radius: 0 !important; background: transparent !important; }
#console-desk .card { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-tabs a, #console-desk .console-tabs summary { background: transparent !important; border: 0 !important; }
#console-desk .console-tabs a.on { background: transparent !important; color: var(--ink) !important; border-bottom: 1px solid var(--ink) !important; }
#console-desk .console-tabs a:hover { background: transparent !important; color: var(--ink) !important; }
#console-desk .console-filter a { background: transparent !important; }
#console-desk .flag { background: transparent !important; border: 0 !important; }
#console-desk .pill { background: transparent !important; border: 1px solid var(--rule-strong) !important; color: var(--ink-soft) !important; border-radius: 0 !important; }
#console-desk .pill:hover { background: var(--ink) !important; color: var(--paper) !important; }
#console-desk input, #console-desk textarea, #console-desk select { background: #fffdf8 !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#console-desk input::placeholder, #console-desk textarea::placeholder { color: var(--faint) !important; }
#console-desk .console-tabs { display:flex;align-items:center;gap:20px;flex-wrap:wrap;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);padding:12px 0; }
#console-desk .console-tabs .class-name { margin-right:auto;color:var(--ink);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase; }
#console-desk .console-tabs a,#console-desk .console-tabs summary { color:var(--muted) !important;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-decoration:none;cursor:pointer;list-style:none; }
#console-desk .console-tabs summary::-webkit-details-marker { display:none; }
#console-desk .console-tabs a:hover,#console-desk .console-tabs a.on,#console-desk .console-tabs summary:hover { color:var(--ink) !important; }
#console-desk .console-tabs a.on { border-bottom:1px solid var(--ink);padding-bottom:3px; }
#console-desk .console-manage { position:relative; }
#console-desk .console-manage-menu { position:absolute;right:0;top:24px;z-index:4;width:340px;padding:15px;background:var(--paper-2);border:1px solid var(--rule);box-shadow:0 18px 42px -26px rgba(48,35,23,.45); }
#console-desk .console-manage-menu .console-tabs { display:block;border:0;padding:0; }
#console-desk .console-manage-menu .console-tabs a { display:block;padding:7px 0;border-bottom:1px solid var(--rule); }
#console-desk .console-manage-menu .new-group-form { margin-top:12px; }
#console-desk .console-manage-menu .new-group-form label { display:block;margin-bottom:8px; }
#console-desk .console-manage-menu .new-group-form span { display:block;margin-bottom:4px;color:var(--faint);font:11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase; }
#console-desk .console-manage-menu input { width:100%;padding:9px 10px;border:1px solid var(--rule-strong);background:#fffdf8;color:var(--ink);font:13px/1.3 "Segoe UI",system-ui,sans-serif; }

#console-desk .console-pulse { display:grid;grid-template-columns:1.15fr .85fr;gap:clamp(30px,6vw,80px);padding:26px 0 24px;border-bottom:1px solid var(--rule); }
#console-desk .console-pulse h2 { margin:0 0 10px;font:400 clamp(27px,3.2vw,42px)/1.02 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;letter-spacing:-.035em; }
#console-desk .console-pulse p { margin:0;color:var(--muted);font:13px/1.55 "Segoe UI",system-ui,sans-serif; }
#console-desk .pulse-facts { display:flex;gap:clamp(18px,3vw,38px);flex-wrap:wrap;margin-top:16px; }
#console-desk .pulse-facts span { color:var(--faint);font:11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.04em; }
#console-desk .pulse-facts strong { display:block;color:var(--ink);font:400 27px/1 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-habit { border-left:1px solid var(--rule);padding-left:clamp(22px,3vw,38px); }
#console-desk .console-habit .k,#console-desk .console-pulse .k { margin:0 0 7px; }
#console-desk .console-habit p { margin:8px 0 0; }

#console-desk .console-review { padding:24px 0 18px;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule); }
#console-desk .console-review-head { display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:8px; }
#console-desk .console-review-head h2 { margin:0;font:400 clamp(28px,3.4vw,44px)/1 "Iowan Old Style",Palatino,Georgia,serif;letter-spacing:-.035em; }
#console-desk .console-review-total { color:var(--brass);font:400 34px/1 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .review-row { display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:16px;align-items:center;padding:14px 0;border-top:1px solid var(--rule);text-decoration:none; }
#console-desk .review-row:hover .review-label { color:var(--plum); }
#console-desk .review-number { color:var(--plum);font:400 32px/1 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .review-label { color:var(--ink);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase; }
#console-desk .review-detail { margin:4px 0 0;color:var(--muted);font:12px/1.45 "Segoe UI",system-ui,sans-serif; }
#console-desk .review-arrow { color:var(--faint);font-size:17px; }
#console-desk .console-clear { padding:15px 0 4px;color:var(--muted);font:14px/1.5 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-clear strong { color:var(--good);font-weight:400; }

#console-desk .console-homework { padding:22px 0 8px; border-bottom:1px solid var(--rule); }
#console-desk .console-homework .card { border:0;border-radius:0;background:transparent;box-shadow:none;padding:0; }
#console-desk .console-homework h2 { margin:0 0 10px;color:var(--faint);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase; }
#console-desk .console-homework table.grid { margin-top:8px; }
#console-desk .console-homework .ghost { border:0 !important;background:transparent !important;color:var(--plum) !important;padding:0 !important;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;cursor:pointer; }
#console-desk .console-roster { padding:26px 0 20px; }
#console-desk .console-roster-head { display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:10px; }
#console-desk .console-roster-head h2 { margin:0;font:400 clamp(28px,3.4vw,44px)/1 "Iowan Old Style",Palatino,Georgia,serif;letter-spacing:-.035em; }
#console-desk .console-roster-head span { color:var(--faint);font:11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.06em; }
#console-desk .console-filter { display:flex;gap:16px;flex-wrap:wrap;margin:0 0 6px;padding:10px 0;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule); }
#console-desk .console-filter a { color:var(--muted) !important;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;text-decoration:none; }
#console-desk .console-filter a.on { color:var(--ink) !important;border-bottom:1px solid var(--ink); }
#console-desk .console-filter b { color:var(--faint);font-weight:400; }
#console-desk table.grid { width:100%;border-collapse:collapse;font:12px/1.4 "Segoe UI",system-ui,sans-serif; }
#console-desk table.grid th { text-align:left;padding:9px 8px 8px 0;color:var(--faint);font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid var(--rule-strong); }
#console-desk table.grid td { padding:11px 8px 11px 0;color:var(--muted);border-bottom:1px solid var(--rule);vertical-align:middle; }
#console-desk table.grid tr:hover td { background:rgba(255,253,248,.55); }
#console-desk .reader-link { display:inline-flex;align-items:baseline;gap:9px;text-decoration:none; }
#console-desk .reader-link .name { color:var(--ink);font:14px/1.3 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .reader-link .code { color:var(--faint);font:11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.08em; }
#console-desk .msg-jump { margin-left:7px;color:var(--faint);text-decoration:none; }
#console-desk .flag { color:var(--muted);font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase; }
#console-desk .flag.reading-now { color:var(--good); }
#console-desk .flag.read-no-note { color:var(--brass); }
#console-desk .habit-spark { display:inline-flex;align-items:flex-end;gap:1px;height:18px;vertical-align:middle;margin-left:4px; }
#console-desk .habit-spark i { width:2px;background:var(--brass);opacity:.7; }
#console-desk .console-footnote { color:var(--faint);font:11px/1.5 "Segoe UI",system-ui,sans-serif;max-width:70ch; }
#console-desk .console-code-card { border:0;border-top:1px solid var(--rule);border-radius:0;background:transparent;box-shadow:none;padding:18px 0; }
#console-desk .console-code-card .code-value { color:var(--ink);font:650 32px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.18em;margin:10px 0; }
#console-desk .console-code-card .small { color:var(--muted); }
#console-desk .console-grid { display:grid;grid-template-columns:1fr;gap:0; }
#console-desk .console-grid-split { grid-template-columns:minmax(0,1.25fr) minmax(300px,.75fr);gap:clamp(30px,5vw,64px); }
#console-desk .console-rail { padding-top:28px; }
#console-desk .console-rail .card,#console-desk .homework-set { border:0;border-radius:0;background:transparent;box-shadow:none;padding:0; }
#console-desk .console-rail h2 { font:400 30px/1 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-rail .door-field span { color:var(--muted); }
#console-desk .console-rail .door-field input,#console-desk .console-rail .door-field textarea { border:1px solid var(--rule-strong);background:#fffdf8;color:var(--ink); }
#console-desk .console-rail .act { background:var(--ink);color:var(--paper);border:0; }
#console-desk .console-claims { border:0;border-top:1px solid var(--rule);border-radius:0;background:transparent;box-shadow:none;padding:20px 0; }
#console-desk .console-claims-head h2 { font:400 28px/1 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-claims-list a { color:var(--ink); }
#console-desk .console-claims-stats { color:var(--muted); }
#console-desk .console-claims-stats strong { color:var(--plum); }
#console-desk .deletion-requests { border:0;border-left:2px solid var(--bad);border-radius:0;background:transparent;padding:10px 0 10px 14px; }
#console-desk .homework-list { margin-top:8px; }
#console-desk .homework-list .card { border:0;border-top:1px solid var(--rule);border-radius:0;background:transparent;box-shadow:none;padding:16px 0; }
#console-desk .console-actions-row { display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-top:20px; }
#console-desk .console-actions-row a { color:var(--muted) !important;font:650 11px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.11em;text-transform:uppercase;text-decoration:none;border-bottom:1px solid var(--rule-strong);padding-bottom:3px; }
#console-desk .console-empty { border-top:1px solid var(--rule);padding:clamp(34px,6vh,64px) 0 30px;max-width:760px; }
#console-desk .console-empty h1 { margin:0 0 14px;font:400 clamp(52px,7vw,88px)/.88 "Iowan Old Style",Palatino,Georgia,serif;letter-spacing:-.055em; }
#console-desk .console-empty p { max-width:560px;color:var(--muted);font:17px/1.55 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-empty .console-code { text-align:left;max-width:360px;margin:24px 0; }
#console-desk .console-empty .console-code strong { text-align:left; }
#console-desk .console-empty-actions { display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-top:20px; }
#console-desk .console-first-form { margin-top:24px;max-width:420px; }
#console-desk .console-first-form label { display:block;margin-bottom:12px; }
#console-desk .console-first-form input { width:100%;padding:11px 12px;border:1px solid var(--rule-strong);background:#fffdf8;color:var(--ink);font:16px/1.3 "Segoe UI",system-ui,sans-serif; }
#console-desk .console-first-form button { border:0;background:var(--ink);color:var(--paper);padding:12px 16px;font:650 11px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;cursor:pointer; }
@media(max-width:820px){
  #console-desk .console-hero { grid-template-columns:1fr;gap:24px; }
  #console-desk .console-hero-side { align-items:flex-start; }
  #console-desk .console-code { text-align:left;max-width:340px; }
  #console-desk .console-pulse { grid-template-columns:1fr;gap:22px; }
  #console-desk .console-habit { border-left:0;border-top:1px solid var(--rule);padding:18px 0 0; }
  #console-desk .console-grid-split { grid-template-columns:1fr; }
  #console-desk .console-roster { overflow-x:auto; }
  #console-desk table.grid { min-width:760px; }
}
@media(max-width:560px){
  html[data-theme] body:has(#console-desk) .sheet { padding:0 16px 28px; }
  #console-desk { padding-top:4px; }
  #console-desk .console-hero h1 { font-size:48px; }
  #console-desk .console-hero-side { gap:12px; }
  #console-desk .console-review { border: 0 !important; border-top: 1px solid var(--rule) !important; border-bottom: 1px solid var(--rule) !important; background: transparent !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-review * { color: inherit; }
#console-desk .console-review-head h2 { color: var(--ink) !important; }
#console-desk .console-review-total { color: var(--brass) !important; }
#console-desk .console-review .review-number { color: var(--plum) !important; }
#console-desk .console-review .review-label { color: var(--ink) !important; }
#console-desk .console-review .review-detail { color: var(--muted) !important; }
#console-desk .console-review .review-arrow { color: var(--faint) !important; }
#console-desk .card { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-tabs a, #console-desk .console-tabs summary { background: transparent !important; border: 0 !important; }
#console-desk .console-tabs a.on { background: transparent !important; color: var(--ink) !important; border-bottom: 1px solid var(--ink) !important; }
#console-desk .console-tabs a:hover { background: transparent !important; color: var(--ink) !important; }
#console-desk .console-filter a { background: transparent !important; }
#console-desk .flag { background: transparent !important; border: 0 !important; }
#console-desk .pill { background: transparent !important; border: 1px solid var(--rule-strong) !important; color: var(--ink-soft) !important; border-radius: 0 !important; }
#console-desk .pill:hover { background: var(--ink) !important; color: var(--paper) !important; }
#console-desk input, #console-desk textarea, #console-desk select { background: #fffdf8 !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#console-desk input::placeholder, #console-desk textarea::placeholder { color: var(--faint) !important; }
#console-desk .console-tabs { background: transparent !important; border-left: 0 !important; border-right: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding-left: 0; padding-right: 0; }
#console-desk .console-tabs a, #console-desk .console-tabs summary, #console-desk .console-tabs .class-name { color: var(--muted) !important; }
#console-desk .console-tabs a.on { color: var(--ink) !important; }
#console-desk .flag { border: 0 !important; background: transparent !important; border-radius: 0 !important; padding: 0 !important; }
#console-desk .live-dot { background: var(--good) !important; }
#console-desk .console-filter a { border-radius: 0 !important; background: transparent !important; }
#console-desk .card { background: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; color: var(--ink) !important; }
#console-desk .console-tabs a, #console-desk .console-tabs summary { background: transparent !important; border: 0 !important; }
#console-desk .console-tabs a.on { background: transparent !important; color: var(--ink) !important; border-bottom: 1px solid var(--ink) !important; }
#console-desk .console-tabs a:hover { background: transparent !important; color: var(--ink) !important; }
#console-desk .console-filter a { background: transparent !important; }
#console-desk .flag { background: transparent !important; border: 0 !important; }
#console-desk .pill { background: transparent !important; border: 1px solid var(--rule-strong) !important; color: var(--ink-soft) !important; border-radius: 0 !important; }
#console-desk .pill:hover { background: var(--ink) !important; color: var(--paper) !important; }
#console-desk input, #console-desk textarea, #console-desk select { background: #fffdf8 !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#console-desk input::placeholder, #console-desk textarea::placeholder { color: var(--faint) !important; }
#console-desk .console-tabs { gap:12px; }
  #console-desk .console-tabs .class-name { flex:1 0 100%;margin-bottom:3px; }
  #console-desk .console-review-total { font-size:28px; }
  #console-desk .review-row { grid-template-columns:40px minmax(0,1fr) auto; gap:10px; }
  #console-desk .console-empty h1 { font-size:53px; }
}

/* -------- cockpit v2: persistent tabbed desk -------- */
#console-desk .console-desk-bar { position: sticky; top: 0; z-index: 30; background: #f3ede1; margin: 0 0 22px; border-top: 1px solid var(--rule); }
#console-desk .console-club-tabs { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; padding: 12px 0 10px; }
#console-desk .console-club-label { color: var(--faint); font: 650 11px/1.4 "Segoe UI",system-ui,sans-serif; letter-spacing: .16em; text-transform: uppercase; margin-right: 4px; }
#console-desk .club-tab { padding: 7px 13px; border: 1px solid var(--rule-strong); border-radius: 999px; color: var(--muted); background: transparent; text-decoration: none; font: 650 11px/1.4 "Segoe UI",system-ui,sans-serif; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
#console-desk .club-tab:hover { color: var(--ink); border-color: var(--ink); }
#console-desk .club-tab.is-active { background: var(--ink); color: var(--paper); border-color: var(--ink); }
#console-desk .console-tab-spacer { margin-left: auto; }
#console-desk .console-view-head { border-top: 1px solid var(--rule); padding: clamp(26px,5vh,46px) 0 20px; }
#console-desk .console-view-head h1 { margin: 0 0 10px; font: 400 clamp(40px,5vw,62px)/.95 "Iowan Old Style",Palatino,Georgia,serif; letter-spacing: -.05em; }
#console-desk .console-view-head .lede { max-width: 620px; margin: 0; color: var(--muted); font: 16px/1.55 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .console-current { display: grid; grid-template-columns: minmax(0,1.1fr) minmax(0,1fr); gap: clamp(24px,4vw,56px); align-items: center; padding: 24px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
#console-desk .console-current h2 { margin: 2px 0 8px; font: 400 clamp(26px,3.4vw,44px)/1 "Iowan Old Style",Palatino,Georgia,serif; letter-spacing: -.035em; }
#console-desk .console-current .small { margin: 0; color: var(--muted); }
#console-desk .console-current-side { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
#console-desk .console-current-facts { display: flex; gap: 18px; flex-wrap: wrap; color: var(--faint); font: 11px/1.4 "Segoe UI",system-ui,sans-serif; }
#console-desk .console-current-facts strong { color: var(--ink); font-size: 15px; font-weight: 400; }
#console-desk .console-current .hw-bar { width: 100%; }
#console-desk .console-reading-grid { display: grid; grid-template-columns: minmax(0,1fr) minmax(300px,.78fr); gap: clamp(28px,5vw,64px); align-items: start; }
#console-desk .console-now { padding: 24px 0; border-top: 1px solid var(--rule); }
#console-desk .console-now-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 12px; }
#console-desk .console-now-head h2 { margin: 0; font: 400 clamp(24px,3vw,38px)/1 "Iowan Old Style",Palatino,Georgia,serif; letter-spacing: -.03em; }
#console-desk .console-now-list { list-style: none; margin: 0; padding: 0; }
#console-desk .console-now-list li { display: flex; align-items: center; gap: 10px; padding: 11px 0; border-top: 1px solid var(--rule); }
#console-desk .console-now-list .now-name { color: var(--ink); font: 15px/1.3 "Iowan Old Style",Palatino,Georgia,serif; }
#console-desk .now-link, #console-desk .reading-now-cell .now-link { color: var(--plum); text-decoration: none; border-bottom: 1px solid rgba(91,58,110,.35); font: 12px/1.4 "Segoe UI",system-ui,sans-serif; }
#console-desk .now-link:hover { color: var(--ink); border-color: var(--ink); }
#console-desk .name-link { text-decoration: none; }
#console-desk .name-link .name { border-bottom: 1px solid rgba(91,58,110,.35); }
#console-desk .name-link:hover .name { color: var(--plum); }
#console-desk .reading-now-cell .now-title { color: var(--muted); font: 12px/1.4 "Segoe UI",system-ui,sans-serif; }
@media (max-width: 900px) {
  #console-desk .console-current { grid-template-columns: 1fr; gap: 16px; }
  #console-desk .console-reading-grid { grid-template-columns: 1fr; }
  #console-desk .console-now-head { flex-direction: column; align-items: flex-start; }
}
`;