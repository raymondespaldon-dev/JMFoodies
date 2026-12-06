// Time picker — the clock companion to datepicker.js.
//
// Same contract and visual language as mountDatePicker: a trigger button opens
// a `uc-dp-panel`, a draft is edited in the panel, Done commits, Clear empties.
// Values stay 24-hour "HH:MM" end to end, matching Postgres `time`.
//
// The hour and minute dials are real text inputs: the arrow buttons step by one,
// but staff can also click a dial and type the exact value ("09" or "00").
//
// Native <input type="time"> was replaced because Chrome draws that popover
// itself (blue columns, unaware of the app palette) and it cannot be themed.

const pad = n => String(n).padStart(2, '0');

/** "HH:MM[:SS]" -> { h12, min, pm } */
export function parseTime(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const min = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(min) || hours > 23 || min > 59) return null;
  return { h12: hours % 12 === 0 ? 12 : hours % 12, min, pm: hours >= 12 };
}

/** "09:00" -> "9:00 AM" */
export function formatTime(value) {
  const time = parseTime(value);
  return time ? `${time.h12}:${pad(time.min)} ${time.pm ? 'PM' : 'AM'}` : '';
}

const to24 = ({ h12, min, pm }) => `${pad(pm ? (h12 % 12) + 12 : h12 % 12)}:${pad(min)}`;

// Quick picks adapt to past habits: most-used times first, then these defaults.
const QUICK_DEFAULTS = ['08:00', '09:00', '13:00', '15:30'];
const HABIT_KEY = 'jm.timeHabits';

/** Stored usage counts, or {} when storage is empty, blocked or corrupt. */
function readHabits() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HABIT_KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Record one confirmed time (quick pick, Done, or a submitted booking). */
export function recordTimeHabit(value) {
  if (!parseTime(value)) return;
  const habits = readHabits();
  habits[value] = (Number(habits[value]) || 0) + 1;
  try {
    localStorage.setItem(HABIT_KEY, JSON.stringify(habits));
  } catch {
    /* blocked or full storage: habits are a nicety, never break the picker */
  }
}

/** Four picks: highest usage first, then defaults, no duplicates. */
function quickPicks() {
  const habits = readHabits();
  const used = Object.keys(habits)
    .filter(value => parseTime(value))
    .sort((a, b) => (Number(habits[b]) || 0) - (Number(habits[a]) || 0))
    .slice(0, 4);
  for (const value of QUICK_DEFAULTS) {
    if (used.length >= 4) break;
    if (!used.includes(value)) used.push(value);
  }
  return used.map(value => [value, formatTime(value)]);
}

const chevron = up => `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 ${up ? '15l6-6 6 6' : '9l6 6 6-6'}"/></svg>`;

/**
 * @param {HTMLElement} trigger
 * @param {{ value?: string, label?: string, onChange?: (value: string) => void }} [options]
 */
