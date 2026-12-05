// UCIMS-style date picker — vanilla JS port.
//
// Ported from the Laravel/React component at
//   C:\Users\Gina\ucims-laravel\resources\js\components\date-picker.jsx
// and its stylesheet resources/css/date-picker.css.
//
// Behaviour kept from the original:
//   · ISO (YYYY-MM-DD) values end to end.
//   · Monday-first weekday row, fixed 6-row (42 cell) grid.
//   · Out-of-month days are shown but greyed.
//   · Selected day is a filled circle; today is a soft inset ring.
//   · Footer: Remove · Done. Done is disabled until a day is picked; Done commits
//     the draft. Remove clears the committed selection. Escape / outside-pointer
//     discard the draft and restore the committed value. (No "No date selected"
//     pill; no separate Cancel button in shipped code.)
//   · Arrow keys move a day/week, Home/End jump to week edges,
//     PageUp/PageDown change month, Escape closes.
//
// Deliberate difference: the panel never offers dates before `min`, because a
// catering booking cannot be in the past (the server also enforces this with
// EVENT_DATE_PAST). No other rule — notice period, cut-off, blackout dates —
// is faked here.

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const pad = n => String(n).padStart(2, '0');

export const toISO = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function parseISO(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export const todayISO = () => toISO(new Date());

/** "Nov 24, 2026" — en-PH, as in the UCIMS picker. */
export function formatHuman(value) {
  const date = parseISO(value);
  return date
    ? date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
    : '';
}

const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const startOfMonth = date => new Date(date.getFullYear(), date.getMonth(), 1);
const startOfWeek = date => addDays(date, -((date.getDay() + 6) % 7));
const sameDay = (a, b) => Boolean(a && b)
  && a.getFullYear() === b.getFullYear()
  && a.getMonth() === b.getMonth()
  && a.getDate() === b.getDate();

function shiftMonth(date, months) {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const daysInTarget = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), daysInTarget));
}

const chevron = direction => `<svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M${direction === 'prev' ? 15 : 9} 6l${direction === 'prev' ? '-6 6 6' : '6 6-6'} 6"/></svg>`;

const iconX = '<svg viewBox="0 0 24 24" aria-hidden="true" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * Mount the picker on a trigger button.
 *
 * @param {HTMLElement} trigger  button that opens the panel
 * @param {{
 *   value?: string,      // ISO date currently committed
 *   min?: string,        // ISO date; earlier days are disabled
 *   onChange?: (iso: string) => void
 * }} [options]
 * @returns {{ open: Function, close: Function, setValue: Function, getValue: Function }}
 */
