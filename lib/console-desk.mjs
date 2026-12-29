// Scoped console desk styles, loaded after /theme.css by consoleView.
// The club lead's desk is deliberately paper-warm: soft folio cards, plum ink,
// brass light, and a dark plum ticket for the Club code.

export const CONSOLE_DESK_CSS = String.raw`
/* ---------- page canvas ---------- */
html:has(#console-desk) { background: #efe6d7 !important; }
html[data-theme] body:has(#console-desk) {
  --paper: #f3ebdc;
  --paper-2: #fffaf1;
  --ink: #221b15;
  --ink-soft: #40362c;
  --muted: #6b6053;
  --faint: #6f6658;
  --rule: rgba(43, 33, 21, .13);
  --rule-strong: rgba(43, 33, 21, .24);
  --brass: #855925;
  --brass-light: #d8b784;
  --plum: #4b2d61;
  --plum-deep: #342043;
  --good: #2f6b4a;
  --bad: #8d2f2a;
  background:
    radial-gradient(1000px 620px at 8% -8%, rgba(176, 129, 60, .16), transparent 60%),
    radial-gradient(900px 580px at 97% 0%, rgba(106, 74, 137, .10), transparent 60%),
    linear-gradient(180deg, #f5eee1 0%, #f0e7d8 60%, #ede3d2 100%) !important;
  color: var(--ink) !important;
  color-scheme: light;
}
html[data-theme] body:has(#console-desk) .sheet { max-width: 1240px; padding: 0 32px 46px; }
html[data-theme] body:has(#console-desk) .doorfoot {
  margin-top: 42px;
  padding: 0 32px 34px;
  border-top: 1px solid var(--rule);
  background: transparent !important;
  color: var(--muted) !important;
}
html[data-theme] body:has(#console-desk) .doorfoot-inner { max-width: 1176px; margin: 0 auto; padding-top: 22px; }
html[data-theme] body:has(#console-desk) .doorfoot a { color: var(--muted) !important; }
html[data-theme] body:has(#console-desk) .doorfoot a:hover { color: var(--ink) !important; }
html[data-theme] body:has(#console-desk) .doorfoot-legal { max-width: 1176px; margin: 16px auto 0; color: var(--muted) !important; font-size: 11px; }
html[data-theme] body:has(#console-desk) .doorfoot .foot-mark { color: rgba(34, 27, 21, .36) !important; }

#console-desk {
  --console-serif: "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif;
  --console-sans: "Avenir Next", Avenir, "Segoe UI", system-ui, -apple-system, sans-serif;
  --console-card: #fffaf1;
  --console-card-strong: #fffdf8;
  --console-shadow: 0 24px 56px -38px rgba(56, 34, 22, .48), 0 1px 0 rgba(255, 255, 255, .7) inset;
  max-width: 1176px;
  margin: 0 auto;
  padding: 0 0 56px;
  color: var(--ink);
  font-family: var(--console-sans);
  -webkit-font-smoothing: antialiased;
  overflow-wrap: anywhere;
}
#console-desk *, #console-desk *::before, #console-desk *::after { box-sizing: border-box; }
#console-desk a { color: inherit; }
#console-desk input::placeholder { color: var(--faint); opacity: 1; }
#console-desk [hidden] { display: none !important; }
#console-desk h1, #console-desk h2, #console-desk h3 { color: var(--ink); }
#console-desk .k,
#console-desk .kicker {
  margin: 0 0 9px;
  color: var(--brass);
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: .17em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}
#console-desk .small { color: var(--muted); font-family: var(--console-sans); font-size: 12.5px; line-height: 1.55; }
#console-desk :focus-visible { outline: 2px solid var(--plum); outline-offset: 3px; }
#console-desk .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

/* ---------- masthead and sticky desk bar ---------- */
#console-desk .console-masthead { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 4px 14px; }
#console-desk .console-masthead .brand-bar { display: inline-flex; align-items: center; gap: 10px; width: fit-content; margin: 0; color: var(--ink) !important; text-decoration: none; }
#console-desk .console-masthead .brand-bar svg { width: 34px; height: 34px; display: block; border-radius: 10px; box-shadow: 0 10px 18px -12px rgba(75, 45, 97, .7); }
#console-desk .console-masthead .brand-word { color: var(--ink) !important; font-family: var(--console-serif); font-size: 24px; letter-spacing: -.035em; }
#console-desk .console-masthead .brand-dot { color: var(--brass) !important; }
#console-desk .console-masthead-tag { display: inline-flex; align-items: center; gap: 8px; color: var(--muted); font-family: var(--console-sans); font-size: 11px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; }
#console-desk .console-masthead-tag::before { content: "✦"; color: var(--brass); font-size: 12px; letter-spacing: 0; }
#console-desk .console-masthead-side { display: inline-flex; align-items: center; justify-content: flex-end; gap: 14px; min-width: 0; }
#console-desk .console-masthead-tools { display: inline-flex; align-items: center; min-width: 0; }
#console-desk .console-masthead-tools .notif-wrap { margin-left: 0; }
#console-desk .console-masthead-tools .notif-bell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 6px 13px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  background: rgba(255, 253, 248, .74) !important;
  color: var(--muted) !important;
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: .14em;
  text-transform: uppercase;
  box-shadow: 0 1px 0 rgba(52, 33, 21, .04);
  cursor: pointer;
  transition: color .16s, border-color .16s, background .16s;
}
#console-desk .console-masthead-tools .notif-bell:hover { color: var(--ink) !important; border-color: var(--plum); background: #fffdf8 !important; }
#console-desk .console-masthead-tools .notif-count { min-width: 17px; height: 17px; margin-left: 0; padding: 0 4px; border-radius: 999px; background: var(--brass); color: #fff8ed; font-family: var(--console-sans); font-size: 11px; font-weight: 700; line-height: 1; letter-spacing: 0; }
#console-desk .notif-panel { width: min(420px, calc(100vw - 24px)); border-radius: 18px; border-color: var(--rule) !important; font-family: var(--console-sans); box-shadow: 0 26px 56px -28px rgba(40, 28, 18, .55); }
#console-desk .notif-head { flex-wrap: wrap; row-gap: 8px; background: #fffdf8 !important; border-bottom-color: var(--rule) !important; }
#console-desk .notif-head-left { flex: 1 1 auto; min-width: 0; white-space: nowrap; }
#console-desk .notif-actions { flex-wrap: wrap; justify-content: flex-end; gap: 8px 12px; margin-left: auto; }
#console-desk .notif-title { color: var(--ink) !important; }
#console-desk .notif-title,
#console-desk .notif-markall { white-space: nowrap; }
#console-desk .notif-sub,
#console-desk .notif-meta,
#console-desk .notif-foot { color: var(--faint) !important; }
#console-desk .notif-sub { white-space: nowrap; }
#console-desk .notif-close { color: var(--muted) !important; }
#console-desk .notif-close:hover { color: var(--ink) !important; }
#console-desk .notif-item { border-top-color: var(--rule) !important; }
#console-desk .notif-item:hover { background: #f7eedf !important; }

#console-desk .console-desk-bar {
  position: sticky;
  top: 12px;
  z-index: 40;
  margin: 0 0 24px;
  padding: 13px 16px 9px;
  border: 1px solid var(--rule);
  border-radius: 22px;
  background: rgba(255, 250, 241, .9);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  box-shadow: 0 20px 44px -34px rgba(52, 33, 21, .45), inset 0 1px 0 rgba(255, 255, 255, .75);
}
#console-desk .console-club-tabs { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0 0 9px; padding: 0 0 11px; border-bottom: 1px solid var(--rule); overflow: visible; }
#console-desk .console-club-label { margin-right: 4px; color: var(--faint); font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .17em; text-transform: uppercase; }
#console-desk .club-tab {
  display: inline-flex;
  align-items: flex-start;
  max-width: 100%;
  padding: 7px 13px;
  border: 1px solid var(--rule);
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: .08em;
  text-decoration: none;
  text-transform: uppercase;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
  transition: color .16s, background .16s, border-color .16s, transform .16s;
}
#console-desk .club-tab:hover { color: var(--ink); border-color: var(--rule-strong); background: rgba(255, 253, 248, .8); }
#console-desk .club-tab.is-active {
  background: linear-gradient(135deg, #342043 0%, #5a3573 100%);
  color: #fff8ed;
  border-color: transparent;
  box-shadow: 0 10px 18px -13px rgba(53, 32, 67, .85);
}
#console-desk .club-tab.is-active::before { content: ""; width: 5px; height: 5px; margin-right: 7px; border-radius: 50%; background: #e3c484; box-shadow: 0 0 0 3px rgba(227, 196, 132, .16); }
#console-desk .console-tabs { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; border: 0; border-radius: 0; background: transparent !important; box-shadow: none !important; overflow: visible !important; }
#console-desk .console-tabs a,
#console-desk .console-tabs summary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 11px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent !important;
  color: var(--muted) !important;
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: .11em;
  text-decoration: none;
  text-transform: uppercase;
  cursor: pointer;
  list-style: none;
  transition: color .16s, background .16s, border-color .16s;
}
#console-desk .console-tabs summary::-webkit-details-marker { display: none; }
#console-desk .console-tabs a:hover,
#console-desk .console-tabs summary:hover { color: var(--ink) !important; background: rgba(255, 253, 248, .7) !important; }
#console-desk .console-tabs a.on {
  color: var(--ink) !important;
  background: #f0e1c9 !important;
  border-color: rgba(148, 102, 42, .22);
  border-bottom: 1px solid rgba(148, 102, 42, .22) !important;
  padding-bottom: 7px;
}
#console-desk .console-tab-spacer { margin-left: auto; }
#console-desk .console-manage { position: relative; }
#console-desk .console-manage > summary { border-color: var(--rule); }
#console-desk .console-manage-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 12px);
  z-index: 60;
  width: min(340px, calc(100vw - 48px));
  padding: 18px;
  border: 1px solid var(--rule);
  border-radius: 20px;
  background: var(--console-card-strong);
  box-shadow: 0 30px 60px -28px rgba(52, 33, 21, .5);
}
#console-desk .console-manage-menu .new-group-form {
  position: static;
  right: auto;
  top: auto;
  z-index: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: auto;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}
#console-desk .console-manage-menu .new-group-form + .new-group-form { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--rule); }
#console-desk .console-manage-menu .new-group-form label { display: block; margin: 0 0 9px; }
#console-desk .console-manage-menu .new-group-form span { display: block; margin-bottom: 6px; color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; }
#console-desk .console-manage-menu input { width: 100%; padding: 10px 12px; border: 1px solid var(--rule-strong); border-radius: 11px; background: #fffdf8; color: var(--ink); font-family: var(--console-sans); font-size: 13px; line-height: 1.4; }
#console-desk .console-manage-menu button.act { align-self: flex-start; border: 0; border-radius: 999px; padding: 9px 14px; background: linear-gradient(135deg, #342043, #5a3573); color: #fff8ed; font-family: var(--console-sans); font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; cursor: pointer; }
#console-desk .console-manage-menu button.act.danger { background: #8d2f2a; }

/* ---------- shared buttons, flashes ---------- */
#console-desk .console-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: linear-gradient(135deg, #342043 0%, #5a3573 100%);
  color: #fff8ed !important;
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: .12em;
  text-decoration: none;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: 0 14px 24px -18px rgba(53, 32, 67, .9), inset 0 1px 0 rgba(255, 255, 255, .14);
  transition: transform .16s, filter .16s, box-shadow .16s;
}
#console-desk .console-primary:hover { transform: translateY(-1px); filter: brightness(1.06); box-shadow: 0 18px 26px -18px rgba(53, 32, 67, .95); }
#console-desk .console-secondary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 0 4px;
  border-bottom: 1px solid rgba(75, 45, 97, .28);
  color: var(--plum) !important;
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: .1em;
  text-decoration: none;
  text-transform: uppercase;
  transition: color .16s, border-color .16s;
}
#console-desk .console-secondary:hover { color: var(--ink) !important; border-color: var(--ink); }
#console-desk .console-flash { margin: 0 0 18px; padding: 12px 16px; border: 1px solid #cfe0d1; border-radius: 14px; background: #f1f8f0; color: #29583e; font-family: var(--console-sans); font-size: 13px; line-height: 1.5; }
#console-desk .console-flash.bad { border-color: #e4c3be; background: #fdf3f1; color: var(--bad); }
#console-desk .console-actions-row { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 18px; margin-top: 20px; }
#console-desk .console-actions-row > a:not(.console-primary):not(.console-secondary) {
  display: inline-flex;
  align-items: center;
  padding: 7px 12px;
  border: 1px solid var(--rule);
  border-radius: 999px;
  background: rgba(255, 250, 241, .55);
  color: var(--muted) !important;
  font-family: var(--console-sans);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: .1em;
  text-decoration: none;
  text-transform: uppercase;
  transition: color .16s, border-color .16s, background .16s;
}
#console-desk .console-actions-row > a:not(.console-primary):not(.console-secondary):hover { color: var(--plum) !important; border-color: rgba(75, 45, 97, .35); background: #fffdf8; }

/* ---------- empty welcome ---------- */
#console-desk .console-empty { margin: 8px 0 22px; }
#console-desk .console-welcome {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(260px, .72fr);
  gap: clamp(28px, 5vw, 64px);
  align-items: center;
  min-height: 530px;
  padding: clamp(36px, 5.5vw, 66px) clamp(28px, 5vw, 64px);
  border: 1px solid var(--rule);
  border-radius: 32px;
  background: linear-gradient(135deg, #fffdf8 0%, #fbf1e2 58%, #f2e0c5 100%);
  box-shadow: var(--console-shadow);
}
#console-desk .console-welcome::before,
#console-desk .console-ready::before {
  content: "";
  position: absolute;
  z-index: 0;
  width: 420px;
  height: 420px;
  right: -130px;
  top: -160px;
  border: 1px solid rgba(148, 102, 42, .18);
  border-radius: 50%;
  box-shadow: 0 0 0 34px rgba(148, 102, 42, .045), 0 0 0 72px rgba(75, 45, 97, .035);
  pointer-events: none;
}
#console-desk .console-welcome > *,
#console-desk .console-ready > * { position: relative; z-index: 1; min-width: 0; }
#console-desk .console-welcome .kicker,
#console-desk .console-ready .kicker { margin: 0 0 14px; color: var(--brass); overflow-wrap: anywhere; }
#console-desk .console-empty h1 {
  margin: 0 0 18px;
  color: #2b1b32;
  font-family: var(--console-serif);
  font-size: clamp(52px, 6.5vw, 86px);
  font-weight: 400;
  line-height: .9;
  letter-spacing: -.055em;
  text-wrap: balance;
}
#console-desk .console-empty p { max-width: 545px; margin: 0; color: var(--ink-soft); font-family: var(--console-serif); font-size: 17px; line-height: 1.6; }
#console-desk .console-welcome-copy .console-flash { margin-top: 18px; }
#console-desk .console-first-form { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 10px; max-width: 560px; margin-top: 28px; }
#console-desk .console-first-form label { flex: 1 1 260px; display: flex; flex-direction: column; gap: 7px; margin: 0; }
#console-desk .console-first-form label span { color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .14em; text-transform: uppercase; }
#console-desk .console-first-form input { width: 100%; padding: 14px 16px; border: 1px solid var(--rule-strong); border-radius: 14px; background: #fffdf8; color: var(--ink); font-family: var(--console-serif); font-size: 16px; line-height: 1.35; box-shadow: inset 0 1px 2px rgba(52, 33, 21, .04); }
#console-desk .console-first-form input:focus { outline: none; border-color: var(--plum); box-shadow: 0 0 0 3px rgba(75, 45, 97, .12); }
#console-desk .console-first-form button { border: 0; border-radius: 999px; padding: 15px 22px; background: linear-gradient(135deg, #342043 0%, #5a3573 100%); color: #fff8ed; font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .11em; text-transform: uppercase; cursor: pointer; white-space: nowrap; box-shadow: 0 14px 24px -18px rgba(53, 32, 67, .9); transition: transform .16s, filter .16s; }
#console-desk .console-first-form button:hover { transform: translateY(-1px); filter: brightness(1.06); }
#console-desk .console-welcome-art { display: flex; align-items: center; justify-content: center; min-height: 300px; }
#console-desk .console-welcome-art svg { display: block; width: min(100%, 330px); height: auto; filter: drop-shadow(0 24px 28px rgba(53, 32, 67, .14)); }
#console-desk .console-ready {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(260px, .68fr);
  gap: clamp(26px, 4vw, 58px);
  align-items: center;
  margin: 0 0 22px;
  padding: clamp(32px, 5vw, 56px);
  border: 1px solid var(--rule);
  border-radius: 30px;
  background: linear-gradient(135deg, #fffdf8 0%, #fbf1e2 60%, #f3e3cc 100%);
  box-shadow: var(--console-shadow);
}
#console-desk .console-ready .console-code { max-width: 360px; }
#console-desk .console-empty-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; margin-top: 24px; }

/* ---------- club code ticket ---------- */
#console-desk .console-code {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  width: 100%;
  padding: 24px 26px 22px;
  border: 1px solid rgba(255, 255, 255, .1);
  border-radius: 22px;
  background: linear-gradient(145deg, #2f1c40 0%, #472959 55%, #5b3872 100%);
  color: #fff8ec;
  text-align: left;
  box-shadow: 0 24px 36px -26px rgba(35, 19, 46, .85), inset 0 1px 0 rgba(255, 255, 255, .14);
}
#console-desk .console-code::before { content: ""; position: absolute; width: 190px; height: 190px; right: -58px; top: -84px; border: 1px solid rgba(235, 204, 147, .28); border-radius: 50%; box-shadow: 0 0 0 24px rgba(235, 204, 147, .06), 0 0 0 52px rgba(235, 204, 147, .035); }
#console-desk .console-code > * { position: relative; z-index: 1; }
#console-desk .console-code span { color: #e4c58e; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .17em; text-transform: uppercase; }
#console-desk .console-code strong { margin-top: 6px; color: #fff8ec; font-family: var(--console-sans); font-size: clamp(26px, 2.7vw, 34px); font-weight: 700; line-height: 1.1; letter-spacing: .18em; }
#console-desk .console-code a { display: inline-block; margin-top: 11px; padding-bottom: 2px; border-bottom: 1px solid rgba(240, 216, 171, .35); color: #f0d8ab; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .09em; text-decoration: none; text-transform: uppercase; }
#console-desk .console-code a:hover { color: #fff8ec; border-color: #fff8ec; }

/* ---------- today hero ---------- */
#console-desk .console-hero {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(230px, 290px);
  gap: clamp(24px, 4vw, 56px);
  align-items: center;
  margin: 0 0 22px;
  padding: clamp(30px, 4.4vw, 54px);
  border: 1px solid var(--rule);
  border-radius: 30px;
  background: linear-gradient(135deg, #fffdf8 0%, #fbf2e4 55%, #f4e4cd 100%);
  box-shadow: var(--console-shadow);
}
#console-desk .console-hero::before { content: ""; position: absolute; inset: auto -80px -110px auto; width: 300px; height: 300px; border-radius: 50%; background: radial-gradient(circle, rgba(176, 129, 60, .18), transparent 68%); pointer-events: none; }
#console-desk .console-hero::after { content: ""; position: absolute; width: 380px; height: 380px; right: -110px; top: -150px; border: 1px solid rgba(148, 102, 42, .17); border-radius: 50%; box-shadow: 0 0 0 26px rgba(148, 102, 42, .04), 0 0 0 58px rgba(75, 45, 97, .03); pointer-events: none; }
#console-desk .console-hero > * { position: relative; z-index: 1; min-width: 0; }
#console-desk .console-hero .kicker { display: flex; align-items: center; gap: 9px; min-width: 0; margin: 0 0 14px; color: var(--brass); overflow-wrap: anywhere; }
#console-desk .console-hero .kicker::before { content: ""; width: 18px; height: 1px; background: var(--brass); }
#console-desk .console-hero h1 { margin: 0 0 16px; color: #2b1b32; font-family: var(--console-serif); font-size: clamp(44px, 5.2vw, 70px); font-weight: 400; line-height: .94; letter-spacing: -.052em; text-wrap: balance; }
#console-desk .console-hero .lede { max-width: 590px; margin: 0; color: var(--ink-soft); font-family: var(--console-serif); font-size: 17px; line-height: 1.58; }
#console-desk .console-hero .console-actions-row { margin-top: 22px; }
#console-desk .console-hero-side { display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 14px; min-width: 0; }

/* ---------- club pulse and rhythm ---------- */
#console-desk .console-pulse { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(300px, .75fr); gap: 22px; align-items: stretch; margin: 0 0 22px; }
#console-desk .console-pulse > div:first-child { min-width: 0; padding: 4px 2px; }
#console-desk .console-pulse .k { margin: 0 0 9px; color: var(--brass); }
#console-desk .console-pulse h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(28px, 3vw, 38px); font-weight: 400; line-height: 1.04; letter-spacing: -.035em; }
#console-desk .console-pulse p { margin: 8px 0 0; color: var(--muted); font-family: var(--console-sans); font-size: 12.5px; line-height: 1.55; }
#console-desk .console-pulse > div:first-child > .pulse-facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 18px; }
#console-desk .console-pulse > div:first-child > .pulse-facts > span { display: flex; flex-direction: column; min-width: 0; padding: 14px 15px 13px; border: 1px solid var(--rule); border-top: 3px solid rgba(75, 45, 97, .32); border-radius: 16px; background: var(--console-card); color: var(--muted); font-family: var(--console-sans); font-size: 11px; line-height: 1.35; letter-spacing: .04em; box-shadow: 0 12px 28px -26px rgba(52, 33, 21, .5); }
#console-desk .console-pulse > div:first-child > .pulse-facts > span:nth-child(2) { border-top-color: rgba(176, 129, 60, .62); }
#console-desk .console-pulse > div:first-child > .pulse-facts > span:nth-child(3) { border-top-color: rgba(178, 93, 99, .55); }
#console-desk .console-pulse > div:first-child > .pulse-facts > span:nth-child(4) { border-top-color: rgba(79, 122, 97, .55); }
#console-desk .console-pulse > div:first-child > .pulse-facts strong { order: -1; margin-bottom: 5px; color: var(--ink); font-family: var(--console-serif); font-size: 32px; font-weight: 400; line-height: 1; letter-spacing: -.035em; }
#console-desk .console-habit { position: relative; overflow: hidden; padding: 24px 26px; border: 1px solid rgba(255, 255, 255, .08); border-radius: 24px; background: linear-gradient(145deg, #33203f 0%, #472a5c 55%, #5a3871 100%); color: #fff8ec; box-shadow: 0 24px 40px -28px rgba(43, 24, 56, .9), inset 0 1px 0 rgba(255, 255, 255, .12); }
#console-desk .console-habit::before { content: ""; position: absolute; width: 170px; height: 170px; right: -56px; top: -70px; border: 1px solid rgba(236, 205, 150, .26); border-radius: 50%; box-shadow: 0 0 0 22px rgba(236, 205, 150, .06), 0 0 0 48px rgba(236, 205, 150, .035); }
#console-desk .console-habit > * { position: relative; z-index: 1; }
#console-desk .console-habit .k { margin: 0 0 9px; color: #e6c78f; }
#console-desk .console-habit p { margin: 7px 0 0; color: rgba(255, 248, 236, .72); font-family: var(--console-sans); font-size: 12px; line-height: 1.55; }
#console-desk .console-habit .pulse-facts { display: flex; flex-wrap: wrap; gap: 10px 22px; margin-top: 14px; }
#console-desk .console-habit .pulse-facts span { color: rgba(255, 248, 236, .64); font-family: var(--console-sans); font-size: 11px; line-height: 1.35; letter-spacing: .04em; }
#console-desk .console-habit .pulse-facts strong { display: block; margin-bottom: 4px; color: #fff8ec; font-family: var(--console-serif); font-size: 30px; font-weight: 400; line-height: 1; }
#console-desk .habit-spark { display: inline-flex; align-items: flex-end; gap: 2px; height: 18px; margin-left: 6px; vertical-align: middle; }
#console-desk .habit-spark i { width: 3px; border-radius: 2px 2px 0 0; background: rgba(230, 199, 143, .5); }
#console-desk .console-habit .habit-spark i:last-child { background: #f0d49f; }
#console-desk .console-habit p:last-child { margin-top: 12px; color: rgba(255, 248, 236, .55); font-size: 11px; letter-spacing: .04em; }

/* ---------- view headings ---------- */
#console-desk .console-view-head { position: relative; overflow: hidden; margin: 0 0 22px; padding: clamp(28px, 4vw, 42px); border: 1px solid var(--rule); border-radius: 28px; background: linear-gradient(135deg, #fffdf8 0%, #fbf2e4 60%, #f4e4cd 100%); box-shadow: var(--console-shadow); }
#console-desk .console-view-head::after { content: ""; position: absolute; width: 300px; height: 300px; right: -100px; top: -130px; border: 1px solid rgba(148, 102, 42, .16); border-radius: 50%; box-shadow: 0 0 0 24px rgba(148, 102, 42, .04), 0 0 0 50px rgba(75, 45, 97, .03); pointer-events: none; }
#console-desk .console-view-head > * { position: relative; z-index: 1; min-width: 0; }
#console-desk .console-view-head .kicker { margin: 0 0 12px; color: var(--brass); }
#console-desk .console-view-head h1 { margin: 0 0 12px; color: #2b1b32; font-family: var(--console-serif); font-size: clamp(42px, 5vw, 62px); font-weight: 400; line-height: .95; letter-spacing: -.05em; }
#console-desk .console-view-head .lede { max-width: 620px; margin: 0; color: var(--ink-soft); font-family: var(--console-serif); font-size: 16px; line-height: 1.55; }

/* ---------- current reading ---------- */
#console-desk .console-current { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); gap: clamp(20px, 3vw, 42px); align-items: center; margin: 0 0 22px; padding: 26px 30px 26px 34px; border: 1px solid var(--rule); border-radius: 26px; background: var(--console-card); box-shadow: var(--console-shadow); }
#console-desk .console-current::before { content: ""; position: absolute; left: 0; top: 24px; bottom: 24px; width: 5px; border-radius: 0 5px 5px 0; background: linear-gradient(180deg, var(--brass) 0%, var(--plum) 100%); }
#console-desk .console-current .k { margin: 0 0 9px; color: var(--brass); }
#console-desk .console-current > * { min-width: 0; }
#console-desk .console-current h2 { margin: 0 0 8px; color: var(--ink); font-family: var(--console-serif); font-size: clamp(28px, 3vw, 40px); font-weight: 400; line-height: 1.02; letter-spacing: -.035em; overflow-wrap: anywhere; }
#console-desk .console-current .small { margin: 0; color: var(--muted); font-family: var(--console-sans); font-size: 12.5px; line-height: 1.5; }
#console-desk .console-current-side { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
#console-desk .console-current-facts { display: flex; flex-wrap: wrap; gap: 8px; color: var(--muted); font-family: var(--console-sans); font-size: 11px; line-height: 1.3; letter-spacing: .02em; }
#console-desk .console-current-facts span { display: inline-flex; align-items: baseline; gap: 4px; padding: 7px 11px; border: 1px solid var(--rule); border-radius: 999px; background: var(--console-card-strong); }
#console-desk .console-current-facts strong { color: var(--ink); font-size: 12px; font-weight: 700; }
#console-desk .hw-bar { display: block; width: 100%; height: 8px; min-width: 130px; overflow: hidden; border-radius: 999px; background: rgba(68, 45, 28, .1); }
#console-desk .hw-bar span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--plum) 0%, #7d559b 62%, var(--brass) 100%); box-shadow: 0 0 10px rgba(125, 85, 155, .35); }
#console-desk .console-current .hw-bar { margin-top: 2px; }

/* ---------- review queue ---------- */
#console-desk .console-review { margin: 0 0 22px; padding: 26px 28px; border: 1px solid var(--rule); border-radius: 26px; background: var(--console-card); box-shadow: var(--console-shadow); }
#console-desk .console-review-head { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 12px; }
#console-desk .console-review-head h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(28px, 3vw, 38px); font-weight: 400; line-height: 1.02; letter-spacing: -.035em; }
#console-desk .console-review-total { display: inline-grid; place-items: center; min-width: 46px; height: 46px; padding: 0 12px; border-radius: 999px; background: linear-gradient(135deg, #3a234c, #5d3a74); color: #fff8ec !important; font-family: var(--console-serif); font-size: 24px; font-weight: 400; line-height: 1; box-shadow: 0 10px 22px -16px rgba(53, 32, 67, .9); }
#console-desk .review-row { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 14px; align-items: center; margin-top: 10px; padding: 14px 16px; border: 1px solid var(--rule); border-radius: 18px; background: var(--console-card-strong); color: var(--ink) !important; text-decoration: none; transition: transform .16s, box-shadow .16s, background .16s; }
#console-desk .review-row:hover { transform: translateY(-1px); background: #fcf3e4; box-shadow: 0 14px 26px -24px rgba(52, 33, 21, .55); }
#console-desk .review-number { color: var(--plum) !important; font-family: var(--console-serif); font-size: 28px; font-weight: 400; line-height: 1; }
#console-desk .review-label { color: var(--ink) !important; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .1em; text-transform: uppercase; }
#console-desk .review-detail { margin: 4px 0 0; color: var(--muted) !important; font-family: var(--console-sans); font-size: 12px; line-height: 1.45; }
#console-desk .review-row:hover .review-label { color: var(--plum) !important; }
#console-desk .review-arrow { color: var(--brass) !important; font-size: 18px; }
#console-desk .console-clear { display: flex; align-items: flex-start; gap: 11px; margin: 8px 0 0; padding: 15px 18px; border: 1px solid rgba(79, 122, 97, .25); border-radius: 18px; background: #f2f8f0; color: #315c45; font-family: var(--console-serif); font-size: 15px; line-height: 1.5; }
#console-desk .console-clear::before { content: "✓"; display: inline-grid; place-items: center; flex: 0 0 22px; width: 22px; height: 22px; margin-top: 1px; border-radius: 50%; background: #d9eadc; color: #2f6b4a; font-family: var(--console-sans); font-size: 13px; font-weight: 700; }
#console-desk .console-clear strong { color: var(--good); font-weight: 600; }

/* ---------- claims ---------- */
#console-desk .console-claims { margin: 0 0 22px; padding: 26px 28px; border: 1px solid var(--rule); border-radius: 26px; background: linear-gradient(135deg, #fbf4e9 0%, #fffaf1 100%); box-shadow: var(--console-shadow); }
#console-desk .console-claims-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
#console-desk .console-claims-head .k { margin: 0 0 8px; color: var(--brass); }
#console-desk .console-claims-head h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(26px, 2.8vw, 34px); font-weight: 400; line-height: 1.05; letter-spacing: -.03em; }
#console-desk .console-claims .pill.link { display: inline-flex; align-items: center; gap: 4px; padding: 8px 14px; border: 1px solid var(--rule-strong); border-radius: 999px; background: var(--console-card-strong) !important; color: var(--plum) !important; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .09em; text-decoration: none; text-transform: uppercase; }
#console-desk .console-claims .pill.link:hover { background: var(--plum) !important; color: #fff8ed !important; border-color: var(--plum); }
#console-desk .console-claims-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0 0; color: var(--muted); font-family: var(--console-sans); font-size: 11px; line-height: 1.3; }
#console-desk .console-claims-stats span { padding: 6px 11px; border: 1px solid var(--rule); border-radius: 999px; background: var(--console-card-strong); }
#console-desk .console-claims-stats strong { color: var(--plum); font-size: 12px; }
#console-desk .console-claims-stats .small { padding-left: 2px; border: 0; background: transparent; color: var(--faint); font-size: 11.5px; }
#console-desk .console-claims-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; margin: 16px 0 0; padding: 0; list-style: none; }
#console-desk .console-claims-list li { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 13px 15px; border: 1px solid var(--rule); border-radius: 16px; background: var(--console-card-strong); }
#console-desk .console-claim-element { display: inline-block; padding: 4px 9px; border-radius: 999px; background: #f3e7d2; color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; }
#console-desk .console-claims-list a { color: var(--ink); font-family: var(--console-serif); font-size: 15px; line-height: 1.45; text-decoration: none; }
#console-desk .console-claims-list a:hover { color: var(--plum); }

/* ---------- live reading ---------- */
#console-desk .console-now { margin: 0 0 22px; padding: 26px 28px; border: 1px solid var(--rule); border-radius: 26px; background: rgba(255, 250, 241, .78); box-shadow: var(--console-shadow); }
#console-desk .console-now-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 18px; margin-bottom: 12px; }
#console-desk .console-now-head .k { margin: 0 0 8px; color: var(--brass); }
#console-desk .console-now-head h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(26px, 2.8vw, 34px); font-weight: 400; line-height: 1.04; letter-spacing: -.03em; }
#console-desk .console-now-list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
#console-desk .console-now-list li { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 11px 14px; border: 1px solid var(--rule); border-radius: 14px; background: var(--console-card-strong); }
#console-desk .live-dot { display: inline-block; flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; background: var(--good) !important; box-shadow: 0 0 0 4px rgba(47, 107, 74, .13); animation: console-live 2.6s ease-in-out infinite; }
@keyframes console-live {
  0%, 100% { box-shadow: 0 0 0 4px rgba(47, 107, 74, .10); }
  50% { box-shadow: 0 0 0 7px rgba(47, 107, 74, .04); }
}
#console-desk .console-now-list .now-name { min-width: 0; color: var(--ink); font-family: var(--console-serif); font-size: 17px; line-height: 1.3; overflow-wrap: anywhere; }
#console-desk .now-link { min-width: 0; max-width: 100%; color: var(--plum) !important; font-family: var(--console-sans); font-size: 12px; font-weight: 500; line-height: 1.4; text-decoration: none; border-bottom: 1px solid rgba(75, 45, 97, .3); overflow-wrap: anywhere; }
#console-desk .now-link:hover { color: var(--ink) !important; border-color: var(--ink); }
#console-desk .now-title { color: var(--muted); font-family: var(--console-sans); font-size: 12px; line-height: 1.4; }
#console-desk .reading-now-cell .now-link { white-space: normal; }

/* ---------- folio cards and forms (reading / people) ---------- */
#console-desk .card { border: 1px solid var(--rule); border-radius: 24px; background: var(--console-card); color: var(--ink); box-shadow: var(--console-shadow); }
#console-desk .console-homework .card,
#console-desk .console-rail .homework-set { margin: 0; padding: 24px 26px; border: 1px solid var(--rule); border-radius: 24px; background: var(--console-card); box-shadow: var(--console-shadow); }
#console-desk .console-panel-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 14px; }
#console-desk .console-panel-head .k { margin: 0 0 8px; color: var(--brass); }
#console-desk .console-panel-head h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(26px, 2.6vw, 32px); font-weight: 400; line-height: 1.05; letter-spacing: -.03em; }
#console-desk .console-panel-count { flex: 0 0 auto; padding: 6px 10px; border: 1px solid var(--rule); border-radius: 999px; background: #f7eedf; color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.3; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
#console-desk .console-set-lede { margin: -4px 0 18px; color: var(--muted); font-family: var(--console-serif); font-size: 15px; line-height: 1.5; }
#console-desk .console-plan-empty > p:not(.k) { max-width: 46em; margin: 0; color: var(--muted); font-family: var(--console-serif); font-size: 15px; line-height: 1.55; }
#console-desk .console-reading-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 380px); gap: 24px; align-items: start; margin: 0 0 22px; }
#console-desk .console-reading-main, #console-desk .console-rail { min-width: 0; padding: 0; }
#console-desk .homework-form { display: flex; flex-direction: column; gap: 14px; }
#console-desk .homework-form .door-field { display: flex; flex-direction: column; gap: 6px; margin: 0; }
#console-desk .homework-form .door-field > span { color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .12em; text-transform: uppercase; }
#console-desk .homework-form input,
#console-desk .homework-form select { width: 100%; padding: 12px 14px; border: 1px solid var(--rule-strong); border-radius: 12px; background: var(--console-card-strong); color: var(--ink); font-family: var(--console-sans); font-size: 14px; line-height: 1.4; box-shadow: inset 0 1px 2px rgba(52, 33, 21, .04); }
#console-desk .homework-form input:focus,
#console-desk .homework-form select:focus { outline: none; border-color: var(--plum); box-shadow: 0 0 0 3px rgba(75, 45, 97, .12); }
#console-desk .homework-form input::placeholder { color: var(--faint); }
#console-desk .homework-form .door-submit { width: 100%; margin-top: 2px; padding: 13px 16px; border: 0; border-radius: 999px; background: linear-gradient(135deg, #342043 0%, #5a3573 100%); color: #fff8ed; font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .12em; text-transform: uppercase; cursor: pointer; box-shadow: 0 14px 24px -18px rgba(53, 32, 67, .9); transition: transform .16s, filter .16s; }
#console-desk .homework-form .door-submit:hover { transform: translateY(-1px); filter: brightness(1.06); }
#console-desk .homework-form .door-submit:disabled { opacity: .65; transform: none; cursor: wait; }
#console-desk .homework-picker { position: relative; margin: 0; }
#console-desk .homework-picker .door-field { margin: 0; }
#console-desk .homework-results { position: absolute; z-index: 50; top: calc(100% + 6px); left: 0; right: 0; max-height: 280px; overflow: auto; padding: 6px; border: 1px solid var(--rule); border-radius: 14px; background: var(--console-card-strong); box-shadow: 0 22px 44px -26px rgba(52, 33, 21, .48); }
#console-desk .homework-result { display: block; width: 100%; padding: 10px 12px; border: 0; border-radius: 10px; background: transparent; color: var(--ink); font-family: var(--console-sans); text-align: left; cursor: pointer; }
#console-desk .homework-result:hover,
#console-desk .homework-result[aria-selected="true"] { background: #f5ebdc; }
#console-desk .homework-result strong { display: block; color: var(--ink); font-family: var(--console-serif); font-size: 15px; font-weight: 400; line-height: 1.3; }
#console-desk .homework-result span { display: block; margin-top: 2px; color: var(--muted); font-family: var(--console-sans); font-size: 11.5px; line-height: 1.4; }
#console-desk .homework-pick-status { min-height: 1em; margin: 0; color: var(--muted); font-family: var(--console-sans); font-size: 11.5px; line-height: 1.45; }
#console-desk .homework-passage { margin: 0; padding: 9px 12px; border-left: 2px solid var(--brass); border-radius: 0 10px 10px 0; background: #f8eedf; color: var(--ink-soft); font-family: var(--console-serif); font-size: 14px; line-height: 1.45; }
#console-desk .homework-passage span { display: block; margin-bottom: 4px; color: var(--brass); font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .11em; text-transform: uppercase; }

#console-desk table.grid { width: 100%; border-collapse: collapse; font-family: var(--console-sans); font-size: 12.5px; line-height: 1.4; }
#console-desk table.grid th { padding: 0 10px 10px 0; border-bottom: 1px solid var(--rule-strong); color: var(--faint); font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.3; letter-spacing: .12em; text-align: left; text-transform: uppercase; white-space: nowrap; }
#console-desk table.grid td { padding: 13px 10px 13px 0; border-bottom: 1px solid var(--rule); color: var(--muted); vertical-align: middle; }
#console-desk table.grid tbody tr:last-child td { border-bottom: 0; }
#console-desk table.grid tbody tr:hover td { background: transparent; }
#console-desk .name-link { display: inline-block; max-width: 100%; min-width: 0; color: var(--ink) !important; text-decoration: none; overflow-wrap: anywhere; }
#console-desk .name-link .name { font-family: var(--console-serif); font-size: 16px; line-height: 1.3; border-bottom: 1px solid transparent; overflow-wrap: anywhere; }
#console-desk .name-link:hover .name { color: var(--plum); border-bottom-color: rgba(75, 45, 97, .3); }
#console-desk table.grid td .small { display: block; margin-top: 3px; color: var(--faint); font-size: 11px; line-height: 1.4; }
#console-desk .console-homework .hw-bar { width: 116px; height: 6px; min-width: 90px; margin-bottom: 6px; }
#console-desk .small-act,
#console-desk .row-release .ghost { display: inline-flex; align-items: center; padding: 5px 10px; border: 1px solid var(--rule); border-radius: 999px; background: transparent !important; color: var(--muted) !important; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.3; letter-spacing: .08em; text-decoration: none; text-transform: uppercase; cursor: pointer; }
#console-desk .small-act:hover,
#console-desk .row-release .ghost:hover { border-color: var(--plum); color: var(--plum) !important; }

#console-desk .console-roster { margin: 0 0 22px; padding: 26px 28px; border: 1px solid var(--rule); border-radius: 26px; background: var(--console-card); box-shadow: var(--console-shadow); }
#console-desk .console-roster-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 18px; margin-bottom: 16px; }
#console-desk .console-roster-head .k { margin: 0 0 8px; color: var(--brass); }
#console-desk .console-roster-head h2 { margin: 0; color: var(--ink); font-family: var(--console-serif); font-size: clamp(30px, 3vw, 38px); font-weight: 400; line-height: 1.02; letter-spacing: -.035em; }
#console-desk .console-roster-head > span { padding: 7px 12px; border: 1px solid var(--rule); border-radius: 999px; background: #f7eedf; color: var(--faint); font-family: var(--console-sans); font-size: 11px; line-height: 1.4; letter-spacing: .05em; }
#console-desk .console-filter { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0 0 14px; border: 0; border-bottom: 1px solid var(--rule); }
#console-desk .console-filter a { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border: 1px solid transparent; border-radius: 999px; background: transparent !important; color: var(--muted) !important; font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.4; letter-spacing: .1em; text-decoration: none; text-transform: uppercase; }
#console-desk .console-filter a:hover { color: var(--ink) !important; background: rgba(255, 253, 248, .7) !important; }
#console-desk .console-filter a.on { color: var(--ink) !important; background: #f0e2ca !important; border-color: rgba(148, 102, 42, .22); }
#console-desk .console-filter a.on { border-bottom: 1px solid rgba(148, 102, 42, .22); }
#console-desk .console-filter b { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: rgba(255, 255, 255, .65); color: var(--plum); font-size: 11px; font-weight: 650; line-height: 1; letter-spacing: 0; }
#console-desk .console-filter a.on b { background: rgba(255, 253, 248, .8); }
#console-desk .console-roster table.grid { margin-top: 4px; }
#console-desk .reader-link { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 10px; max-width: 100%; min-width: 0; text-decoration: none; vertical-align: middle; white-space: normal; }
#console-desk .reader-avatar { display: inline-grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; border: 1px solid var(--rule); border-radius: 50%; background: linear-gradient(145deg, #f0e4d2, #f8f1e5); color: var(--plum); font-family: var(--console-serif); font-size: 16px; line-height: 1; box-shadow: 0 6px 12px -10px rgba(52, 33, 21, .4); }
#console-desk .reader-link .name { min-width: 0; color: var(--ink); font-family: var(--console-serif); font-size: 17px; line-height: 1.25; overflow-wrap: anywhere; }
#console-desk .reader-link .code { margin-left: 2px; color: var(--faint); font-family: var(--console-sans); font-size: 11px; font-weight: 500; line-height: 1.3; letter-spacing: .08em; font-variant-numeric: tabular-nums; }
#console-desk .msg-jump { display: inline-grid; place-items: center; width: 26px; height: 26px; margin-left: 8px; border: 1px solid var(--rule); border-radius: 50%; color: var(--muted); font-size: 12px; line-height: 1; text-decoration: none; vertical-align: middle; opacity: 1; }
#console-desk .msg-jump:hover { color: var(--plum); border-color: var(--plum); }
#console-desk .row-release { display: inline-flex; margin-left: 8px; vertical-align: middle; }
#console-desk .flag { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--rule); border-radius: 999px; background: #f9f3e8 !important; color: var(--muted); font-family: var(--console-sans); font-size: 11px; font-weight: 650; line-height: 1.3; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
#console-desk .flag::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; opacity: .8; }
#console-desk .flag.reading-now { color: var(--good) !important; background: #eff7f0 !important; border-color: rgba(47, 107, 74, .18); }
#console-desk .flag.read-no-note { color: var(--brass) !important; background: #fbf3e4 !important; border-color: rgba(148, 102, 42, .22); }
#console-desk .flag.not-started { color: #6f6658 !important; background: #f5f0e8 !important; }
#console-desk .flag.has-read { color: var(--plum) !important; background: #f4eef7 !important; border-color: rgba(75, 45, 97, .15); }
#console-desk .console-footnote { margin: 14px 0 0; padding-top: 13px; border-top: 1px solid var(--rule); color: var(--faint); font-family: var(--console-sans); font-size: 11.5px; line-height: 1.5; }

/* ---------- misc ---------- */
#console-desk .deletion-requests { margin: 0 0 22px; padding: 16px 18px; border: 1px solid #e4c3be; border-left: 3px solid var(--bad); border-radius: 16px; background: #fdf3f1; color: var(--bad); }
#console-desk .deletion-requests h2 { margin: 0 0 6px; color: var(--bad); font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .13em; text-transform: uppercase; }
#console-desk .deletion-requests ul { margin: 0; padding-left: 18px; font-family: var(--console-sans); font-size: 12px; line-height: 1.6; }
#console-desk .deletion-requests a { color: var(--bad); }

/* ---------- responsive ---------- */
@media (max-width: 1080px) {
  #console-desk .console-hero { grid-template-columns: minmax(0, 1fr) minmax(220px, 260px); }
  #console-desk .console-pulse { grid-template-columns: minmax(0, 1fr) minmax(270px, .8fr); }
  #console-desk .console-reading-grid { grid-template-columns: minmax(0, 1fr) minmax(300px, 340px); }
}
@media (max-width: 900px) {
  html[data-theme] body:has(#console-desk) .sheet { padding: 0 20px 36px; }
  html[data-theme] body:has(#console-desk) .doorfoot { padding: 0 20px 34px; }
  #console-desk .console-pulse { grid-template-columns: 1fr; gap: 16px; }
  #console-desk .console-pulse > div:first-child { padding: 0; }
  #console-desk .console-hero { grid-template-columns: 1fr; gap: 24px; }
  #console-desk .console-hero-side { align-items: flex-start; }
  #console-desk .console-hero .console-code { max-width: 360px; }
  #console-desk .console-welcome { grid-template-columns: 1fr; gap: 24px; min-height: 0; }
  #console-desk .console-welcome-art { min-height: 250px; }
  #console-desk .console-welcome-art svg { width: min(100%, 270px); }
  #console-desk .console-ready { grid-template-columns: 1fr; gap: 24px; }
  #console-desk .console-ready .console-code { max-width: 360px; }
  #console-desk .console-reading-grid { grid-template-columns: 1fr; gap: 20px; }
  #console-desk .console-current { grid-template-columns: 1fr; gap: 16px; }
  #console-desk .console-now-head { align-items: flex-start; }
}
@media (max-width: 760px) {
  #console-desk .console-desk-bar { position: relative; padding: 11px 12px 8px; border-radius: 18px; margin-bottom: 18px; }
  #console-desk .console-masthead { padding: 16px 2px 12px; }
  #console-desk .console-masthead-tag { display: none; }
  #console-desk .console-masthead-tools .notif-bell { min-height: 44px; }
  #console-desk .console-club-tabs { gap: 6px; margin-bottom: 5px; padding-bottom: 10px; }
  #console-desk .console-tabs { gap: 4px; }
  #console-desk .club-tab { padding: 6px 11px; }
  #console-desk .console-tab-spacer { display: none; }
  #console-desk .console-manage { margin-left: auto; }
  #console-desk .console-manage-menu { width: min(320px, calc(100vw - 32px)); }
  #console-desk .console-welcome h1,
  #console-desk .console-empty h1 { font-size: clamp(48px, 13vw, 62px); }
  #console-desk .console-hero h1 { font-size: clamp(40px, 10vw, 54px); }
  #console-desk .console-view-head h1 { font-size: clamp(38px, 10vw, 50px); }
  #console-desk .console-pulse > div:first-child > .pulse-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  #console-desk .console-first-form { align-items: stretch; }
  #console-desk .console-first-form label { flex-basis: 100%; }
  #console-desk .console-first-form button { width: 100%; }
  #console-desk .console-empty-actions { align-items: flex-start; flex-direction: column; gap: 14px; }
  #console-desk .console-review,
  #console-desk .console-claims,
  #console-desk .console-now,
  #console-desk .console-current,
  #console-desk .console-roster { padding: 22px 18px; }
  #console-desk .console-current { padding-left: 26px; }
  #console-desk .console-claims-list { grid-template-columns: 1fr; }
  #console-desk .console-claims-head { align-items: flex-start; }
  #console-desk .console-now-list li { align-items: flex-start; }
  #console-desk table.grid { min-width: 0; }
  #console-desk table.grid thead { display: none; }
  #console-desk table.grid,
  #console-desk table.grid tbody,
  #console-desk table.grid tr,
  #console-desk table.grid td { display: block; width: 100%; }
  #console-desk table.grid tr { margin: 0 0 10px; padding: 14px; border: 1px solid var(--rule); border-radius: 16px; background: var(--console-card-strong); }
  #console-desk table.grid td { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 6px 0; border: 0; text-align: right; color: var(--ink-soft); }
  #console-desk table.grid td::before { content: attr(data-label); flex: 0 0 auto; color: var(--faint); font-family: var(--console-sans); font-size: 11px; font-weight: 650; letter-spacing: .1em; text-align: left; text-transform: uppercase; }
  #console-desk table.grid td[data-label=""]::before { display: none; }
  #console-desk table.grid td.who { display: block; padding: 0 0 10px; margin-bottom: 4px; border-bottom: 1px solid var(--rule); text-align: left; }
  #console-desk table.grid td.who::before { display: none; }
  #console-desk table.grid tbody tr:last-child td { border-bottom: 0; }
  #console-desk table.grid tr[data-empty] td { display: block; padding: 0; text-align: left; }
  #console-desk table.grid tr[data-empty] td::before { display: none; }
  #console-desk .console-homework .hw-bar { width: 110px; }
  #console-desk .console-reading-main .console-plan-card { padding: 20px 16px; }
  #console-desk .console-rail .homework-set { padding: 20px 18px; }
  #console-desk .console-roster { padding: 22px 16px; }
  #console-desk table.grid td.who .msg-jump { margin-left: 6px; }
}
@media (max-width: 640px) {
  #console-desk .notif-panel { left: auto; right: 12px; }
}
@media (max-width: 480px) {
  html[data-theme] body:has(#console-desk) .sheet { padding: 0 14px 30px; }
  html[data-theme] body:has(#console-desk) .doorfoot { padding: 0 14px 30px; }
  #console-desk .console-hero { padding: 26px 20px; border-radius: 24px; }
  #console-desk .console-view-head { padding: 26px 20px; border-radius: 24px; }
  #console-desk .console-welcome { padding: 28px 20px; border-radius: 24px; }
  #console-desk .console-now { padding: 20px 16px; }
  #console-desk .console-roster-head > span { width: 100%; }
  #console-desk .console-review-head h2 { font-size: 30px; }
  #console-desk .review-row { grid-template-columns: 34px minmax(0, 1fr) auto; gap: 10px; padding: 12px; }
  #console-desk .review-number { font-size: 24px; }
  #console-desk table.grid td { gap: 8px; }
  #console-desk .console-filter { gap: 4px; }
  #console-desk .console-filter a { padding: 6px 9px; }
  #console-desk .console-homework .card { padding: 18px 14px; }
  #console-desk .console-pulse > div:first-child > .pulse-facts strong { font-size: 28px; }
  #console-desk .console-current-facts span { padding: 6px 9px; }
}
@media (prefers-reduced-motion: reduce) {
  #console-desk *,
  #console-desk *::before,
  #console-desk *::after { animation: none !important; transition: none !important; }
}
`;
