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
html[data-theme] body.home-paper-body > .brand-bar { display: none !important; }
html[data-theme] body.home-paper-body .home-bar { background: #0b090e !important; }
html[data-theme] body.home-paper-body .home-hero { background: #0b090e !important; }
html[data-theme] body.home-paper-body .masthead a,
html[data-theme] body.home-paper-body .masthead button { color: var(--ink) !important; }
html[data-theme] body.home-paper-body .masthead nav a { color: var(--muted) !important; }
html[data-theme] body.home-paper-body .masthead nav a:hover,
html[data-theme] body.home-paper-body .masthead nav a[aria-current="page"] { color: var(--ink) !important; }
html[data-theme] body.home-paper-body .brand-word,\nhtml[data-theme] body.home-paper-body .brand-dot { color: var(--ink) !important; }\nhtml[data-theme] body.home-paper-body .footer { border-color: var(--rule); color: var(--muted); }
html[data-theme] body.home-paper-body .footer-legal { color: var(--faint); }

#home-desk { max-width: 1120px; margin: 0 auto; padding: 0 28px 70px; }
#home-desk .home-bar,
#home-desk .home-hero { position: relative; left: 50%; transform: translateX(-50%); width: 100vw; margin: 0; }
#home-desk .home-bar { background: #0b090e; color: #f1e7d5; border-bottom: 1px solid rgba(242,230,210,.14); }
#home-desk .home-bar-inner { width: min(1180px, 100%); margin: 0 auto; padding: 0 28px; min-height: 56px; display: flex; align-items: center; gap: clamp(18px,3vw,44px); }
#home-desk .home-brand { display: inline-flex; align-items: center; gap: 9px; color: #f1e7d5; font: 600 17px/1 var(--sans); letter-spacing: -.02em; text-decoration: none; }
#home-desk .home-brand-mark { width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center; background: linear-gradient(145deg,#7b5591,#4d2d61); color: #f8f1e6; font: italic 14px/1 var(--serif); }
#home-desk .home-brand-dot { color: #d6a95f; }
#home-desk .home-nav { display: flex; align-items: center; gap: clamp(14px,2vw,26px); margin-left: auto; }
#home-desk .home-nav a { display: inline-flex; align-items: center; min-height: 44px; color: #bfae93; font: 650 9px/1.3 var(--sans); letter-spacing: .13em; text-transform: uppercase; text-decoration: none; }
#home-desk .home-nav a:hover, #home-desk .home-nav a.is-on { color: #f1e7d5; }
#home-desk .home-account { display: flex; align-items: center; gap: 15px; padding-left: clamp(14px,2vw,24px); border-left: 1px solid rgba(242,230,210,.16); }
#home-desk .home-account a { display: inline-flex; align-items: center; min-height: 44px; color: #bfae93; font: 650 9px/1.3 var(--sans); letter-spacing: .07em; text-decoration: none; }
#home-desk .home-account a:hover { color: #f1e7d5; }
#home-desk .home-account .home-name { color: #e7d9c5; font: 400 15px/1.2 var(--serif); letter-spacing: 0; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#home-desk .home-hero { background: #0b090e; color: #f1e7d5; padding: 24px 28px 28px; }
#home-desk .home-hero-inner { width: min(1180px, 100%); margin: 0 auto; }
#home-desk .home-hero .kicker { margin: 0 0 7px; color: #9e8b73; font: 650 9px/1.35 var(--sans); letter-spacing: .16em; text-transform: uppercase; }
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
#home-desk .home-current h2 a { color: var(--ink) !important; }
#home-desk .home-current h2 a:hover { color: var(--plum) !important; }
#home-desk .home-hero-links .pill { background: transparent !important; color: var(--ink) !important; border: 1px solid var(--rule-strong) !important; }
#home-desk .home-current-author { font-size: 17px; margin: 0 0 15px; }
#home-desk .home-current .small { font-size: 12px; color: var(--muted); }
#home-desk .home-current-foot { margin-top: 16px; }
#home-desk .home-current-foot span { color: var(--faint); }
#home-desk .home-current-foot .pill { background: var(--ink); color: var(--paper); border-color: var(--ink); padding: 11px 13px; font-size: 10px; letter-spacing: .06em; }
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
#home-desk .home-constellation-open { flex: 0 0 auto; border: 1px solid rgba(239,229,214,.4); color: #efe5d6; background: transparent; padding: 9px 12px; font: 650 9px/1.3 var(--sans); letter-spacing: .12em; text-transform: uppercase; cursor: pointer; }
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
  #home-desk .home-hero { padding: 18px 18px 22px; }
  #home-desk .home-hero h1 { font-size: 36px; }
  #home-desk .home-bar-inner { padding: 0 18px; min-height: 54px; gap: 12px; flex-wrap: wrap; }
  #home-desk .home-nav { gap: 12px; margin-left: auto; }
  #home-desk .home-nav a { font-size: 8px; }
  #home-desk .home-account { border-left: 0; padding-left: 0; gap: 12px; }
  #home-desk .home-account .home-name { max-width: 90px; font-size: 13px; }
  #home-desk .home-main { padding-top: 26px; }
  #home-desk .home-current h2 { font-size: 38px; }
}

`;