export function mountDatePicker(trigger, options = {}) {
  const { min = todayISO(), onChange = () => {} } = options;

  let committed = parseISO(options.value) ? options.value : '';
  let draft = committed;
  const startView = parseISO(options.view) || new Date();
  let view = startOfMonth(parseISO(draft) || startView);
  let focused = draft || options.view || options.value || todayISO();
  let mode = 'days'; // 'days' | 'months' | 'years'
  let panel = null;

  const minDate = parseISO(min) ? startOfDay(parseISO(min)) : null;
  const isDisabled = date => Boolean(minDate && date < minDate);

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function buildPanel() {
    const el = document.createElement('div');
    el.className = 'uc-dp-panel';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-label', 'Choose event date');
    el.innerHTML = `
      <div class="uc-dp-head">
        <span class="uc-dp-title-row" aria-live="polite">
          <button type="button" class="uc-dp-title-btn" data-drill="months" aria-label="Choose month"></button>
          <button type="button" class="uc-dp-title-btn" data-drill="years" aria-label="Choose year"></button>
        </span>
        <span class="uc-dp-navs">
          <button type="button" class="uc-dp-nav" data-nav="-1" aria-label="Previous month">${chevron('prev')}</button>
          <button type="button" class="uc-dp-nav" data-nav="1" aria-label="Next month">${chevron('next')}</button>
        </span>
      </div>
      <div class="uc-dp-mode-grid" hidden></div>
      <div class="uc-dp-weekdays" aria-hidden="true">${WEEKDAYS.map(day => `<span>${day}</span>`).join('')}</div>
      <div class="uc-dp-grid" role="grid" aria-label="Event date"></div>
      <div class="uc-dp-footer">
        <button type="button" class="uc-dp-remove">Remove</button>
        <button type="button" class="uc-dp-confirm" disabled>Done</button>
      </div>`;
    return el;
  }

  function cells() {
    const start = startOfWeek(startOfMonth(view));
    return Array.from({ length: 42 }, (_, index) => {
      const date = addDays(start, index);
      return { date, iso: toISO(date), outside: date.getMonth() !== view.getMonth() };
    });
  }

  function renderGrid() {
    const grid = panel.querySelector('.uc-dp-grid');
    const today = new Date();
    const selected = parseISO(draft);

    const allCells = cells();
    const rows = [];
    for (let i = 0; i < allCells.length; i += 7) {
      const rowHtml = allCells.slice(i, i + 7).map(({ date, iso, outside }) => {
        const classes = ['uc-dp-day'];
        if (outside) classes.push('is-outside');
        if (sameDay(date, today)) classes.push('is-today');
        if (sameDay(date, selected)) classes.push('is-selected');
        const label = date.toLocaleDateString('en-PH', {
          weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
        });
        return `<button type="button" class="${classes.join(' ')}" data-date="${iso}" role="gridcell"
          aria-selected="${sameDay(date, selected)}" aria-label="${label}"
          ${isDisabled(date) ? 'disabled' : ''} tabindex="-1">${date.getDate()}</button>`;
      }).join('');
      rows.push(`<div role="row">${rowHtml}</div>`);
    }
    grid.innerHTML = rows.join('');

    // Roving tabindex: one reachable cell, the one the keyboard is on.
    const buttons = [...grid.querySelectorAll('.uc-dp-day:not(:disabled)')];
    const target = buttons.find(button => button.dataset.date === focused) || buttons[0];
    if (target) {
      target.tabIndex = 0;
      focused = target.dataset.date;
    }
  }

  function renderFooter() {
    panel.querySelector('.uc-dp-confirm').disabled = !draft;
  }

  function renderModeGrid() {
    const wrap = panel.querySelector('.uc-dp-mode-grid');
    const weekdays = panel.querySelector('.uc-dp-weekdays');
    const grid = panel.querySelector('.uc-dp-grid');
    const isDays = mode === 'days';

    weekdays.hidden = !isDays;
    grid.hidden = !isDays;
    wrap.hidden = isDays;
    if (isDays) return;

    const today = new Date();
    const picked = parseISO(draft) || view;
    let cellsHtml;
    if (mode === 'months') {
      cellsHtml = MONTHS.map((name, i) => {
        const cls = ['uc-dp-cell'];
        if (picked.getMonth() === i) cls.push('is-selected');
        if (today.getMonth() === i) cls.push('is-current');
        return `<button type="button" class="${cls.join(' ')}" data-pick-month="${i}">${name}</button>`;
      }).join('');
    } else {
      const base = Math.floor(view.getFullYear() / 12) * 12;
      cellsHtml = Array.from({ length: 12 }, (_, i) => {
        const year = base + i;
        const cls = ['uc-dp-cell'];
        if (picked.getFullYear() === year) cls.push('is-selected');
        if (today.getFullYear() === year) cls.push('is-current');
        const disabled = minDate && year < minDate.getFullYear();
        return `<button type="button" class="${cls.join(' ')}" data-pick-year="${year}" ${disabled ? 'disabled' : ''}>${year}</button>`;
      }).join('');
    }
    wrap.innerHTML = cellsHtml;
  }

  function render() {
    panel.querySelector('[data-drill="months"]').textContent = MONTHS[view.getMonth()].slice(0, 3);
    panel.querySelector('[data-drill="years"]').textContent = view.getFullYear();
    renderModeGrid();
    renderGrid();
    renderFooter();
  }

  function place() {
    if (!panel) return;
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth || 344;
    const height = panel.offsetHeight || 380;
    const gutter = 12;

    let left = Math.min(Math.max(gutter, rect.left), window.innerWidth - width - gutter);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - gutter && rect.top - height - 8 > gutter) {
      top = rect.top - height - 8;
    }

    panel.style.left = `${Math.round(left)}px`;
    // Keep the whole panel on screen even when the trigger sits near an edge.
    const maxTop = Math.max(gutter, window.innerHeight - height - gutter);
    panel.style.top = `${Math.round(Math.min(Math.max(gutter, top), maxTop))}px`;
  }

  function moveFocus(date) {
    focused = toISO(date);
    if (date.getMonth() !== view.getMonth() || date.getFullYear() !== view.getFullYear()) {
      view = startOfMonth(date);
      render();
    } else {
      const grid = panel.querySelector('.uc-dp-grid');
      grid.querySelectorAll('.uc-dp-day').forEach(button => {
        button.tabIndex = button.dataset.date === focused ? 0 : -1;
      });
    }
    panel.querySelector(`[data-date="${focused}"]`)?.focus();
  }

  function onPanelClick(event) {
    const drill = event.target.closest('[data-drill]');
    if (drill) {
      mode = drill.dataset.drill;
      render();
      panel.querySelector('.uc-dp-mode-grid .uc-dp-cell:not(:disabled)')?.focus();
      return;
    }

    const pickMonth = event.target.closest('[data-pick-month]');
    if (pickMonth) {
      view = new Date(view.getFullYear(), Number(pickMonth.dataset.pickMonth), 1);
      mode = 'days';
      focused = toISO(view);
      render();
      return;
    }

    const pickYear = event.target.closest('[data-pick-year]');
    if (pickYear) {
      view = new Date(Number(pickYear.dataset.pickYear), view.getMonth(), 1);
      mode = 'months';
      focused = toISO(view);
      render();
      panel.querySelector('.uc-dp-mode-grid .uc-dp-cell:not(:disabled)')?.focus();
      return;
    }

    const nav = event.target.closest('[data-nav]');
    if (nav) {
      const step = Number(nav.dataset.nav);
      if (mode === 'years') {
        view = new Date(view.getFullYear() + step * 12, view.getMonth(), 1);
      } else if (mode === 'months') {
        view = new Date(view.getFullYear() + step, view.getMonth(), 1);
      } else {
        view = new Date(view.getFullYear(), view.getMonth() + step, 1);
      }
      const target = new Date(view.getFullYear(), view.getMonth(), 1);
      if (minDate && target < minDate) target.setDate(minDate.getDate());
      focused = toISO(target);
      render();
      if (mode === 'days') panel.querySelector('.uc-dp-grid .uc-dp-day:not(:disabled)')?.focus();
      else panel.querySelector('.uc-dp-mode-grid .uc-dp-cell:not(:disabled)')?.focus();
      return;
    }

    const day = event.target.closest('.uc-dp-day');
    if (day && !day.disabled) {
      draft = day.dataset.date;
      const parsed = parseISO(draft);
      focused = draft;
      if (parsed.getMonth() !== view.getMonth()) view = startOfMonth(parsed);
      render();
      panel.querySelector(`[data-date="${draft}"]`)?.focus();
      return;
    }

    if (event.target.closest('.uc-dp-remove')) {
      draft = '';
      committed = '';
      onChange('');
      render();
      close();
      return;
    }

    if (event.target.closest('.uc-dp-confirm') && draft) {
      committed = draft;
      onChange(committed);
      close();
    }
  }

  function onPanelKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      draft = committed;
      close();
      return;
    }

    if (event.key === 'Tab') {
      const focusable = [...panel.querySelectorAll('button:not(:disabled)')];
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
      return;
    }

    const base = parseISO(focused) || parseISO(draft) || minDate || new Date();
    let next = null;
    switch (event.key) {
      case 'ArrowLeft': next = addDays(base, -1); break;
      case 'ArrowRight': next = addDays(base, 1); break;
      case 'ArrowUp': next = addDays(base, -7); break;
      case 'ArrowDown': next = addDays(base, 7); break;
      case 'Home': next = startOfWeek(base); break;
      case 'End': next = addDays(startOfWeek(base), 6); break;
      case 'PageUp': next = shiftMonth(base, -1); break;
      case 'PageDown': next = shiftMonth(base, 1); break;
      default: return;
    }

    event.preventDefault();
    if (isDisabled(next)) return;
    moveFocus(next);
  }

  function onDocumentPointerDown(event) {
    if (!panel) return;
    if (panel.contains(event.target) || trigger.contains(event.target)) return;
    draft = committed;
    // Do not pull focus back to the trigger: the click is going somewhere else.
    close(false);
  }

  function onViewportChange(event) {
    if (!panel) return;
    if (event?.type === 'scroll' && panel.contains(event.target)) return;
    place();
  }

  function open() {
    if (panel) return;
    mode = 'days';
    committed = parseISO(committed) ? committed : '';
    draft = committed;
    // Open on the committed value, else today — never on `min` (which would
    // jump to 2000 for a console filter that allows old dates).
    const today = startOfDay(new Date());
    focused = draft || options.view || options.value ||
      (minDate && today < minDate ? toISO(minDate) : todayISO());
    view = startOfMonth(parseISO(focused) || startView);

    panel = buildPanel();
    // Append inside a modal <dialog> (not body) so the panel isn't inert; a
    // fixed-position panel still overlays regardless of the host. (dialog.booking-drawer)
    (trigger.closest('dialog') || document.body).appendChild(panel);
    render();
    place();

    trigger.setAttribute('aria-expanded', 'true');

    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('keydown', onPanelKeydown);
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);

    const cell = panel.querySelector(`[data-date="${focused}"]`)
      || panel.querySelector('.uc-dp-grid .uc-dp-day:not(:disabled)');
    cell?.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!panel) return;
    mode = 'days';
    panel.remove();
    panel = null;
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('scroll', onViewportChange, true);
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');

  trigger.addEventListener('click', () => {
    if (panel) {
      draft = committed;
      close(false);
    } else {
      open();
    }
  });

  return {
    open,
    close,
    setValue(value) {
      committed = parseISO(value) ? value : '';
      draft = committed;
      onChange(committed);
    },
    getValue: () => committed
  };
}