export function mountTimePicker(trigger, options = {}) {
  const { label = 'Choose time', onChange = () => {} } = options;

  let committed = parseTime(options.value) ? options.value : '';
  let draft = parseTime(committed) || { h12: 9, min: 0, pm: false };
  let panel = null;

  function buildPanel() {
    const el = document.createElement('div');
    el.className = 'uc-dp-panel uc-tp-panel';
    el.setAttribute('role', 'dialog');
    el.tabIndex = -1;
    el.setAttribute('aria-label', label);
    el.innerHTML = `
      <div class="uc-dp-head"><span class="uc-tp-title">${label}</span></div>
      <div class="uc-tp-dials">
        <button type="button" class="uc-tp-step" data-step="h" data-dir="1" aria-label="Increase hour">${chevron(true)}</button>
        <button type="button" class="uc-tp-step" data-step="m" data-dir="1" aria-label="Increase minute">${chevron(true)}</button>
        <input type="text" class="uc-tp-box" data-box="h" role="spinbutton" inputmode="numeric" autocomplete="off" maxlength="2" aria-label="Hour, type 1 to 12" aria-valuemin="1" aria-valuemax="12">
        <input type="text" class="uc-tp-box" data-box="m" role="spinbutton" inputmode="numeric" autocomplete="off" maxlength="2" aria-label="Minute, type 0 to 59" aria-valuemin="0" aria-valuemax="59">
        <div class="uc-tp-meridiem" role="group" aria-label="AM or PM">
          <button type="button" data-p="am">AM</button>
          <button type="button" data-p="pm">PM</button>
        </div>
        <button type="button" class="uc-tp-step" data-step="h" data-dir="-1" aria-label="Decrease hour">${chevron(false)}</button>
        <button type="button" class="uc-tp-step" data-step="m" data-dir="-1" aria-label="Decrease minute">${chevron(false)}</button>
      </div>
      <div class="uc-tp-quick" role="group" aria-label="Quick picks">
        ${quickPicks().map(([value, text]) => `<button type="button" data-quick="${value}">${text}</button>`).join('')}
      </div>
      <div class="uc-dp-footer">
        <button type="button" class="uc-dp-remove" data-clear>Clear</button>
        <button type="button" class="uc-dp-confirm" data-done>Done</button>
      </div>`;
    return el;
  }

  const shift = (part, direction) => {
    if (part === 'h') {
      const next = draft.h12 + direction;
      return { ...draft, h12: next > 12 ? 1 : next < 1 ? 12 : next };
    }
    return { ...draft, min: (draft.min + direction + 60) % 60 };
  };

  /** Clamp whatever was typed into a dial back into its range. */
  function readBox(box) {
    const digits = box.value.replace(/\D/g, '').slice(0, 2);
    if (!digits) return null;
    const value = Number(digits);
    return box.dataset.box === 'h'
      ? Math.min(12, Math.max(1, value))
      : Math.min(59, Math.max(0, value));
  }

  /** Commit the typed digits into the draft, then repaint the dial. */
  function writeBox(box) {
    const value = readBox(box);
    if (value !== null) {
      draft = box.dataset.box === 'h' ? { ...draft, h12: value } : { ...draft, min: value };
    }
    box.value = pad(box.dataset.box === 'h' ? draft.h12 : draft.min);
    paint();
  }

  function paint() {
    const hourBox = panel.querySelector('[data-box="h"]');
    const minuteBox = panel.querySelector('[data-box="m"]');
    // Never rewrite the dial being typed into; it would fight the caret.
    if (document.activeElement !== hourBox) hourBox.value = pad(draft.h12);
    hourBox.setAttribute('aria-valuenow', String(draft.h12));
    if (document.activeElement !== minuteBox) minuteBox.value = pad(draft.min);
    minuteBox.setAttribute('aria-valuenow', String(draft.min));
    panel.querySelectorAll('[data-p]').forEach(button => {
      const on = button.dataset.p === (draft.pm ? 'pm' : 'am');
      button.classList.toggle('is-selected', on);
      button.setAttribute('aria-pressed', String(on));
    });
  }

  function commit(value) {
    // Only confirmed times feed the habits: quick picks and Done. Clear ('') is not a habit.
    if (value) recordTimeHabit(value);
    committed = value;
    onChange(committed);
    close();
  }

  function onPanelClick(event) {
    const step = event.target.closest('[data-step]');
    if (step) {
      draft = shift(step.dataset.step, Number(step.dataset.dir));
      paint();
      return;
    }
    const meridiem = event.target.closest('[data-p]');
    if (meridiem) {
      draft = { ...draft, pm: meridiem.dataset.p === 'pm' };
      paint();
      return;
    }
    const quick = event.target.closest('[data-quick]');
    if (quick) { commit(quick.dataset.quick); return; }
    if (event.target.closest('[data-done]')) { commit(to24(draft)); return; }
    if (event.target.closest('[data-clear]')) commit('');
  }

  function onPanelInput(event) {
    const box = event.target.closest('[data-box]');
    if (!box) return;
    const digits = box.value.replace(/\D/g, '').slice(0, 2);
    if (digits !== box.value) box.value = digits;
  }

  function onPanelFocusIn(event) {
    const box = event.target.closest('[data-box]');
    // Select the current value so typing replaces it instead of appending.
    if (box) box.select();
  }

  function onPanelFocusOut(event) {
    const box = event.target.closest('[data-box]');
    if (box && box.isConnected) writeBox(box);
  }

  function onPanelChange(event) {
    const box = event.target.closest('[data-box]');
    if (box) writeBox(box);
  }

  function onPanelKeydown(event) {
    const box = event.target.closest('[data-box]');
    if (!box) return;
    const part = box.dataset.box;
    if (event.key === 'Enter') {
      // Enter would otherwise close over an unformatted "9" as "9".
      event.preventDefault();
      writeBox(box);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      draft = shift(part, event.key === 'ArrowUp' ? 1 : -1);
      paint();
    } else if (event.key === 'Home') {
      event.preventDefault();
      draft = part === 'h' ? { ...draft, h12: 1 } : { ...draft, min: 0 };
      paint();
    } else if (event.key === 'End') {
      event.preventDefault();
      draft = part === 'h' ? { ...draft, h12: 12 } : { ...draft, min: 59 };
      paint();
    }
  }

  function place() {
    if (!panel) return;
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth || 268;
    const height = panel.offsetHeight || 330;
    const gutter = 12;
    const left = Math.min(Math.max(gutter, rect.left), window.innerWidth - width - gutter);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - gutter && rect.top - height - 8 > gutter) {
      top = rect.top - height - 8;
    }
    panel.style.left = `${Math.round(left)}px`;
    const maxTop = Math.max(gutter, window.innerHeight - height - gutter);
    panel.style.top = `${Math.round(Math.min(Math.max(gutter, top), maxTop))}px`;
  }

  function onKeydown(event) {
    if (event.key === 'Escape') close();
  }

  function onPointerDown(event) {
    if (!panel) return;
    if (panel.contains(event.target) || trigger.contains(event.target)) return;
    close(false);
  }

  function open() {
    if (panel) return;
    draft = parseTime(committed) || { h12: 9, min: 0, pm: false };
    panel = buildPanel();
    document.body.appendChild(panel);
    paint();
    place();
    trigger.setAttribute('aria-expanded', 'true');
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('keydown', onPanelKeydown);
    panel.addEventListener('input', onPanelInput);
    panel.addEventListener('focusin', onPanelFocusIn);
    panel.addEventListener('focusout', onPanelFocusOut);
    panel.addEventListener('change', onPanelChange);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    // Focus the panel, not the hour box: focusing the input would select its
    // value on open. The box still takes focus on click or Tab.
    panel.focus({ preventScroll: true });
  }

  function close(restoreFocus = true) {
    if (!panel) return;
    panel.removeEventListener('click', onPanelClick);
    panel.removeEventListener('keydown', onPanelKeydown);
    panel.removeEventListener('input', onPanelInput);
    panel.removeEventListener('focusin', onPanelFocusIn);
    panel.removeEventListener('focusout', onPanelFocusOut);
    panel.removeEventListener('change', onPanelChange);
    panel.remove();
    panel = null;
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKeydown);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => (panel ? close() : open()));

  return {
    open,
    close,
    setValue(value) {
      committed = parseTime(value) ? value : '';
      onChange(committed);
    },
    getValue: () => committed
  };
}
