// Scoped to the signed-in desk and loaded after /theme.css by home-view.mjs.
export const HOME_DESK_CSS = String.raw`
html:has(body.home-paper-body) { background: #f3ede1 !important; }
html[data-theme] body.home-paper-body {
  --paper: #f3ede1;
  --paper-2: #fbf7ee;
  --paper-card: #fbf7ee;
  --ink: #232019;
  --ink-soft: #3b342b;
  --muted: #6b6256;
  --faint: #8f8373;
  --rule: rgba(35,32,25,.15);
  --rule-strong: rgba(35,32,25,.28);
  --brass: #82541f;
  --brass-light: #b17a3c;
  --plum: #5b3a6e;
  --plum-soft: #eee5f2;
  background: radial-gradient(1100px 600px at 12% -8%, rgba(154,106,47,.10), transparent 62%), var(--paper) !important;
  color: var(--ink) !important;
  color-scheme: light;
}
html[data-theme] body.home-paper-body::before { opacity: .10; }
html[data-theme] body.home-paper-body .brand-bar { display: none !important; }
html[data-theme] body.home-paper-body .home-bar { background: #0b090e !important; }
html[data-theme] body.home-paper-body .home-hero { background: #0b090e !important; }
html[data-theme] body.home-paper-body .masthead a,
html[data-theme] body.home-paper-body .masthead button { color: var(--ink) !important; }
html[data-theme] body.home-paper-body .masthead nav a { color: var(--muted) !important; }
html[data-theme] body.home-paper-body .masthead nav a:hover,
html[data-theme] body.home-paper-body .masthead nav a[aria-current="page"] { color: var(--ink) !important; }
html[data-theme] body.home-paper-body .brand-word,\nhtml[data-theme] body.home-paper-body .brand-dot { color: var(--ink) !important; }\nhtml[data-theme] body.home-paper-body .footer { border-color: var(--rule); color: var(--muted); }
html[data-theme] body.home-paper-body .footer-legal { color: var(--faint); }

#home-desk { --serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif; --sans:"Space Grotesk",ui-sans-serif,system-ui,sans-serif; max-width: 1120px; margin: 0 auto; padding: 0 28px 70px; }
#home-desk .home-bar,#home-desk .home-hero,#home-desk .home-bar-inner,#home-desk .home-hero-inner { box-sizing: border-box; }
#home-desk .home-bar,
#home-desk .home-hero { position: relative; left: 50%; transform: translateX(-50%); width: 100vw; margin: 0; }
#home-desk .home-bar { background: #0b090e; color: #f1e7d5; border-bottom: 1px solid rgba(242,230,210,.14); z-index: 40; }
#home-desk .home-bar-inner { width: min(1180px, 100%); margin: 0 auto; padding: 0 28px; min-height: 56px; display: flex; align-items: center; gap: clamp(18px,3vw,44px); }
#home-desk .home-brand { display: inline-flex; align-items: center; gap: 9px; color: #f1e7d5; font: 600 17px/1 var(--sans); letter-spacing: -.02em; text-decoration: none; }
#home-desk .home-brand-mark { width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center; background: linear-gradient(145deg,#7b5591,#4d2d61); color: #f8f1e6; font: italic 14px/1 var(--serif); }
#home-desk .home-brand-dot { color: #d6a95f; }
#home-desk .home-nav { display: flex; align-items: center; gap: clamp(14px,2vw,26px); margin-left: auto; }
#home-desk .home-nav a { display: inline-flex; align-items: center; min-height: 44px; color: #bfae93; font: 650 11px/1.3 var(--sans); letter-spacing: .13em; text-transform: uppercase; text-decoration: none; }
#home-desk .home-nav a:hover, #home-desk .home-nav a.is-on { color: #f1e7d5; }
#home-desk .home-account { display: flex; align-items: center; gap: 15px; padding-left: clamp(14px,2vw,24px); border-left: 1px solid rgba(242,230,210,.16); }
#home-desk .home-account a { display: inline-flex; align-items: center; min-height: 44px; color: #bfae93; font: 650 11px/1.3 var(--sans); letter-spacing: .07em; text-decoration: none; }
#home-desk .home-account a:hover { color: #f1e7d5; }
#home-desk .home-account .home-name { color: #e7d9c5; font: 400 15px/1.2 var(--serif); letter-spacing: 0; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#home-desk .home-hero { background: #0b090e; color: #f1e7d5; padding: 24px 0 28px; }
#home-desk .home-hero-inner { width: min(1180px, 100%); margin: 0 auto; padding: 0 28px; }
#home-desk .home-hero .kicker { margin: 0 0 7px; color: #9e8b73; font: 650 11px/1.35 var(--sans); letter-spacing: .16em; text-transform: uppercase; }
#home-desk .home-hero h1 { margin: 0; color: #f1e7d5; font: 400 clamp(38px,4.4vw,58px)/.95 var(--serif); letter-spacing: -.045em; }
#home-desk .home-hero-links .pill { border-color: var(--rule-strong); color: var(--ink-soft); }
#home-desk .map-switch { border: 1px solid var(--rule); background: transparent; }
#home-desk .map-switch a { color: var(--muted); }
#home-desk .map-switch a:hover { color: var(--ink); }
#home-desk .map-switch a.is-on { background: var(--ink); color: var(--paper); }
#home-desk .home-main { display: grid; grid-template-columns: minmax(0,1.3fr) minmax(250px,.7fr); gap: clamp(30px,5vw,64px); margin: 0; padding: 26px 0 24px; border-bottom: 1px solid var(--rule); }
#home-desk .home-card { border: 0; border-radius: 0; background: transparent; padding: 0; }
#home-desk .home-card .k { margin-bottom: 10px; }
#home-desk .home-current h2 { font-size: clamp(38px,4.8vw,62px); line-height: .98; letter-spacing: -.04em; margin-bottom: 5px; }
#home-desk .home-current h2 a { color: var(--ink) !important; text-decoration:none; }
#home-desk .home-current h2 a:hover { color: var(--plum) !important; }
#home-desk .home-hero-links .pill { background: transparent !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#home-desk .home-current-author { font-size: 17px; margin: 0 0 15px; }
#home-desk .home-current .small { font-size: 12px; color: var(--muted); }
#home-desk .home-current-foot { margin-top: 16px; }
#home-desk .home-current-foot span { color: var(--faint); }
#home-desk .home-current-foot .pill { background: var(--ink); color: var(--paper); border-color: var(--ink); padding: 11px 13px; font-size: 11px; letter-spacing: .06em; }
#home-desk .home-next { border-left: 1px solid var(--rule); padding-left: clamp(22px,3vw,38px); align-self: start; }
#home-desk .home-next h2 { font-size: clamp(26px,3vw,38px); line-height: 1.02; margin-bottom: 10px; }
#home-desk .home-next .pill { display: inline-block; margin-top: 8px; }
#home-desk .home-top { display: grid; grid-template-columns: minmax(0,.62fr) minmax(0,1.38fr); gap: clamp(30px,6vw,80px); padding: 30px 0 28px; border-bottom: 1px solid var(--rule); }
#home-desk .home-standing { display: block; background: none; border: 0; padding: 0; }
#home-desk .home-score strong { font-size: clamp(72px,9vw,112px); color: var(--ink); }
#home-desk .home-score span { color: var(--muted); }
#home-desk .home-standing .small { font-size: 11px; color: var(--muted); }
#home-desk .home-risk { border: 0; padding: 0; }
#home-desk .home-risk h2 { font-size: clamp(28px,3.5vw,44px); line-height: 1.03; }
#home-desk .home-risk.is-risk h2,
#home-desk .home-risk.is-watch h2,
#home-desk .home-risk.is-safe h2 { color: var(--ink); }
#home-desk .home-risk p { font-size: 16px; line-height: 1.55; max-width: 52ch; }
#home-desk .home-constellation { position: relative; left: 50%; transform: translateX(-50%); width: 100vw; margin: 0; padding: 0; background: #0a0c12; color: #efe5d6; }
#home-desk .home-constellation > header { display: flex; align-items: flex-end; justify-content: space-between; gap: 22px; width: min(1120px, 100%); margin: 0 auto; padding: 14px 20px 12px; border-bottom: 1px solid rgba(239,229,214,.2); }
#home-desk .home-constellation > header .k { color: #c4b49f; margin-bottom: 5px; }
#home-desk .home-constellation > header p { margin: 0; color: #b8aa98; font: 15px/1.45 var(--serif); }
#home-desk .home-constellation-open { flex: 0 0 auto; border: 1px solid rgba(239,229,214,.4); color: #efe5d6; background: transparent; padding: 9px 12px; font: 650 11px/1.3 var(--sans); letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
#home-desk .home-constellation-open:hover { border-color: #efe5d6; }
#home-desk .home-constellation:has(#wrapped-3d-stage:not([hidden])) .home-constellation-open { display: none; }
#home-desk .home-constellation #wrapped-3d-stage:not([hidden]) .wrapped-3d-caption,
#home-desk .home-constellation #wrapped-3d-stage:not([hidden]) .wrapped-3d-open-inline { display: none; }
#home-desk .home-constellation .wrapped-3d-stage { height: clamp(560px,76vh,820px); margin: 0; border: 0; border-radius: 0; background: #0a0c12; }
#home-desk .home-constellation .wrapped-3d-caption { color: #efe5d6; }
#home-desk .home-constellation .wrapped-3d-hud .k { color: #c4b49f; }
#home-desk .home-constellation .wrapped-3d-hud strong { color: #efe5d6; }
#home-desk .home-constellation .wrapped-3d-hud span,
#home-desk .home-constellation .wrapped-3d-status { color: #b8aa98; }
@media (max-width: 760px) {
  #home-desk .home-constellation { margin-left: 0; margin-right: 0; padding-left: 0; padding-right: 0; }
  #home-desk .home-constellation:has(#wrapped-3d-stage:not([hidden])) .home-constellation-open { display: none; }
#home-desk .home-constellation #wrapped-3d-stage:not([hidden]) .wrapped-3d-caption,
#home-desk .home-constellation #wrapped-3d-stage:not([hidden]) .wrapped-3d-open-inline { display: none; }
#home-desk .home-constellation .wrapped-3d-stage { height: 430px; }
  #home-desk .home-constellation > header { align-items: flex-start; flex-direction: column; gap: 12px; }
}
#home-desk .home-achievements { background: none; border: 0; border-bottom: 1px solid var(--rule); padding: 28px 0 30px; }
#home-desk .home-achievements h2 { font-size: clamp(28px,3.4vw,44px); line-height: 1.03; }
#home-desk .home-badges { gap: 0; margin-top: 15px; }
#home-desk .home-badges span { border: 0; border-radius: 0; padding: 0; font-size: 11px; color: var(--muted); letter-spacing: .03em; }
#home-desk .home-badges span+span:before { content: " · "; color: var(--brass); margin: 0 7px; }
#home-desk .home-month { margin: 0; border: 0; border-bottom: 1px solid var(--rule); border-radius: 0; background: transparent; }
#home-desk .home-month > summary { padding: 20px 0; }
#home-desk .home-month-body { padding: 0 0 24px; border-top: 0; }
#home-desk .home-foot { margin: 24px 0 0; padding: 0; color: var(--faint); }
#home-desk .home-foot a { color: var(--muted); border-bottom: 1px solid var(--rule); }
#home-desk .home-progress { height: 3px; margin: 18px 0 12px; background: var(--rule); }
#home-desk .home-progress span { background: var(--brass); }
#home-desk .home-note { border: 0; border-left: 2px solid var(--brass); border-radius: 0; padding: 2px 0 2px 12px; background: transparent; }
@media (max-width: 900px) {
  #home-desk .home-main,
  #home-desk .home-top { grid-template-columns: 1fr; }
  #home-desk .home-next { border-left: 0; border-top: 1px solid var(--rule); padding: 24px 0 0; }
}
@media (max-width: 760px) {
  #home-desk { padding: 0 18px 50px; }
  #home-desk .home-hero { padding: 18px 0 22px; }
  #home-desk .home-hero-inner { padding: 0 18px; }
  #home-desk .home-hero h1 { font-size: 36px; }
  #home-desk .home-bar-inner { padding: 0 18px; min-height: 54px; gap: 12px; flex-wrap: wrap; }
  #home-desk .home-nav { gap: 12px; margin-left: auto; }
  #home-desk .home-nav a { font-size: 11px; }
  #home-desk .home-account { border-left: 0; padding-left: 0; gap: 12px; }
  #home-desk .home-account .home-name { max-width: 90px; font-size: 13px; }
  #home-desk .home-main { padding-top: 26px; }
  #home-desk .home-current h2 { font-size: 38px; }
}

/* 2D home constellation: a composition, not a 3D scene. */
#home-desk .home-constellation > header { box-sizing:border-box; padding: 12px 28px 13px; border-bottom: 1px solid rgba(242,230,210,.12); }
#home-desk .home-constellation > header .k { margin:0 0 4px; color:#d6a95f; font:650 11px/1.35 var(--sans); letter-spacing:.16em; text-transform:uppercase; }
#home-desk .home-constellation > header p:last-child { margin:0; color:#a8957d; font:13px/1.45 var(--sans); }
#home-desk .home-sky { position: relative; height: clamp(440px,56vh,610px); overflow: hidden; background: radial-gradient(ellipse at 50% 48%, rgba(73,45,95,.32), transparent 42%), radial-gradient(ellipse at 18% 30%, rgba(130,84,31,.12), transparent 30%), #08060b; }
#home-desk .home-sky:before { content:""; position:absolute; inset:0; background-image: radial-gradient(circle at 12% 18%, rgba(255,235,200,.8) 0 1px, transparent 1.4px), radial-gradient(circle at 82% 24%, rgba(196,180,255,.7) 0 1px, transparent 1.4px), radial-gradient(circle at 27% 74%, rgba(255,214,160,.55) 0 1px, transparent 1.4px), radial-gradient(circle at 68% 79%, rgba(190,220,255,.55) 0 1px, transparent 1.4px); background-size: 190px 170px, 240px 210px, 160px 190px, 280px 230px; opacity:.7; }
#home-desk .home-sky-kicker { position:absolute; left:28px; top:18px; z-index:2; margin:0; color:#9e8b73; font:650 11px/1.4 var(--sans); letter-spacing:.16em; text-transform:uppercase; }
#home-desk .home-sky-lines { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
#home-desk .home-sky-lines ellipse { fill:none; stroke:rgba(226,199,151,.18); stroke-width:.18; vector-effect:non-scaling-stroke; }
#home-desk .home-sky-lines line { stroke:rgba(226,199,151,.2); stroke-width:.16; vector-effect:non-scaling-stroke; }
#home-desk .home-sky-core { position:absolute; left:50%; top:50%; width:7px; height:7px; border-radius:50%; transform:translate(-50%,-50%); background:#f6dfb0; box-shadow:0 0 18px 7px rgba(246,223,176,.28); }
#home-desk .home-sky-star { position:absolute; left:var(--x); top:var(--y); width:var(--size); height:var(--size); transform:translate(-50%,-50%); border-radius:50%; display:block; text-decoration:none; z-index:2; }
#home-desk .home-sky-orb { display:block; width:100%; height:100%; border-radius:50%; background:radial-gradient(circle at 34% 30%, #fff9ea 0 8%, var(--star) 34%, color-mix(in srgb,var(--star) 45%,#09060c) 78%); box-shadow:0 0 12px color-mix(in srgb,var(--star) 42%,transparent),0 0 34px color-mix(in srgb,var(--star) 18%,transparent); transition:transform .18s ease, box-shadow .18s ease; }
#home-desk .home-sky-star:hover .home-sky-orb, #home-desk .home-sky-star:focus-visible .home-sky-orb { transform:scale(1.22); box-shadow:0 0 18px color-mix(in srgb,var(--star) 70%,transparent),0 0 52px color-mix(in srgb,var(--star) 34%,transparent); }
#home-desk .home-sky-star:focus-visible { outline:1px solid #f2d59b; outline-offset:7px; }
#home-desk .home-sky-label { position:absolute; left:50%; bottom:calc(100% + 13px); width:max-content; max-width:230px; transform:translate(-50%,5px); padding:8px 10px; border:1px solid rgba(242,213,155,.24); background:rgba(247,238,223,.96); color:#2a2118; text-align:left; opacity:0; pointer-events:none; transition:opacity .16s ease, transform .16s ease; box-shadow:0 9px 28px rgba(0,0,0,.3); }
#home-desk .home-sky-label strong { display:block; color:#2a2118; font:400 14px/1.2 var(--serif); letter-spacing:-.01em; }
#home-desk .home-sky-label em { display:block; margin-top:4px; color:#7c6b56; font:11px/1.35 var(--sans); font-style:normal; letter-spacing:.03em; }
#home-desk .home-sky-star:hover .home-sky-label, #home-desk .home-sky-star:focus-visible .home-sky-label { opacity:1; transform:translate(-50%,0); }
#home-desk .home-sky-star.label-below .home-sky-label { bottom:auto; top:calc(100% + 13px); transform:translate(-50%,-5px); }
#home-desk .home-sky-star.label-below:hover .home-sky-label, #home-desk .home-sky-star.label-below:focus-visible .home-sky-label { transform:translate(-50%,0); }
#home-desk .home-sky-hud { position:absolute; left:28px; bottom:18px; z-index:2; display:flex; flex-wrap:wrap; gap:16px; color:#a8957d; font:650 11px/1.4 var(--sans); letter-spacing:.1em; text-transform:uppercase; }
#home-desk .home-sky-hud span + span:before { content:"·"; margin-right:16px; color:#5e5142; }
#home-desk .home-sky-empty { display:flex; flex-direction:column; justify-content:center; padding:40px 28px; }
#home-desk .home-sky-empty h2 { margin:0 0 8px; color:#f1e7d5; font:400 32px/1 var(--serif); }
#home-desk .home-sky-empty p { margin:0 0 12px; color:#a8957d; font:13px/1.5 var(--sans); max-width:420px; }
#home-desk .home-sky-empty a { color:#e7c98f; font:650 11px/1.4 var(--sans); letter-spacing:.08em; text-transform:uppercase; text-decoration:none; }
@media(max-width:760px){ #home-desk .home-sky { height:420px; } #home-desk .home-sky-kicker { left:18px; top:14px; } #home-desk .home-sky-hud { left:18px; bottom:14px; gap:10px; } #home-desk .home-sky-hud span + span:before { margin-right:10px; } #home-desk .home-constellation > header { padding-left:18px; padding-right:18px; } #home-desk .home-sky-label { max-width:190px; } }
@media(max-width:520px){#home-desk .home-brand > span:last-child{display:none}#home-desk .home-bar-inner{gap:8px;padding-bottom:0;flex-wrap:wrap}#home-desk .home-nav{gap:9px}#home-desk .home-nav a{font-size:11px;letter-spacing:.08em}#home-desk .home-account{flex-basis:100%;order:3;justify-content:flex-end;gap:14px;border-left:0;border-top:1px solid rgba(242,230,210,.12);padding:0;min-height:40px}}

/* Paper reading desk. This replaces the dark constellation surface entirely. */
html[data-theme] body.home-paper-body #home-desk .home-bar,
html[data-theme] body.home-paper-body #home-desk .home-hero { background: transparent !important; color: var(--ink) !important; }
#home-desk .home-bar { border-bottom: 1px solid var(--rule); }
#home-desk .home-bar-inner { min-height: 58px; }
#home-desk .home-brand { color: var(--ink); }
#home-desk .home-nav a { color: var(--muted); }
#home-desk .home-nav a:hover, #home-desk .home-nav a.is-on { color: var(--ink); }
#home-desk .home-account { border-left-color: var(--rule); }
#home-desk .home-account a { color: var(--muted); }
#home-desk .home-account a:hover { color: var(--ink); }
#home-desk .home-account .home-name { color: var(--ink); }
#home-desk .home-hero { padding: 30px 0 34px; border-bottom: 1px solid var(--rule); }
#home-desk .home-hero .kicker { color: var(--brass); }
#home-desk .home-hero h1 { color: var(--ink); font-size: clamp(42px,5vw,64px); }
#home-desk .home-hero-lede { max-width: 600px; margin: 12px 0 0; color: var(--muted); font: 17px/1.55 var(--serif); }
#home-desk .home-main { grid-template-columns: minmax(0,1.45fr) minmax(260px,.55fr); gap: clamp(34px,5vw,72px); padding: 38px 0 34px; border-bottom: 1px solid var(--rule); }
#home-desk .home-reading { display: grid; grid-template-columns: 178px minmax(0,1fr); gap: 30px; align-items: start; }
#home-desk .home-book { position: relative; display: flex; flex-direction: column; justify-content: space-between; aspect-ratio: 2 / 3; padding: 18px 16px 16px; overflow: hidden; background: linear-gradient(150deg,var(--cover-a),var(--cover-b) 72%); color: var(--cover-ink); text-decoration: none; box-shadow: 0 22px 40px -25px rgba(35,25,20,.55); }
#home-desk .home-book:after { content:""; position:absolute; inset:8px; border:1px solid color-mix(in srgb,var(--cover-ink) 18%,transparent); pointer-events:none; }
#home-desk .home-book-kicker { position:relative; z-index:1; color:color-mix(in srgb,var(--cover-ink) 60%,transparent); font:650 11px/1.3 var(--sans); letter-spacing:.15em; text-transform:uppercase; }
#home-desk .home-book strong { position:relative; z-index:1; color:var(--cover-ink); font:400 19px/1.12 var(--serif); letter-spacing:-.03em; max-height:8.8em; overflow:hidden; }
#home-desk .home-book em { position:relative; z-index:1; color:color-mix(in srgb,var(--cover-ink) 76%,transparent); font:11px/1.3 var(--sans); font-style:normal; }
#home-desk .home-book-mark { position:absolute; right:15px; bottom:12px; color:color-mix(in srgb,var(--cover-ink) 22%,transparent); font:italic 42px/1 var(--serif); }
#home-desk .home-current-copy { min-width:0; }
#home-desk .home-current h2 { margin: 0 0 5px; font-size: clamp(34px,3.8vw,50px); line-height: .98; letter-spacing: -.045em; }
#home-desk .home-current h2 a { color: var(--ink) !important; text-decoration:none; }
#home-desk .home-current h2 a:hover { color: var(--plum) !important; }
#home-desk .home-current-author { margin: 0 0 14px; color: var(--muted); font: 17px/1.35 var(--serif); }
#home-desk .home-current .small { max-width: 48ch; color: var(--muted); font-size: 12px; }
#home-desk .home-progress { margin-top: 20px; }
#home-desk .home-current-foot { align-items: center; margin-top: 18px; }
#home-desk .home-current-foot span { color: var(--faint); font: 11px/1.4 var(--sans); letter-spacing: .04em; }
#home-desk .home-current-foot .pill { display:inline-flex; align-items:center; justify-content:center; white-space:nowrap; padding: 10px 13px; background: var(--ink); border-color: var(--ink); color: var(--paper); font-size: 11px; letter-spacing: .06em; text-decoration:none; }
#home-desk .home-next .pill, #home-desk .home-notes-head a, #home-desk .home-foot a { color: var(--plum); text-decoration:none; }
#home-desk .home-side { display: grid; align-content: start; gap: 30px; }
#home-desk .home-week { padding: 0 0 24px; border-bottom: 1px solid var(--rule); }
#home-desk .home-week-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; margin: 4px 0 15px; }
#home-desk .home-week-grid div { border-right: 1px solid var(--rule); padding-right: 10px; }
#home-desk .home-week-grid div:last-child { border-right: 0; }
#home-desk .home-week-grid strong { display: block; color: var(--ink); font: 400 31px/1 var(--serif); letter-spacing: -.04em; }
#home-desk .home-week-grid span { display: block; margin-top: 5px; color: var(--faint); font: 650 11px/1.3 var(--sans); letter-spacing: .1em; text-transform: uppercase; }
#home-desk .home-momentum { margin: 0 0 8px; color: var(--ink-soft); font: 14px/1.5 var(--serif); }
#home-desk .home-lifetime { margin: 0; color: var(--faint); font: 11px/1.4 var(--sans); }
#home-desk .home-next { border-left: 0; padding-left: 0; }
#home-desk .home-next h2 { font-size: clamp(25px,2.7vw,34px); }
#home-desk .home-next .small { color: var(--muted); }
#home-desk .home-next .pill { margin-top: 10px; }
#home-desk .home-notes { margin: 0; padding: 30px 0 32px; border-bottom: 1px solid var(--rule); }
#home-desk .home-notes-head { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; }
#home-desk .home-notes-head > a { color: var(--plum); font: 650 11px/1.4 var(--sans); letter-spacing: .08em; text-transform: uppercase; text-decoration: none; }
#home-desk .home-notes ul { list-style: none; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 28px; margin: 14px 0 0; padding: 0; }
#home-desk .home-notes li { padding-top: 13px; border-top: 1px solid var(--rule); min-width: 0; }
#home-desk .home-notes blockquote { margin: 0 0 9px; color: var(--ink); font: italic 16px/1.45 var(--serif); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
#home-desk .home-notes li p { margin: 0 0 10px; color: var(--ink-soft); font: 12px/1.5 var(--sans); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
#home-desk .home-notes li span { color: var(--faint); font: 11px/1.35 var(--sans); letter-spacing: .03em; }
#home-desk .home-notes-empty h2 { font-size: clamp(28px,3.4vw,42px); }
#home-desk .home-notes-empty p { max-width: 50ch; }
#home-desk .home-foot { padding-top: 22px; }
#home-desk .home-boost { display: block; margin: 16px 0 14px; padding: 14px 15px; border: 1px solid var(--rule); border-radius: 12px; background: var(--paper-2); color: var(--ink); text-decoration: none; }
#home-desk .home-boost:hover { border-color: var(--plum); }
#home-desk .home-boost-kicker { display: block; margin-bottom: 6px; color: var(--brass); font: 700 11px/1.2 var(--sans); letter-spacing: .15em; text-transform: uppercase; }
#home-desk .home-boost strong { display: block; font: 400 22px/1.05 var(--serif); letter-spacing: -.02em; }
#home-desk .home-boost span:last-child { display: block; margin-top: 6px; color: var(--muted); font: 11px/1.4 var(--sans); }
#home-desk .home-boost:hover strong { color: var(--plum); }
@media(max-width:760px){
  #home-desk .home-hero { padding: 24px 0 26px; }
  #home-desk .home-hero h1 { font-size: 38px; }
  #home-desk .home-hero-lede { font-size: 15px; }
  #home-desk .home-main { grid-template-columns: 1fr; gap: 32px; padding: 28px 0; }
  #home-desk .home-reading { grid-template-columns: 105px minmax(0,1fr); gap: 18px; }
  #home-desk .home-book { padding: 11px 10px 10px; }
  #home-desk .home-book strong { font-size: 13px; }
  #home-desk .home-book em { font-size: 11px; }
  #home-desk .home-book-kicker { font-size: 11px; }
  #home-desk .home-book-mark { font-size: 28px; }
  #home-desk .home-current h2 { font-size: 29px; }
  #home-desk .home-current-author { font-size: 14px; }
  #home-desk .home-current .small { font-size: 11px; }
  #home-desk .home-current-foot { flex-direction: column; align-items: flex-start; gap: 12px; width:100%; }
  #home-desk .home-notes ul { grid-template-columns: 1fr; gap: 18px; }
  #home-desk .home-notes { padding: 24px 0; }
  #home-desk .home-bar-inner { padding: 0 18px; flex-wrap: wrap; gap: 8px; }
  #home-desk .home-nav { gap: 10px; }
  #home-desk .home-nav a { font-size: 11px; }
  #home-desk .home-account { flex-basis: 100%; order: 3; justify-content: flex-end; border-left: 0; border-top: 1px solid var(--rule); padding: 0; min-height: 38px; }
}

/* Reading-room glow-up */
body.home-paper-body main.sheet { padding-top: 0 !important; }
html[data-theme] body.home-paper-body #home-desk .home-bar,
html[data-theme] body.home-paper-body #home-desk .home-hero { background: #0b090e !important; color: #f1e7d5 !important; }
#home-desk .home-bar { background: #0b090e !important; color: #f1e7d5 !important; border-bottom-color: rgba(242,230,210,.14) !important; }
#home-desk .home-bar-inner { min-height: 60px; }
#home-desk .home-brand { color: #f1e7d5 !important; }
#home-desk .home-nav a { color: #bfae93 !important; }
#home-desk .home-nav a:hover, #home-desk .home-nav a.is-on { color: #f1e7d5 !important; }
#home-desk .home-account { border-left-color: rgba(242,230,210,.16) !important; }
#home-desk .home-account a { color: #bfae93 !important; }
#home-desk .home-account .home-name { color: #e7d9c5 !important; }
#home-desk .home-hero { position: relative; overflow: hidden; background: #0b090e !important; color: #f1e7d5 !important; padding: 36px 0 38px; border-bottom: 1px solid rgba(214,169,95,.28); }
#home-desk .home-hero::before { position: absolute; inset: -50% 25% auto -10%; height: 580px; background: radial-gradient(ellipse at 50% 50%, rgba(91,58,110,.38), transparent 62%); content: ""; pointer-events: none; }
#home-desk .home-hero::after { position: absolute; right: 4%; bottom: -0.28em; color: rgba(241,231,213,.053); content: "J"; font: italic clamp(290px,34vw,470px)/1 var(--serif); pointer-events: none; }
#home-desk .home-hero-inner { position: relative; z-index: 1; display: flex; align-items: flex-end; justify-content: space-between; gap: 32px; }
#home-desk .home-hero-copy { max-width: 720px; }
#home-desk .home-hero .kicker { color: #d6a95f !important; font: 700 11px/1.35 var(--sans); letter-spacing: .17em; }
#home-desk .home-hero h1 { color: #f1e7d5 !important; font: 400 clamp(48px,5.3vw,76px)/.92 var(--serif); letter-spacing: -.05em; }
#home-desk .home-hero-lede { max-width: 52ch; margin: 16px 0 0; color: #bfae93; font: 18px/1.55 var(--serif); }
#home-desk .home-hero-side { display: flex; align-items: center; justify-content: flex-end; gap: 24px; flex: 0 0 auto; }
#home-desk .home-hero-aside { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
#home-desk .home-hero-date { position: relative; z-index: 1; margin: 0 0 7px; color: #d6a95f; font: 700 11px/1.4 var(--sans); letter-spacing: .14em; text-align: right; text-transform: uppercase; white-space: nowrap; }
#home-desk .home-hero-tally { margin: 0; color: #bfae93; font: italic 14px/1.4 var(--serif); text-align: right; }
#home-desk .home-hero-cover { position: relative; display: flex; flex-direction: column; justify-content: space-between; flex: 0 0 auto; width: 152px; aspect-ratio: 2 / 3; padding: 15px 13px 13px; overflow: hidden; border: 1px solid rgba(255,255,255,.12); background: linear-gradient(150deg,var(--cover-a),var(--cover-b) 72%); color: var(--cover-ink); text-decoration: none; box-shadow: 0 26px 46px -22px rgba(0,0,0,.8), 0 0 0 1px rgba(241,231,213,.06); transform: rotate(2deg); transition: transform 180ms ease, box-shadow 180ms ease; }
#home-desk .home-hero-cover::after { position: absolute; inset: 7px; border: 1px solid color-mix(in srgb,var(--cover-ink) 18%,transparent); content: ""; pointer-events: none; }
#home-desk .home-hero-cover:hover { transform: rotate(0) translateY(-4px); box-shadow: 0 32px 52px -22px rgba(0,0,0,.9), 0 0 0 1px rgba(241,231,213,.12); }
#home-desk .home-hero-cover-kicker { color: color-mix(in srgb,var(--cover-ink) 58%,transparent); font: 700 11px/1.3 var(--sans); letter-spacing: .13em; text-transform: uppercase; }
#home-desk .home-hero-cover strong { color: var(--cover-ink); font: 400 17px/1.12 var(--serif); letter-spacing: -.025em; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
#home-desk .home-hero-cover em { color: color-mix(in srgb,var(--cover-ink) 74%,transparent); font: 11px/1.3 var(--sans); font-style: normal; }
#home-desk .home-hero-cover-mark { position: absolute; right: 12px; bottom: 10px; color: color-mix(in srgb,var(--cover-ink) 20%,transparent); font: italic 38px/1 var(--serif); }
#home-desk .home-hero-cover-progress { position: absolute; left: 14px; right: 14px; bottom: 11px; height: 2px; overflow: hidden; border-radius: 999px; background: rgba(255,255,255,.18); }
#home-desk .home-hero-cover-progress i { display: block; height: 100%; border-radius: inherit; background: var(--cover-ink); }

#home-desk .cover-art { position: absolute; inset: 0; z-index: 0; display: block; overflow: hidden; pointer-events: none; }
#home-desk .cover-art svg { display: block; width: 100%; height: 100%; }
#home-desk .home-hero-cover-kicker,
#home-desk .home-hero-cover strong,
#home-desk .home-hero-cover em,
#home-desk .home-shelf-kicker,
#home-desk .home-shelf-cover strong,
#home-desk .home-shelf-cover em,
#home-desk .home-book-kicker,
#home-desk .home-book strong,
#home-desk .home-book em,
#home-desk .home-pick > span:not(.cover-art),
#home-desk .home-pick > strong,
#home-desk .home-pick > em { position: relative; z-index: 1; }
#home-desk .home-hero-cover-mark,
#home-desk .home-hero-cover-progress,
#home-desk .home-shelf-mark { z-index: 1; }
#home-desk .home-book,
#home-desk .home-shelf-cover,
#home-desk .home-pick,
#home-desk .home-hero-cover { border-radius: 2px 5px 5px 2px; }
#home-desk .home-hero-cover::before,
#home-desk .home-shelf-cover::before,
#home-desk .home-pick::before,
#home-desk .home-book::before { position: absolute; inset: 0 auto 0 0; z-index: 2; width: 7px; background: linear-gradient(90deg,rgba(0,0,0,.28),rgba(255,255,255,.08) 60%,transparent); content: ""; pointer-events: none; }
#home-desk .home-pick::after,
#home-desk .home-shelf-cover::after { position: absolute; inset: 7px; z-index: 2; border: 1px solid color-mix(in srgb,var(--cover-ink) 18%,transparent); content: ""; pointer-events: none; }

#home-desk .home-main { grid-template-columns: minmax(0,1.12fr) minmax(330px,.58fr); grid-template-areas: "current week" "next week"; align-items: start; gap: clamp(34px,5vw,68px); padding: 36px 0 34px; }
#home-desk .home-main > .home-current { grid-area: current; }
#home-desk .home-main > .home-side { grid-area: week; }
#home-desk .home-main > .home-next { grid-area: next; margin-top: 12px; border-top: 1px solid var(--rule); border-left: 0; padding: 26px 0 0; }
#home-desk .home-card .k { color: var(--brass); font-weight: 700; letter-spacing: .17em; }
#home-desk .home-current h2 { font-size: clamp(34px,4vw,52px); }
#home-desk .home-reading.has-hero-cover { display: block; }
#home-desk .home-empty-copy { max-width: 720px; }
#home-desk .home-empty h2 { max-width: 11ch; margin-bottom: 14px; font-size: clamp(42px,4.7vw,60px); line-height: .93; letter-spacing: -.05em; }
#home-desk .home-empty-copy > p:not(.k):not(.home-picks-label) { max-width: 46ch; margin-bottom: 16px; font: 17px/1.55 var(--serif); }
#home-desk .home-empty .act { display: inline-flex; align-items: center; border-bottom: 1px solid rgba(35,32,25,.28); color: var(--ink); font: 650 11px/1.4 var(--sans); letter-spacing: .05em; text-decoration: none; }
#home-desk .home-empty .act:hover { color: var(--plum); border-color: var(--plum); }
#home-desk .home-picks-label { margin: 30px 0 10px !important; color: var(--brass); font: 700 11px/1.2 var(--sans); letter-spacing: .15em; text-transform: uppercase; }
#home-desk .home-picks { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; max-width: 430px; }
#home-desk .home-pick { position: relative; display: flex; flex-direction: column; justify-content: space-between; aspect-ratio: 2 / 3; padding: 12px 11px; overflow: hidden; border: 1px solid rgba(255,255,255,.08); background: linear-gradient(150deg,var(--cover-a),var(--cover-b) 72%); color: var(--cover-ink); text-decoration: none; box-shadow: 0 12px 24px -17px rgba(35,25,20,.65); transition: transform 160ms ease, box-shadow 160ms ease; }
#home-desk .home-pick:hover { transform: translateY(-3px); box-shadow: 0 18px 28px -17px rgba(35,25,20,.72); }
#home-desk .home-pick span { color: color-mix(in srgb,var(--cover-ink) 58%,transparent); font: 700 11px/1.3 var(--sans); letter-spacing: .13em; text-transform: uppercase; }
#home-desk .home-pick strong { color: var(--cover-ink); font: 400 14px/1.13 var(--serif); letter-spacing: -.025em; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
#home-desk .home-pick em { color: color-mix(in srgb,var(--cover-ink) 74%,transparent); font: 11px/1.25 var(--sans); font-style: normal; }

#home-desk .home-week-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
#home-desk .home-week-head .k { margin-bottom: 0; }
#home-desk .home-week-range { color: var(--faint); font: 650 11px/1.3 var(--sans); letter-spacing: .11em; text-transform: uppercase; }
#home-desk .home-week-hero { display: flex; align-items: center; gap: 18px; margin: 18px 0; }
#home-desk .home-ring { --ring: 0%; position: relative; flex: 0 0 auto; width: 116px; height: 116px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--plum) var(--ring), rgba(35,32,25,.09) 0); }
#home-desk .home-ring::before { position: absolute; inset: 7px; border-radius: 50%; background: var(--paper); content: ""; }
#home-desk .home-ring-inner { position: relative; z-index: 1; display: flex; align-items: baseline; gap: 2px; color: var(--ink); }
#home-desk .home-ring-inner strong { font: 400 36px/1 var(--serif); letter-spacing: -.05em; }
#home-desk .home-ring-inner span { color: var(--muted); font: 400 12px/1 var(--serif); }
#home-desk .home-week-label { display: block; margin-bottom: 4px; color: var(--brass); font: 700 11px/1.2 var(--sans); letter-spacing: .14em; text-transform: uppercase; }
#home-desk .home-week-message .home-momentum { margin: 0; color: var(--ink-soft); font: italic 16px/1.45 var(--serif); }
#home-desk .home-week-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: 12px; margin: 0 0 15px; padding: 12px 0 13px; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
#home-desk .home-week-grid div { display: flex; flex-direction: column; gap: 3px; }
#home-desk .home-week-grid strong { color: var(--ink); font: 400 27px/1 var(--serif); letter-spacing: -.04em; }
#home-desk .home-week-grid span { color: var(--faint); font: 650 11px/1.25 var(--sans); letter-spacing: .12em; text-transform: uppercase; }
#home-desk .home-rhythm { margin: 0 0 16px; }
#home-desk .home-rhythm-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 8px; color: var(--brass); font: 700 11px/1.2 var(--sans); letter-spacing: .14em; text-transform: uppercase; }
#home-desk .home-rhythm-head span:last-child { color: var(--faint); font-weight: 650; letter-spacing: .08em; }
#home-desk .home-rhythm-days { display: grid; grid-template-columns: repeat(7,1fr); gap: 8px; align-items: end; }
#home-desk .home-rhythm-day { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
#home-desk .home-rhythm-track { display: flex; align-items: flex-end; width: 100%; max-width: 26px; height: 34px; overflow: hidden; border-radius: 4px; background: rgba(35,32,25,.055); }
#home-desk .home-rhythm-track i { display: block; width: 100%; border-radius: 3px 3px 0 0; background: var(--plum); }
#home-desk .home-rhythm-day.today .home-rhythm-track { box-shadow: 0 0 0 2px rgba(91,58,110,.16); }
#home-desk .home-rhythm-day em { color: var(--faint); font: 650 11px/1.2 var(--sans); font-style: normal; letter-spacing: .08em; text-transform: uppercase; }
#home-desk .home-rhythm-day.today em { color: var(--plum); font-weight: 800; }
#home-desk .home-week-bars { display: grid; gap: 8px; margin: 0 0 16px; }
#home-desk .home-bar-row { display: grid; grid-template-columns: 74px minmax(0,1fr) 48px; align-items: center; gap: 8px; color: var(--muted); font: 650 11px/1.2 var(--sans); letter-spacing: .08em; text-transform: uppercase; }
#home-desk .home-bar-track { display: block; height: 5px; overflow: hidden; border-radius: 999px; background: rgba(35,32,25,.09); }
#home-desk .home-bar-track i { display: block; height: 100%; border-radius: inherit; background: var(--plum); }
#home-desk .home-bar-row b { color: var(--ink-soft); font: 600 11px/1 var(--sans); letter-spacing: 0; text-align: right; }
#home-desk .home-bar-row small { color: var(--faint); font-size: 11px; font-weight: 500; }

#home-desk .home-shelf { margin: 0; padding: 34px 0 36px; border-bottom: 1px solid var(--rule); }
#home-desk .home-shelf-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
#home-desk .home-shelf-head .k { margin-bottom: 6px; }
#home-desk .home-shelf-head h2 { margin: 0; font: 400 clamp(26px,3vw,38px)/1.02 var(--serif); letter-spacing: -.035em; }
#home-desk .home-shelf-head > a { flex: 0 0 auto; color: var(--plum); font: 650 11px/1.4 var(--sans); letter-spacing: .08em; text-decoration: none; text-transform: uppercase; }
#home-desk .home-shelf-row { display: grid; grid-template-columns: repeat(auto-fill,minmax(150px,176px)); justify-content: start; gap: 24px; margin: 22px 0 0; }
#home-desk .home-shelf-book { display: block; min-width: 0; color: var(--ink); text-decoration: none; }
#home-desk .home-shelf-cover { position: relative; display: flex; flex-direction: column; justify-content: space-between; aspect-ratio: 2 / 3; padding: 14px 12px 12px; overflow: hidden; border: 1px solid rgba(255,255,255,.08); background: linear-gradient(150deg,var(--cover-a),var(--cover-b) 72%); color: var(--cover-ink); box-shadow: 0 16px 28px -22px rgba(35,25,20,.65); transition: transform 180ms ease, box-shadow 180ms ease; }
#home-desk .home-shelf-book:hover .home-shelf-cover { transform: translateY(-3px); box-shadow: 0 22px 32px -21px rgba(35,25,20,.70); }
#home-desk .home-shelf-kicker { color: color-mix(in srgb,var(--cover-ink) 58%,transparent); font: 700 11px/1.3 var(--sans); letter-spacing: .13em; text-transform: uppercase; }
#home-desk .home-shelf-cover strong { color: var(--cover-ink); font: 400 16px/1.12 var(--serif); letter-spacing: -.025em; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
#home-desk .home-shelf-cover em { color: color-mix(in srgb,var(--cover-ink) 74%,transparent); font: 11px/1.3 var(--sans); font-style: normal; }
#home-desk .home-shelf-mark { position: absolute; right: 11px; bottom: 8px; color: color-mix(in srgb,var(--cover-ink) 20%,transparent); font: italic 36px/1 var(--serif); }
#home-desk .home-shelf-meta { display: flex; flex-direction: column; gap: 7px; margin-top: 10px; }
#home-desk .home-shelf-progress { display: block; height: 3px; overflow: hidden; border-radius: 999px; background: rgba(35,32,25,.12); }
#home-desk .home-shelf-progress i { display: block; height: 100%; border-radius: inherit; background: var(--plum); }
#home-desk .home-shelf-meta > span:last-child { color: var(--faint); font: 650 11px/1.3 var(--sans); letter-spacing: .08em; text-transform: uppercase; }
#home-desk .home-shelf-book.current .home-shelf-cover { box-shadow: 0 0 0 2px var(--paper), 0 0 0 4px var(--plum), 0 20px 30px -22px rgba(35,25,20,.7); }

#home-desk .home-boost { position: relative; display: block; overflow: hidden; margin: 16px 0 0; padding: 18px 18px 17px; border: 1px solid rgba(214,169,95,.3); border-radius: 3px; background: linear-gradient(135deg,#1a1120,#3a2148 72%); color: #f1e7d5; text-decoration: none; box-shadow: 0 16px 30px -22px rgba(35,20,40,.8); }
#home-desk .home-boost::before { position: absolute; right: -18px; top: -20px; width: 92px; height: 92px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #f1e7d5, #cdb48e 42%, #8a6b9f 100%); box-shadow: 0 0 0 8px rgba(241,231,213,.04), 0 0 38px rgba(214,169,95,.18); content: ""; opacity: .85; }
#home-desk .home-boost::after { position: absolute; right: 36px; top: 34px; width: 4px; height: 4px; border-radius: 50%; background: #f1e7d5; box-shadow: 24px 26px 0 -1px #d6a95f, -24px 48px 0 -1px #d6a95f, 60px 70px 0 -2px #d6a95f; content: ""; opacity: .75; }
#home-desk .home-boost > * { position: relative; z-index: 1; }
#home-desk .home-boost-kicker { display: block; margin-bottom: 10px; color: #d6a95f; font: 700 11px/1.2 var(--sans); letter-spacing: .16em; text-transform: uppercase; }
#home-desk .home-boost strong { display: block; max-width: 210px; color: #f1e7d5; font: 400 27px/1.02 var(--serif); letter-spacing: -.035em; }
#home-desk .home-boost-sub { display: block; margin-top: 8px; color: #bfae93; font: 11px/1.4 var(--sans); }
#home-desk .home-boost-cta { display: inline-flex; align-items: center; gap: 5px; margin-top: 14px; padding-bottom: 3px; border-bottom: 1px solid rgba(241,231,213,.36); color: #f1e7d5; font: 700 11px/1.3 var(--sans); letter-spacing: .12em; text-transform: uppercase; }
#home-desk .home-boost:hover { border-color: #d6a95f; }
#home-desk .home-boost:hover .home-boost-cta { color: #d6a95f; border-color: #d6a95f; }

#home-desk .home-notes { padding: 32px 0 34px; }
#home-desk .home-notes ul { gap: 22px; }
#home-desk .home-notes li { position: relative; padding-top: 18px; }
#home-desk .home-notes li::before { position: absolute; right: 0; top: 12px; color: rgba(91,58,110,.14); content: "“"; font: italic 44px/1 var(--serif); }
#home-desk .home-notes blockquote { font-size: 17px; line-height: 1.45; }

#home-desk .home-book { transition: transform 180ms ease, box-shadow 180ms ease; }
#home-desk .home-book:hover { transform: translateY(-4px) rotate(-.4deg); box-shadow: 0 28px 46px -25px rgba(35,25,20,.60); }

@keyframes home-rise {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}
#home-desk .home-hero-copy, #home-desk .home-main, #home-desk .home-notes { animation: home-rise 520ms cubic-bezier(.2,.7,.2,1) both; }
#home-desk .home-main { animation-delay: 70ms; }
#home-desk .home-notes { animation-delay: 130ms; }
#home-desk .home-hero::after { animation: home-rise 700ms 120ms cubic-bezier(.2,.7,.2,1) both; }
@media (prefers-reduced-motion: reduce) {
  #home-desk .home-hero-copy, #home-desk .home-main, #home-desk .home-notes, #home-desk .home-hero::after { animation: none; }
  #home-desk .home-book { transition: none; }
}

@media (max-width: 760px) {
  #home-desk .home-bar-inner { padding: 0 18px; flex-wrap: wrap; gap: 8px; }
  #home-desk .home-nav { gap: 10px; flex-wrap: wrap; }
  #home-desk .home-hero { padding: 28px 0 30px; }
  #home-desk .home-hero-inner { display: block; }
  #home-desk .home-hero h1 { font-size: 48px; }
  #home-desk .home-hero-date { margin-top: 14px; text-align: left; }
  #home-desk .home-hero-side { align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 20px; }
  #home-desk .home-hero-aside { align-items: flex-start; margin-top: 14px; }
  #home-desk .home-hero-date { margin-top: 0; }
  #home-desk .home-hero-tally { text-align: left; }
  #home-desk .home-hero-cover { width: 104px; padding: 10px 9px 10px; }
  #home-desk .home-hero-cover strong { font-size: 12px; }
  #home-desk .home-hero-cover em { font-size: 11px; }
  #home-desk .home-hero-cover-mark { font-size: 26px; right: 8px; bottom: 7px; }
  #home-desk .home-hero-cover-progress { left: 9px; right: 9px; bottom: 8px; }
  #home-desk .home-hero::after { right: -40px; }
  #home-desk .home-main { grid-template-columns: 1fr; grid-template-areas: "current" "week" "next"; gap: 32px; padding: 26px 0; }
  #home-desk .home-main > .home-next { margin-top: 0; padding-top: 22px; }
  #home-desk .home-empty h2 { font-size: 40px; }
  #home-desk .home-picks { gap: 8px; }
  #home-desk .home-pick { padding: 8px 7px; }
  #home-desk .home-pick strong { font-size: 11px; }
  #home-desk .home-ring { width: 102px; height: 102px; }
  #home-desk .home-ring-inner strong { font-size: 31px; }
  #home-desk .home-week-hero { gap: 14px; }
  #home-desk .home-shelf { padding: 28px 0; }
  #home-desk .home-shelf-head { align-items: flex-start; flex-direction: column; gap: 8px; }
  #home-desk .home-shelf-row { display: flex; gap: 14px; margin: 18px -4px 0; padding: 4px 4px 12px; overflow-x: auto; scroll-snap-type: x proximity; }
  #home-desk .home-shelf-book { flex: 0 0 132px; scroll-snap-align: start; }
  #home-desk .home-shelf-cover strong { font-size: 13px; }
  #home-desk .home-notes ul { grid-template-columns: 1fr; gap: 18px; }
  #home-desk .home-notes { padding: 24px 0; }
  #home-desk .home-account { flex-basis: 100%; order: 3; justify-content: flex-end; border-left: 0; border-top: 1px solid rgba(242,230,210,.15); padding: 0; min-height: 38px; }
}

`;
