/* ==========================================================================
   Jollimo — Product Specification v1.0
   Review UI: local autosave, approvals, role builder, prototype, sign-off.
   No server. No dependencies.
   ========================================================================== */
(() => {
  'use strict';

  const STORAGE_KEY = 'jollimo.spec.review.v1';
  const DOC_VERSION = '1.0';
  const DOC_REVISION = 'C';
  const TODAY = '2026-10-31';
  const MAX_COMMENT = 2000;
  const SECTION_IDS = [
    'brief', 'product', 'experience', 'roles', 'dates',
    'requirements', 'design', 'technical', 'quality', 'delivery'
  ];
  const SECTION_TITLES = {
    brief: 'The brief',
    product: 'Product definition',
    experience: 'Experience',
    roles: 'Roles & permissions',
    dates: 'Dates & time',
    requirements: 'Requirements',
    design: 'Brand & UI',
    technical: 'Technical plan',
    quality: 'Quality & security',
    delivery: 'Delivery'
  };
  const DECISION_KEYS = ['surface', 'roles', 'pricing', 'auth', 'data', 'rsvp', 'brand', 'timeline'];
  const DECISION_VALUES = {
    surface: ['adaptive', 'calendar', 'list'],
    roles: ['multi', 'single'],
    pricing: ['free-beta', 'freemium', 'paid'],
    auth: ['magic-google', 'magic'],
    data: ['fresh', 'migrate'],
    rsvp: ['later', 'v1'],
    brand: ['approve', 'revise'],
    timeline: ['full', 'compressed']
  };
  const ROLE_COLORS = ['#4F5F32', '#7D8F5B', '#C08A3E', '#A94F33', '#B47B5A', '#697A4A', '#2E3920', '#8A6A4B'];
  const CAP_LABELS = {
    view_event: 'View event',
    edit_event: 'Edit event',
    manage_people: 'Manage people',
    manage_roles: 'Manage roles',
    manage_responsibilities: 'Manage responsibilities',
    update_own: 'Update own work',
    comment: 'Comment',
    export_event: 'Export event',
    delete_event: 'Delete event'
  };
  const ROLE_DEFAULT = {
    name: 'Catering lead',
    description: 'Owns the menu, dietary notes and service timing.',
    color: '#4F5F32',
    caps: ['view_event', 'manage_responsibilities', 'comment']
  };
  const PROTO_EVENTS = [
    {
      id: 'halloween',
      title: 'Halloween drinks',
      start: '2026-10-31',
      end: '2026-10-31',
      role: 'Host',
      color: '#C08A3E',
      tone: 'gold',
      people: ['MA', 'JS', 'RK'],
      next: 'Chill the wine',
      nextOwner: 'Maya',
      tasks: [
        { text: 'Chill the wine', owner: 'Maya', status: 'doing' },
        { text: 'Print the playlist QR', owner: 'Jon', status: 'done' }
      ]
    },
    {
      id: 'mums',
      title: 'Mum’s 70th',
      start: '2026-11-07',
      end: '2026-11-07',
      role: 'Host',
      color: '#C08A3E',
      tone: 'gold',
      people: ['MA', 'JS', 'RK', 'EL'],
      next: 'Confirm the room',
      nextOwner: 'Maya',
      tasks: [
        { text: 'Confirm the room', owner: 'Maya', status: 'doing' },
        { text: 'Order the cake', owner: 'Jon', status: 'done' },
        { text: 'Send the address', owner: 'Ravi', status: 'open' }
      ]
    },
    {
      id: 'lisbon',
      title: 'Lisbon long weekend',
      start: '2026-11-13',
      end: '2026-11-16',
      role: 'Co-planner',
      color: '#4F5F32',
      tone: '',
      people: ['EL', 'MA', 'JS'],
      next: 'Book the restaurant',
      nextOwner: 'Elle',
      tasks: [
        { text: 'Book the restaurant', owner: 'Elle', status: 'doing' },
        { text: 'Share the flight times', owner: 'Maya', status: 'done' },
        { text: 'Make a food map', owner: 'Jon', status: 'open' }
      ]
    },
    {
      id: 'friends',
      title: 'Friendsgiving',
      start: '2026-11-26',
      end: '2026-11-26',
      role: 'Host',
      color: '#A94F33',
      tone: 'terra',
      people: ['MA', 'JS', 'RK', 'EL', 'TN', 'SP'],
      next: 'Send the address',
      nextOwner: 'Maya',
      tasks: [
        { text: 'Send the address', owner: 'Maya', status: 'doing' },
        { text: 'Plan the table', owner: 'Elle', status: 'open' },
        { text: 'Make the playlist', owner: 'Sam', status: 'done' }
      ]
    },
    {
      id: 'move',
      title: 'Studio move',
      start: '2026-12-04',
      end: '2026-12-06',
      role: 'Helper',
      color: '#7D8F5B',
      tone: 'sage',
      people: ['JS', 'TN'],
      next: 'Book the van',
      nextOwner: 'Jon',
      tasks: [
        { text: 'Book the van', owner: 'Jon', status: 'doing' },
        { text: 'Pack the archive', owner: 'Toni', status: 'open' }
      ]
    }
  ];
  const AVATAR_TONES = [
    ['#E4EAD8', '#3B4727'],
    ['#E9DFC9', '#5C4A25'],
    ['#DCE3CC', '#3B4727'],
    ['#F0E3D2', '#7A4A2F'],
    ['#E7EBDF', '#58623F'],
    ['#F1E8D5', '#6A5331']
  ];
  const ROLE_NAMES = {
    'product-owner': 'Product owner',
    'co-owner': 'Co-owner',
    stakeholder: 'Stakeholder',
    'build-lead': 'Build lead'
  };

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  let state;
  let lastSavedAt = null;
  let saveTimer = null;
  let saveStatus = 'idle';
  let toastTimer = null;
  let railOpen = false;
  let activeSection = null;
  let scrollQueued = false;

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  function defaultState() {
    return {
      version: 1,
      savedAt: null,
      sections: SECTION_IDS.reduce((acc, id) => {
        acc[id] = { approved: false, comment: '' };
        return acc;
      }, {}),
      decisions: {
        surface: 'adaptive',
        roles: 'multi',
        pricing: 'free-beta',
        auth: 'magic-google',
        data: 'fresh',
        rsvp: 'later',
        brand: 'approve',
        timeline: 'full'
      },
      roleDemo: { ...ROLE_DEFAULT, caps: [...ROLE_DEFAULT.caps] },
      proto: { view: 'calendar', month: '2026-11', selected: 'mums' },
      signoff: {
        name: '',
        email: '',
        role: '',
        signature: '',
        confirmed: [],
        signedAt: null,
        id: null,
        fingerprint: null
      },
      ui: { reqFilter: 'all', reqSearch: '' }
    };
  }

  function mergeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    const src = raw.review && typeof raw.review === 'object' ? raw.review : raw;

    if (src.sections && typeof src.sections === 'object') {
      SECTION_IDS.forEach((id) => {
        const s = src.sections[id];
        if (!s || typeof s !== 'object') return;
        base.sections[id].approved = Boolean(s.approved);
        base.sections[id].comment = typeof s.comment === 'string' ? s.comment.slice(0, MAX_COMMENT) : '';
      });
    }

    if (src.decisions && typeof src.decisions === 'object') {
      DECISION_KEYS.forEach((key) => {
        if (DECISION_VALUES[key].includes(src.decisions[key])) base.decisions[key] = src.decisions[key];
      });
    }

    if (src.roleDemo && typeof src.roleDemo === 'object') {
      const r = src.roleDemo;
      base.roleDemo.name = typeof r.name === 'string' ? r.name.slice(0, 40) : base.roleDemo.name;
      base.roleDemo.description = typeof r.description === 'string' ? r.description.slice(0, 160) : base.roleDemo.description;
      base.roleDemo.color = typeof r.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(r.color) ? r.color : base.roleDemo.color;
      if (Array.isArray(r.caps)) {
        base.roleDemo.caps = r.caps.filter((c) => CAP_LABELS[c] && c !== 'delete_event');
      }
    }

    if (src.proto && typeof src.proto === 'object') {
      if (['calendar', 'list'].includes(src.proto.view)) base.proto.view = src.proto.view;
      if (typeof src.proto.month === 'string' && /^\d{4}-\d{2}$/.test(src.proto.month)) base.proto.month = src.proto.month;
      if (typeof src.proto.selected === 'string') base.proto.selected = src.proto.selected;
    }

    if (src.signoff && typeof src.signoff === 'object') {
      const s = src.signoff;
      ['name', 'email', 'role', 'signature', 'id', 'fingerprint'].forEach((key) => {
        if (typeof s[key] === 'string') base.signoff[key] = s[key].slice(0, key === 'signature' ? 120 : 300);
      });
      if (Array.isArray(s.confirmed)) {
        base.signoff.confirmed = s.confirmed.filter((v) => ['confirmScope', 'confirmRoles', 'confirmBrand', 'confirmBuild'].includes(v));
      }
      if (typeof s.signedAt === 'string' && !Number.isNaN(Date.parse(s.signedAt))) {
        base.signoff.signedAt = s.signedAt;
      }
    }

    if (src.ui && typeof src.ui === 'object') {
      if (['all', 'P0', 'P1', 'P2'].includes(src.ui.reqFilter)) base.ui.reqFilter = src.ui.reqFilter;
      if (typeof src.ui.reqSearch === 'string') base.ui.reqSearch = src.ui.reqSearch.slice(0, 80);
    }

    if (typeof src.savedAt === 'string' && !Number.isNaN(Date.parse(src.savedAt))) base.savedAt = src.savedAt;
    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { existed: false, state: defaultState(), error: false };
      return { existed: true, state: mergeState(JSON.parse(raw)), error: false };
    } catch (err) {
      return { existed: false, state: defaultState(), error: true };
    }
  }

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      state.savedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      lastSavedAt = new Date(state.savedAt);
      saveStatus = 'saved';
      setSaveUI('saved');
    } catch (err) {
      saveStatus = 'error';
      setSaveUI('error');
    }
  }

  function queueSave() {
    saveStatus = 'saving';
    setSaveUI('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 420);
  }

  function flushSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveNow();
  }

  function setSaveUI(mode) {
    const labels = {
      idle: lastSavedAt ? relativeTime(lastSavedAt) : 'Autosave on',
      saving: 'Saving…',
      saved: lastSavedAt ? relativeTime(lastSavedAt) : 'Saved just now',
      error: 'Not saved — storage blocked'
    };
    $$('.save-state').forEach((el) => {
      el.classList.toggle('is-saving', mode === 'saving');
      el.classList.toggle('is-error', mode === 'error');
      const label = el.lastElementChild;
      if (label) label.textContent = labels[mode] || labels.idle;
    });
  }

  function relativeTime(date) {
    const seconds = Math.round((Date.now() - date.getTime()) / 1000);
    if (seconds < 20) return 'Saved just now';
    if (seconds < 90) return 'Saved 1 min ago';
    if (seconds < 3600) return `Saved ${Math.round(seconds / 60)} min ago`;
    if (seconds < 86400) return `Saved ${Math.round(seconds / 3600)} hr ago`;
    return `Saved ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  }

  function refreshSaveLabel() {
    if (saveStatus === 'saved' && lastSavedAt) setSaveUI('saved');
    else if (saveStatus === 'idle') setSaveUI('idle');
  }

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function isoDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseISO(value) {
    const [y, m, d] = String(value).split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }

  function parseMonth(value) {
    const [y, m] = String(value).split('-').map(Number);
    return new Date(y, m - 1, 1, 12, 0, 0, 0);
  }

  function monthKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  }

  function formatMonth(date) {
    return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }

  function formatLongDate(value) {
    return parseISO(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatRange(event) {
    if (event.start === event.end) return formatLongDate(event.start);
    const start = parseISO(event.start);
    const end = parseISO(event.end);
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    const sameYear = start.getFullYear() === end.getFullYear();
    if (sameMonth) {
      return `${start.getDate()}–${end.getDate()} ${end.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`;
    }
    if (sameYear) {
      return `${start.getDate()} ${start.toLocaleDateString('en-GB', { month: 'short' })} – ${end.getDate()} ${end.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`;
    }
    return `${start.getDate()} ${start.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })} – ${end.getDate()} ${end.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}`;
  }

  function formatSignedAt(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    });
  }

  function avatarTone(initials) {
    let n = 0;
    for (const ch of initials) n += ch.charCodeAt(0);
    return AVATAR_TONES[n % AVATAR_TONES.length];
  }

  function avatarHTML(initials, extraClass = '') {
    const [bg, ink] = avatarTone(initials);
    return `<span class="avatar ${extraClass}" style="--avatar:${bg};--avatar-ink:${ink}" aria-hidden="true">${escapeHTML(initials)}</span>`;
  }

  function avatarStack(people, max = 3) {
    const shown = people.slice(0, max).map((p) => avatarHTML(p, 'avatar--sm')).join('');
    const more = people.length > max ? `<span class="avatar avatar--sm avatar--more">+${people.length - max}</span>` : '';
    return `<div class="avatar-row">${shown}${more}</div>`;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ------------------------------------------------------------------------
     Review sections
     ------------------------------------------------------------------------ */
  function setupReview() {
    $$('[data-review-block]').forEach((block) => {
      const id = block.dataset.reviewBlock;
      const textarea = $('[data-comment]', block);
      const button = $('[data-approve]', block);
      if (!id || !textarea || !button) return;

      textarea.addEventListener('input', () => {
        state.sections[id].comment = textarea.value.slice(0, MAX_COMMENT);
        autoGrow(textarea);
        queueSave();
      });
      button.addEventListener('click', () => {
        if (state.signoff.signedAt) return;
        const next = !state.sections[id].approved;
        state.sections[id].approved = next;
        queueSave();
        updateProgress();
        updateSectionUI(id);
        updateSignoffGate();
      });
    });
  }

  function autoGrow(el) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }

  function updateSectionUI(id) {
    const record = state.sections[id];
    const block = $(`[data-review-block="${id}"]`);
    if (!block) return;
    const button = $('[data-approve]', block);
    const label = $('[data-approve-label]', block);
    block.classList.toggle('is-approved', Boolean(record.approved));
    button.setAttribute('aria-pressed', String(Boolean(record.approved)));
    label.textContent = record.approved ? 'Section approved' : 'Approve section';
    const nav = $(`[data-nav="${id}"]`);
    if (nav) nav.classList.toggle('is-approved', Boolean(record.approved));
    const section = document.getElementById(id);
    if (section) section.classList.toggle('is-approved', Boolean(record.approved));
  }

  function updateProgress() {
    const approved = SECTION_IDS.filter((id) => state.sections[id].approved).length;
    const circumference = 150.796;
    const ring = document.getElementById('ringValue');
    if (ring) ring.style.strokeDashoffset = String(circumference * (1 - approved / SECTION_IDS.length));
    setText('ringText', String(approved));
    setText('approvedCount', String(approved));
    setText('gateSections', `${approved} / ${SECTION_IDS.length}`);
    SECTION_IDS.forEach(updateSectionUI);

    const gate = $('[data-gate="sections"]');
    if (gate) gate.classList.toggle('is-met', approved === SECTION_IDS.length);
  }

  /* ------------------------------------------------------------------------
     Decisions
     ------------------------------------------------------------------------ */
  function setupDecisions() {
    $$('.decision').forEach((fieldset) => {
      const key = fieldset.dataset.decision;
      $$('input[type="radio"]', fieldset).forEach((input) => {
        input.addEventListener('change', () => {
          if (state.signoff.signedAt) return;
          if (input.checked) {
            state.decisions[key] = input.value;
            queueSave();
            updateSignoffGate();
          }
        });
      });
    });
  }

  function syncDecisions() {
    DECISION_KEYS.forEach((key) => {
      const input = $(`input[name="${key}"][value="${state.decisions[key]}"]`);
      if (input) input.checked = true;
    });
  }

  /* ------------------------------------------------------------------------
     Role builder
     ------------------------------------------------------------------------ */
  function setupRoleBuilder() {
    const name = document.getElementById('roleName');
    const desc = document.getElementById('roleDesc');
    const swatches = document.getElementById('roleSwatches');
    const caps = document.getElementById('capList');
    const reset = document.getElementById('roleReset');
    if (!name) return;

    name.addEventListener('input', () => {
      state.roleDemo.name = name.value.slice(0, 40);
      renderRolePreview();
      queueSave();
    });
    desc.addEventListener('input', () => {
      state.roleDemo.description = desc.value.slice(0, 160);
      renderRolePreview();
      queueSave();
    });
    if (swatches) {
      swatches.addEventListener('click', (event) => {
        const button = event.target.closest('[data-color]');
        if (!button) return;
        state.roleDemo.color = button.dataset.color;
        syncRoleSwatches();
        renderRolePreview();
        queueSave();
      });
    }
    if (caps) {
      caps.addEventListener('change', (event) => {
        const input = event.target.closest('input[type="checkbox"]');
        if (!input) return;
        if (input.checked) {
          if (!state.roleDemo.caps.includes(input.value)) state.roleDemo.caps.push(input.value);
        } else {
          state.roleDemo.caps = state.roleDemo.caps.filter((c) => c !== input.value);
        }
        renderRolePreview();
        queueSave();
      });
    }
    if (reset) {
      reset.addEventListener('click', () => {
        state.roleDemo = { ...ROLE_DEFAULT, caps: [...ROLE_DEFAULT.caps] };
        syncRoleForm();
        renderRolePreview();
        queueSave();
        showToast('Role reset to the Catering lead example.');
      });
    }
  }

  function syncRoleSwatches() {
    $$('#roleSwatches [data-color]').forEach((button) => {
      const active = button.dataset.color.toLowerCase() === state.roleDemo.color.toLowerCase();
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function syncRoleForm() {
    const name = document.getElementById('roleName');
    const desc = document.getElementById('roleDesc');
    if (name) name.value = state.roleDemo.name;
    if (desc) desc.value = state.roleDemo.description;
    syncRoleSwatches();
    $$('#capList input[type="checkbox"]').forEach((input) => {
      if (input.value === 'delete_event') return;
      input.checked = state.roleDemo.caps.includes(input.value);
    });
    renderRolePreview();
  }

  function renderRolePreview() {
    const name = state.roleDemo.name.trim() || 'Untitled role';
    const desc = state.roleDemo.description.trim() || 'No description yet.';
    setText('rolePreviewName', name);
    setText('rolePreviewDesc', desc);
    const dot = document.getElementById('rolePreviewDot');
    if (dot) dot.style.setProperty('--dot', state.roleDemo.color);
    const can = document.getElementById('roleCan');
    const cannot = document.getElementById('roleCannot');
    if (!can || !cannot) return;
    const selected = state.roleDemo.caps.filter((c) => CAP_LABELS[c] && c !== 'delete_event');
    can.innerHTML = selected.length
      ? selected.map((c) => `<span>${escapeHTML(CAP_LABELS[c])}</span>`).join('')
      : '<span>No capabilities yet</span>';
    const excluded = Object.keys(CAP_LABELS)
      .filter((c) => c !== 'delete_event' && !selected.includes(c))
      .map((c) => `<span>${escapeHTML(CAP_LABELS[c])}</span>`)
      .join('');
    cannot.innerHTML = excluded || '<span>Nothing — full role</span>';
  }

  /* ------------------------------------------------------------------------
     Prototype
     ------------------------------------------------------------------------ */
  function setupProto() {
    $$('[data-proto-view]').forEach((button) => {
      button.addEventListener('click', () => setProtoView(button.dataset.protoView));
    });
    const prev = document.querySelector('[data-proto-prev]');
    const next = document.querySelector('[data-proto-next]');
    const today = document.querySelector('[data-proto-today]');
    const add = document.querySelector('[data-demo-add]');

    if (prev) prev.addEventListener('click', () => shiftMonth(-1));
    if (next) next.addEventListener('click', () => shiftMonth(1));
    if (today) today.addEventListener('click', () => {
      state.proto.month = TODAY.slice(0, 7);
      queueSave();
      renderProto();
    });
    if (add) add.addEventListener('click', () => {
      showToast('Event creation is specified in section 03. This read-only preview keeps the spec honest.');
    });

    const calendar = document.getElementById('protoCalendar');
    const list = document.getElementById('protoList');
    const peek = document.getElementById('protoPeek');

    [calendar, list, peek].forEach((container) => {
      if (!container) return;
      container.addEventListener('click', (event) => {
        const open = event.target.closest('[data-demo-open]');
        if (open) {
          showToast('The event workspace is described in section 03. This preview is not the build.');
          return;
        }
        const item = event.target.closest('[data-event]');
        if (!item) return;
        state.proto.selected = item.dataset.event;
        queueSave();
        renderProto();
      });
    });
  }

  function setProtoView(view) {
    if (!['calendar', 'list'].includes(view)) return;
    state.proto.view = view;
    queueSave();
    renderProto();
  }

  function shiftMonth(delta) {
    const date = parseMonth(state.proto.month);
    date.setMonth(date.getMonth() + delta);
    state.proto.month = monthKey(date);
    queueSave();
    renderProto();
  }

  function renderProto() {
    const proto = document.getElementById('proto');
    if (!proto) return;
    const isList = state.proto.view === 'list';
    $$('[data-proto-view]').forEach((button) => {
      const active = button.dataset.protoView === state.proto.view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $$('[data-proto-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.protoPanel !== state.proto.view;
    });
    const label = document.getElementById('protoMonthLabel');
    if (label) label.textContent = isList ? 'All plans' : formatMonth(parseMonth(state.proto.month));
    ['[data-proto-prev]', '[data-proto-next]', '[data-proto-today]'].forEach((sel) => {
      const button = document.querySelector(sel);
      if (button) button.disabled = isList;
    });
    proto.classList.toggle('proto--list', isList);
    if (isList) renderProtoList();
    else renderProtoCalendar();
    renderProtoPeek();
  }

  function renderProtoCalendar() {
    const grid = document.getElementById('protoCalendar');
    if (!grid) return;
    const monthStart = parseMonth(state.proto.month);
    const offset = (monthStart.getDay() + 6) % 7; // Monday first
    const start = new Date(monthStart);
    start.setDate(1 - offset);
    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const iso = isoDate(date);
      const events = PROTO_EVENTS.filter((ev) => ev.start <= iso && ev.end >= iso)
        .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
      const isOut = date.getMonth() !== monthStart.getMonth();
      const isToday = iso === TODAY;
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      const classes = ['cal-day'];
      if (isOut) classes.push('is-out');
      if (isToday) classes.push('is-today');
      if (isWeekend) classes.push('is-weekend');
      const chips = events.slice(0, 3).map((ev) => {
        let segment = 'cal-chip--single';
        if (ev.start !== ev.end) {
          if (iso === ev.start) segment = 'cal-chip--start';
          else if (iso === ev.end) segment = 'cal-chip--end';
          else segment = 'cal-chip--mid';
        }
        const tone = ev.tone ? ` cal-chip--${ev.tone}` : '';
        const selected = state.proto.selected === ev.id ? ' is-selected' : '';
        const timeText = ev.start === ev.end
          ? 'All day'
          : (iso === ev.start ? 'Starts' : iso === ev.end ? 'Ends' : '');
        const time = timeText ? `<span class="chip-time">${timeText}</span>` : '';
        const dot = iso === ev.start || ev.start === ev.end
          ? `<span class="chip-dot" style="--dot:${ev.color}"></span>`
          : '';
        return `<button type="button" class="cal-chip ${segment}${tone}${selected}" data-event="${ev.id}">
          ${dot}<span class="chip-title">${escapeHTML(ev.title)}</span>${time}
        </button>`;
      }).join('');
      const more = events.length > 3 ? `<div class="cal-more">+${events.length - 3} more</div>` : '';
      const visibleText = [
        date.getDate(),
        ...events.slice(0, 3).map((ev) => `${ev.title} ${ev.start === ev.end ? 'All day' : iso === ev.start ? 'Starts' : iso === ev.end ? 'Ends' : ''}`.trim()),
        events.length > 3 ? `+${events.length - 3} more` : ''
      ].filter(Boolean).join(' ');
      const label = `${date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. ${visibleText}`;
      cells.push(`<div class="${classes.join(' ')}" role="gridcell">
        <span class="sr-only">${escapeHTML(label)}.</span>
        <span class="cal-day-num" aria-hidden="true">${date.getDate()}</span>${chips}${more}
      </div>`);
    }
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(`<div class="cal-week" role="row">${cells.slice(i, i + 7).join('')}</div>`);
    }
    grid.innerHTML = rows.join('');
  }

  function renderProtoList() {
    const container = document.getElementById('protoList');
    if (!container) return;
    const sorted = [...PROTO_EVENTS].sort((a, b) => a.start.localeCompare(b.start));
    const groups = new Map();
    sorted.forEach((event) => {
      const key = event.start.slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(event);
    });
    let html = '';
    groups.forEach((events, key) => {
      const date = parseMonth(key);
      html += `<div class="proto-list-group">${formatMonth(date)}</div>`;
      events.forEach((event) => {
        const start = parseISO(event.start);
        const day = String(start.getDate()).padStart(2, '0');
        const month = start.toLocaleDateString('en-GB', { month: 'short' });
        const selected = state.proto.selected === event.id ? ' is-selected' : '';
        const people = event.people.slice(0, 3).map((p) => avatarHTML(p, 'avatar--sm')).join('');
        const more = event.people.length > 3 ? `<span class="avatar avatar--sm avatar--more">+${event.people.length - 3}</span>` : '';
        html += `<button type="button" class="list-row${selected}" data-event="${event.id}">
          <span class="list-date"><strong>${day}</strong><span>${month}</span></span>
          <span class="list-event"><strong>${escapeHTML(event.title)}</strong><span>${event.start === event.end ? 'Single date' : 'Date range'}</span></span>
          <span><span class="role-pill"><span class="role-dot" style="--dot:${event.color}"></span>${escapeHTML(event.role)}</span></span>
          <span class="list-people"><span class="avatar-row">${people}${more}</span></span>
          <span class="list-next">${escapeHTML(event.next)}</span>
        </button>`;
      });
    });
    container.innerHTML = html;
  }

  function renderProtoPeek() {
    const peek = document.getElementById('protoPeek');
    if (!peek) return;
    const event = PROTO_EVENTS.find((ev) => ev.id === state.proto.selected) || PROTO_EVENTS[1];
    if (!event) {
      peek.innerHTML = '<div class="peek-empty">Select an event to see the plan.</div>';
      return;
    }
    const tasks = event.tasks.map((task) => `
      <div class="peek-task">
        <span class="status-dot status-dot--${task.status}"></span>
        <span>${escapeHTML(task.text)}</span>
        <em>${escapeHTML(task.owner)}</em>
      </div>`).join('');
    const people = event.people.slice(0, 4).map((p) => avatarHTML(p, 'avatar--sm')).join('');
    const more = event.people.length > 4 ? `<span class="avatar avatar--sm avatar--more">+${event.people.length - 4}</span>` : '';
    peek.innerHTML = `
      <div class="peek-kicker">
        <span class="micro-label">Event peek</span>
        <span class="peek-date">${escapeHTML(formatRange(event))}</span>
      </div>
      <h3 class="peek-title">${escapeHTML(event.title)}</h3>
      <div class="peek-meta">
        <span class="role-pill"><span class="role-dot" style="--dot:${event.color}"></span>${escapeHTML(event.role)}</span>
        <span class="tag">${event.start === event.end ? 'Single date' : 'Range'}</span>
      </div>
      <div class="peek-people">
        <div class="avatar-row">${people}${more}</div>
        <span>${event.people.length} organiser${event.people.length === 1 ? '' : 's'}</span>
      </div>
      <div class="peek-divider"></div>
      <p class="peek-section-label">Next up</p>
      ${tasks}
      <button type="button" class="btn btn--outline btn--small peek-btn" data-demo-open>Open event <svg class="icon"><use href="#i-arrow-right"/></svg></button>
    `;
  }

  /* ------------------------------------------------------------------------
     Sign-off
     ------------------------------------------------------------------------ */
  function setupSignoff() {
    const form = document.getElementById('signoffForm');
    const name = document.getElementById('signerName');
    const email = document.getElementById('signerEmail');
    const role = document.getElementById('signerRole');
    const signature = document.getElementById('signature');
    const confirmations = $$('#signoffForm input[type="checkbox"]');
    if (!form) return;

    const bind = (input, key) => {
      if (!input) return;
      input.addEventListener('input', () => {
        state.signoff[key] = input.value;
        if (key === 'signature') updateSignaturePreview();
        hideFormError();
        updateSignoffGate();
        queueSave();
      });
      input.addEventListener('change', () => {
        state.signoff[key] = input.value;
        if (key === 'signature') updateSignaturePreview();
        hideFormError();
        updateSignoffGate();
        queueSave();
      });
    };
    bind(name, 'name');
    bind(email, 'email');
    bind(role, 'role');
    bind(signature, 'signature');

    confirmations.forEach((input) => {
      input.addEventListener('change', () => {
        state.signoff.confirmed = confirmations.filter((c) => c.checked).map((c) => c.name);
        hideFormError();
        updateSignoffGate();
        queueSave();
      });
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      signSpecification();
    });

    const reopen = document.getElementById('reopenSpec');
    if (reopen) reopen.addEventListener('click', reopenSpecification);
    const reopenCert = document.getElementById('reopenSpecCertificate');
    if (reopenCert) reopenCert.addEventListener('click', reopenSpecification);
  }

  function syncSignoffForm() {
    const map = { signerName: 'name', signerEmail: 'email', signerRole: 'role', signature: 'signature' };
    Object.entries(map).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el) el.value = state.signoff[key] || '';
    });
    $$('#signoffForm input[type="checkbox"]').forEach((input) => {
      input.checked = state.signoff.confirmed.includes(input.name);
    });
    updateSignaturePreview();
  }

  function updateSignaturePreview() {
    const preview = document.getElementById('signaturePreview');
    const signature = document.getElementById('signature');
    if (!preview || !signature) return;
    const value = signature.value.trim();
    preview.textContent = value || 'Your signature';
    preview.classList.toggle('has-value', Boolean(value));
  }

  function emailValid(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim());
  }

  function identityComplete() {
    return state.signoff.name.trim().length >= 2
      && emailValid(state.signoff.email)
      && Boolean(state.signoff.role)
      && state.signoff.signature.trim().length >= 2;
  }

  function updateSignoffGate() {
    const approved = SECTION_IDS.filter((id) => state.sections[id].approved).length;
    const decisions = DECISION_KEYS.filter((key) => Boolean(state.decisions[key])).length;
    const confirmCount = state.signoff.confirmed.length;
    const gates = {
      sections: { ok: approved === SECTION_IDS.length, value: `${approved} / ${SECTION_IDS.length}` },
      decisions: { ok: decisions === DECISION_KEYS.length, value: `${decisions} / ${DECISION_KEYS.length}` },
      identity: { ok: identityComplete(), value: identityComplete() ? 'Complete' : 'Missing' },
      confirm: { ok: confirmCount === 4, value: `${confirmCount} / 4` }
    };
    Object.entries(gates).forEach(([key, gate]) => {
      const li = $(`[data-gate="${key}"]`);
      if (!li) return;
      li.classList.toggle('is-met', gate.ok);
      const strong = $('strong', li);
      if (strong) strong.textContent = gate.value;
    });
    setText('gateSections', `${approved} / ${SECTION_IDS.length}`);
    setText('gateDecisions', `${decisions} / ${DECISION_KEYS.length}`);
    setText('gateIdentity', identityComplete() ? 'Complete' : 'Missing');
    setText('gateConfirm', `${confirmCount} / 4`);
  }

  function showFormError(message) {
    const box = document.getElementById('signoffError');
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
    box.focus?.();
  }

  function hideFormError() {
    const box = document.getElementById('signoffError');
    if (box) box.hidden = true;
  }

  async function signSpecification() {
    if (state.signoff.signedAt) return;
    const approved = SECTION_IDS.filter((id) => state.sections[id].approved).length;
    const missing = [];
    if (approved !== SECTION_IDS.length) missing.push(`Approve all 10 sections before signing (${approved} of 10 complete).`);
    if (!identityComplete()) missing.push('Add your full name, a valid email, your role and a typed signature.');
    if (state.signoff.confirmed.length !== 4) missing.push('Check all four confirmations.');
    if (missing.length) {
      showFormError(missing.join(' '));
      const form = document.getElementById('signoffForm');
      if (form) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    state.signoff.signedAt = new Date().toISOString();
    state.signoff.id = makeRecordId();
    state.signoff.fingerprint = await computeFingerprint();
    saveNow();
    applySignedState();
    renderCertificate();
    const cert = document.getElementById('signedCertificate');
    if (cert) {
      cert.hidden = false;
      cert.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    showToast('Specification signed and locked in this browser.');
  }

  async function reopenSpecification() {
    const ok = await askConfirm({
      kicker: 'Reopen specification',
      title: 'Remove the signature?',
      body: 'The signed record in this browser will be replaced by a new draft. You will need to re-sign after making changes. Your section approvals and comments stay in place.',
      confirmLabel: 'Remove signature',
      danger: true
    });
    if (!ok) return;
    state.signoff.signedAt = null;
    state.signoff.id = null;
    state.signoff.fingerprint = null;
    state.signoff.confirmed = [];
    hideFormError();
    saveNow();
    applySignedState();
    renderCertificate();
    syncSignoffForm();
    updateSignoffGate();
    showToast('Signature removed. The specification is editable again.');
    const form = document.getElementById('signoffForm');
    if (form) form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function makeRecordId() {
    const date = new Date();
    const datePart = `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
    let random = '';
    try {
      const bytes = new Uint8Array(3);
      crypto.getRandomValues(bytes);
      random = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    } catch (err) {
      random = Math.random().toString(16).slice(2, 8).toUpperCase();
    }
    return `JLM-${datePart}-${random}`;
  }

  async function computeFingerprint() {
    const canonical = {
      document: 'Jollimo Product Specification',
      version: DOC_VERSION,
      revision: DOC_REVISION,
      sections: SECTION_IDS.map((id) => ({
        id,
        approved: Boolean(state.sections[id].approved),
        comment: state.sections[id].comment.trim()
      })),
      decisions: DECISION_KEYS.map((key) => ({ key, value: state.decisions[key] })),
      roleDemo: {
        name: state.roleDemo.name.trim(),
        description: state.roleDemo.description.trim(),
        color: state.roleDemo.color,
        caps: [...state.roleDemo.caps].sort()
      },
      signoff: {
        name: state.signoff.name.trim(),
        email: state.signoff.email.trim().toLowerCase(),
        role: state.signoff.role,
        signature: state.signoff.signature.trim(),
        signedAt: state.signoff.signedAt,
        id: state.signoff.id,
        confirmed: [...state.signoff.confirmed].sort()
      }
    };
    const text = JSON.stringify(canonical);
    let hex = '';
    try {
      const bytes = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (err) {
      hex = fnv1a(text);
    }
    return (hex.slice(0, 16).toUpperCase().match(/.{1,4}/g) || []).join(' ');
  }

  function fnv1a(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0').repeat(4);
  }

  function applySignedState() {
    const signed = Boolean(state.signoff.signedAt);
    document.body.classList.toggle('is-signed', signed);
    const status = document.getElementById('docStatus');
    if (status) {
      status.textContent = signed ? 'Signed' : 'Draft';
      status.classList.toggle('is-signed', signed);
    }
    const navSignoff = $('[data-nav="signoff"]');
    if (navSignoff) navSignoff.classList.toggle('is-signed', signed);
    setText('railFingerprint', signed ? `Signed · ${state.signoff.id || 'record'}` : 'Draft · not signed');
    document.title = signed ? 'Jollimo — Product Specification v1.0 (Signed)' : 'Jollimo — Product Specification v1.0';

    const lockSelectors = [
      '#roleName', '#roleDesc', '#roleReset',
      '#capList input', '#roleSwatches button',
      '.decision input[type="radio"]'
    ];
    lockSelectors.forEach((sel) => {
      $$(sel).forEach((el) => { el.disabled = signed; });
    });
    $$('[data-approve]').forEach((button) => { button.disabled = signed; });
    $$('[data-comment]').forEach((textarea) => {
      textarea.readOnly = signed;
      textarea.setAttribute('aria-readonly', String(signed));
    });

    const shell = document.getElementById('signoffShell');
    const cert = document.getElementById('signedCertificate');
    const formWrap = document.getElementById('signoffFormWrap');
    const reopen = document.getElementById('signoffReopen');
    if (signed) {
      if (shell) shell.hidden = true;
      if (formWrap) formWrap.hidden = true;
      if (cert) cert.hidden = false;
      if (reopen) reopen.hidden = true;
    } else {
      if (shell) shell.hidden = false;
      if (formWrap) formWrap.hidden = false;
      if (cert) cert.hidden = true;
      if (reopen) reopen.hidden = true;
    }
  }

  function renderCertificate() {
    const signed = Boolean(state.signoff.signedAt);
    const cert = document.getElementById('signedCertificate');
    if (!cert) return;
    if (!signed) {
      cert.hidden = true;
      return;
    }
    setText('certName', state.signoff.name || '—');
    setText('certEmail', state.signoff.email || '—');
    setText('certRole', ROLE_NAMES[state.signoff.role] || '—');
    setText('certDate', formatSignedAt(state.signoff.signedAt));
    setText('certId', state.signoff.id || '—');
    setText('certFingerprint', state.signoff.fingerprint || '—');
    setText('certSignature', state.signoff.signature || '—');
    cert.hidden = false;
  }

  /* ------------------------------------------------------------------------
     Requirements filter
     ------------------------------------------------------------------------ */
  function setupScrollRegions() {
    $$('.table-wrap, .req-table-wrap, .role-model, .code-card pre').forEach((el) => {
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', 'Scrollable content');
    });
  }

  function setupRequirements() {
    const search = document.getElementById('reqSearch');
    const buttons = $$('[data-req-filter]');
    if (!search) return;

    search.value = state.ui.reqSearch;
    buttons.forEach((button) => {
      button.classList.toggle('is-active', button.dataset.reqFilter === state.ui.reqFilter);
      button.addEventListener('click', () => {
        state.ui.reqFilter = button.dataset.reqFilter;
        buttons.forEach((b) => b.classList.toggle('is-active', b === button));
        filterRequirements();
        queueSave();
      });
    });
    search.addEventListener('input', () => {
      state.ui.reqSearch = search.value.slice(0, 80);
      filterRequirements();
      queueSave();
    });
    filterRequirements();
  }

  function filterRequirements() {
    const tbody = $('#reqTable tbody');
    if (!tbody) return;
    const query = state.ui.reqSearch.trim().toLowerCase();
    const priority = state.ui.reqFilter;
    let visible = 0;
    let currentGroup = null;
    let groupVisible = false;

    const finalizeGroup = () => {
      if (currentGroup) currentGroup.hidden = !groupVisible;
    };

    [...tbody.children].forEach((row) => {
      if (row.classList.contains('req-group')) {
        finalizeGroup();
        currentGroup = row;
        groupVisible = false;
        return;
      }
      const text = `${row.textContent} ${row.dataset.keywords || ''}`.toLowerCase();
      const matchText = !query || text.includes(query);
      const matchPriority = priority === 'all' || row.dataset.priority === priority;
      const show = matchText && matchPriority;
      row.hidden = !show;
      if (show) {
        visible += 1;
        groupVisible = true;
      }
    });
    finalizeGroup();

    const total = $$('#reqTable tbody tr[data-priority]').length;
    setText('reqCount', `${visible} of ${total} requirements`);
    const empty = document.getElementById('reqEmpty');
    if (empty) empty.hidden = visible !== 0;
  }

  /* ------------------------------------------------------------------------
     Navigation, chrome, mobile
     ------------------------------------------------------------------------ */
  function setupChrome() {
    const menu = document.getElementById('menuBtn');
    const scrim = document.getElementById('mobileScrim');
    const rail = document.getElementById('rail');
    const back = document.getElementById('backToTop');

    if (menu) menu.addEventListener('click', () => toggleRail());
    if (scrim) scrim.addEventListener('click', () => closeRail());
    if (rail) {
      rail.addEventListener('click', (event) => {
        if (event.target.closest('.nav-item')) closeRail();
      });
    }
    if (back) back.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    $$('[data-print]').forEach((button) => button.addEventListener('click', printDocument));
    $$('[data-export]').forEach((button) => button.addEventListener('click', exportReview));

    const importTrigger = $('[data-import-trigger]');
    const importFile = document.getElementById('importFile');
    if (importTrigger && importFile) {
      importTrigger.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', importReview);
    }

    const reset = document.getElementById('resetReview');
    if (reset) {
      reset.addEventListener('click', async () => {
        const ok = await askConfirm({
          kicker: 'Reset review',
          title: 'Clear this review?',
          body: 'All approvals, comments, decisions, prototype choices and any signature will be removed from this browser. This cannot be undone.',
          confirmLabel: 'Clear everything',
          danger: true
        });
        if (!ok) return;
        clearTimeout(saveTimer);
        saveTimer = null;
        try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* no-op */ }
        window.location.reload();
      });
    }

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && railOpen) closeRail();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (railOpen) closeRail();
      }
      if (event.key === 'Tab' && railOpen) trapRailFocus(event);
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('beforeunload', flushSave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
    onScroll();
    setInterval(refreshSaveLabel, 30000);
  }

  function toggleRail() {
    if (railOpen) closeRail();
    else openRail();
  }

  function openRail() {
    const rail = document.getElementById('rail');
    const scrim = document.getElementById('mobileScrim');
    const menu = document.getElementById('menuBtn');
    if (!rail) return;
    railOpen = true;
    rail.classList.add('is-open');
    if (scrim) scrim.classList.add('is-visible');
    if (menu) menu.setAttribute('aria-expanded', 'true');
    document.body.classList.add('rail-open');
    const first = $('.nav-item', rail);
    if (first) setTimeout(() => first.focus(), 120);
  }

  function closeRail(returnFocus = true) {
    const rail = document.getElementById('rail');
    const scrim = document.getElementById('mobileScrim');
    const menu = document.getElementById('menuBtn');
    if (!rail) return;
    railOpen = false;
    rail.classList.remove('is-open');
    if (scrim) scrim.classList.remove('is-visible');
    if (menu) {
      menu.setAttribute('aria-expanded', 'false');
      if (returnFocus) menu.focus();
    }
    document.body.classList.remove('rail-open');
  }

  function trapRailFocus(event) {
    const rail = document.getElementById('rail');
    if (!rail) return;
    const focusable = $$('a[href], button:not([disabled]), textarea, input, select', rail)
      .filter((el) => el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      const pct = height > 0 ? clamp((scrollTop / height) * 100, 0, 100) : 0;
      const progress = document.getElementById('readProgress');
      if (progress) progress.style.width = `${pct}%`;

      const topbar = document.getElementById('topbar');
      if (topbar) topbar.classList.toggle('is-stuck', scrollTop > 8);
      const back = document.getElementById('backToTop');
      if (back) back.classList.toggle('is-visible', scrollTop > 700);

      let current = 'brief';
      $$('.spec-section').forEach((section) => {
        if (section.getBoundingClientRect().top <= 130) current = section.id;
      });
      setActiveSection(current);
    });
  }

  function setActiveSection(id) {
    if (activeSection === id) return;
    activeSection = id;
    $$('[data-nav]').forEach((item) => {
      const active = item.dataset.nav === id;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    });
  }

  /* ------------------------------------------------------------------------
     Print / export / import
     ------------------------------------------------------------------------ */
  function printDocument() {
    buildPrintRecord();
    window.print();
  }

  function ensurePrintRecord() {
    let record = document.getElementById('printRecord');
    if (!record) {
      record = document.createElement('section');
      record.id = 'printRecord';
      record.className = 'print-record';
      const footer = $('.doc-footer');
      if (footer && footer.parentNode) footer.parentNode.insertBefore(record, footer);
      else $('.page')?.appendChild(record);
    }
    return record;
  }

  function buildPrintRecord() {
    const record = ensurePrintRecord();
    const approved = SECTION_IDS.filter((id) => state.sections[id].approved).length;
    const rows = SECTION_IDS.map((id) => {
      const s = state.sections[id];
      return `<tr><td>${escapeHTML(SECTION_TITLES[id])}</td><td>${s.approved ? 'Approved' : 'Not approved'}</td><td>${escapeHTML(s.comment || '—')}</td></tr>`;
    }).join('');
    const decisions = DECISION_KEYS.map((key) => {
      const fieldset = $(`.decision[data-decision="${key}"]`);
      const checked = fieldset ? $(`input[name="${key}"]:checked`, fieldset) : null;
      const label = checked ? checked.closest('.decision-option')?.querySelector('strong')?.textContent?.trim() : '—';
      return `<tr><td>${escapeHTML(key)}</td><td>${escapeHTML(label || '—')}</td></tr>`;
    }).join('');
    const signed = Boolean(state.signoff.signedAt);
    const signoff = signed
      ? `<p><strong>Signed by:</strong> ${escapeHTML(state.signoff.name)} · ${escapeHTML(state.signoff.email)} · ${escapeHTML(ROLE_NAMES[state.signoff.role] || state.signoff.role)}</p>
         <p><strong>Signed at:</strong> ${escapeHTML(formatSignedAt(state.signoff.signedAt))} · <strong>Record:</strong> ${escapeHTML(state.signoff.id || '—')}</p>
         <p><strong>Fingerprint:</strong> ${escapeHTML(state.signoff.fingerprint || '—')}</p>`
      : '<p><strong>Not signed.</strong> This printed copy is an unsigned draft.</p>';
    const comments = SECTION_IDS.filter((id) => state.sections[id].comment.trim())
      .map((id) => `<p class="print-comment"><strong>${escapeHTML(SECTION_TITLES[id])}</strong>${escapeHTML(state.sections[id].comment)}</p>`)
      .join('') || '<p>No section comments.</p>';

    record.innerHTML = `
      <h2>Review record</h2>
      <p>Jollimo product specification v1.0 · Revision ${DOC_REVISION} · Printed ${escapeHTML(new Date().toLocaleString('en-GB'))} · ${approved} of 10 sections approved.</p>
      <table><thead><tr><th>Section</th><th>Status</th><th>Comment</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="print-comments"><h3>Settled constraints</h3>
        <p><strong>Payment settlement:</strong> Stripe. Account and API keys already provisioned.</p>
        <p><strong>Hosting:</strong> Singapore. Vercel sin1; Supabase ap-southeast-1.</p>
      </div>
      <div class="print-comments"><h3>Decisions</h3><table><thead><tr><th>Decision</th><th>Selection</th></tr></thead><tbody>${decisions}</tbody></table></div>
      <div class="print-comments"><h3>Sign-off</h3>${signoff}</div>
      <div class="print-comments"><h3>Comments</h3>${comments}</div>
    `;
  }

  function exportReview() {
    const payload = {
      product: 'Jollimo',
      document: 'Product specification',
      docVersion: DOC_VERSION,
      revision: DOC_REVISION,
      exportedAt: new Date().toISOString(),
      status: state.signoff.signedAt ? 'signed' : 'draft',
      review: state,
      fingerprint: state.signoff.fingerprint || null
    };
    const date = new Date();
    const filename = `jollimo-spec-review-${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}.json`;
    downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json');
    showToast(state.signoff.signedAt ? 'Signed review pack exported.' : 'Draft review pack exported.');
  }

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function importReview(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const next = mergeState(parsed);
        state = next;
        saveNow();
        applyStateToUI();
        showToast('Review imported from file.');
      } catch (err) {
        showToast('That file could not be read as a Jollimo review pack.');
      }
      event.target.value = '';
    };
    reader.onerror = () => showToast('The file could not be opened.');
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------------
     Confirm dialog / toast
     ------------------------------------------------------------------------ */
  function askConfirm({ kicker = 'Confirm', title, body, confirmLabel = 'Continue', danger = false }) {
    const dialog = document.getElementById('confirmDialog');
    if (!dialog) return Promise.resolve(window.confirm(body || title || 'Continue?'));
    setText('confirmKicker', kicker);
    setText('confirmTitle', title || 'Are you sure?');
    setText('confirmBody', body || 'This action cannot be undone.');
    const action = document.getElementById('confirmAction');
    if (action) {
      action.textContent = confirmLabel;
      action.className = `btn ${danger ? 'btn--danger' : 'btn--solid'}`;
      action.type = 'button';
      action.onclick = () => dialog.close('confirm');
    }
    if (typeof dialog.showModal !== 'function') return Promise.resolve(window.confirm(body || title || 'Continue?'));
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      const onClose = () => {
        dialog.removeEventListener('close', onClose);
        resolve(dialog.returnValue === 'confirm');
      };
      dialog.addEventListener('close', onClose);
    });
  }

  function setupDialog() {
    const dialog = document.getElementById('confirmDialog');
    if (!dialog) return;
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX <= rect.right
        && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) dialog.close('cancel');
    });
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3200);
  }

  /* ------------------------------------------------------------------------
     Apply state
     ------------------------------------------------------------------------ */
  function applyStateToUI() {
    $$('[data-review-block]').forEach((block) => {
      const id = block.dataset.reviewBlock;
      const textarea = $('[data-comment]', block);
      if (textarea) {
        textarea.value = state.sections[id].comment || '';
        autoGrow(textarea);
      }
    });
    syncDecisions();
    syncRoleForm();
    syncSignoffForm();
    updateProgress();
    updateSignoffGate();
    applySignedState();
    renderCertificate();
    const search = document.getElementById('reqSearch');
    if (search) search.value = state.ui.reqSearch;
    $$('[data-req-filter]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.reqFilter === state.ui.reqFilter);
    });
    filterRequirements();
    renderProto();
    setSaveUI(lastSavedAt ? 'saved' : 'idle');
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function maybeConfirmFromQuery() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('signoff') !== 'confirm') return false;
    const name = (params.get('name') || '').trim();
    const email = (params.get('email') || '').trim();
    const role = (params.get('role') || '').trim();
    const signature = (params.get('sig') || name).trim();
    const allowedRoles = ['product-owner', 'co-owner', 'stakeholder', 'build-lead'];
    if (name.length < 2 || !emailValid(email) || !allowedRoles.includes(role) || signature.length < 2) return false;

    SECTION_IDS.forEach((id) => { state.sections[id].approved = true; });
    state.signoff.name = name;
    state.signoff.email = email;
    state.signoff.role = role;
    state.signoff.signature = signature;
    state.signoff.confirmed = ['confirmScope', 'confirmRoles', 'confirmBrand', 'confirmBuild'];
    state.signoff.signedAt = null;
    state.signoff.id = null;
    state.signoff.fingerprint = null;

    syncSignoffForm();
    updateProgress();
    updateSignoffGate();
    applySignedState();
    try {
      const clean = new URL(window.location.href);
      clean.search = '';
      window.history.replaceState({}, '', clean.pathname + clean.hash);
    } catch (err) { /* no-op */ }
    signSpecification();
    return true;
  }

  function init() {
    const loaded = loadState();
    state = loaded.state;
    if (!loaded.existed && window.matchMedia('(max-width: 768px)').matches) state.proto.view = 'list';
    lastSavedAt = state.savedAt ? new Date(state.savedAt) : null;
    saveStatus = loaded.existed ? 'saved' : 'idle';

    setupReview();
    setupDecisions();
    setupRoleBuilder();
    setupProto();
    setupSignoff();
    setupRequirements();
    setupChrome();
    setupDialog();
    setupScrollRegions();
    applyStateToUI();

    if (loaded.error) {
      setSaveUI('error');
      showToast('Browser storage is blocked. This review will not persist.');
    } else if (loaded.existed) {
      setSaveUI('saved');
    }

    if (window.location.hash) {
      const id = window.location.hash.slice(1);
      const target = document.getElementById(id);
      if (target) setTimeout(() => target.scrollIntoView({ block: 'start' }), 60);
    }

    maybeConfirmFromQuery();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
