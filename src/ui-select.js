// Custom dropdown (listbox) enhancement for native <select> elements.
// Contract: .orca/specs/ui-contract.md §3
//
// One component for every form select. Long lists (or selects opted in with
// data-search="true") get an inline search field at the top of the menu.

/**
 * Enhance every <select> inside `root` (or `root` itself if it is a select).
 * Idempotent; safe on detached/absent nodes. Native stays authoritative.
 * @param {Document|Element|null} [root]
 */
export function enhanceSelects(root = document) {
  const nodes = root.matches?.('select') ? [root] : [...(root.querySelectorAll?.('select') || [])];
  nodes.forEach(enhance);
  return root;
}

let csCounter = 0;
const SEARCH_THRESHOLD = 10;

function enhance(native) {
  // SPA re-renders keep data-cs-ready on a fresh <select> whose wrapper/listeners
  // were discarded, so only skip when the live .cs wrapper is still present.
  if (!native || (native.dataset.csReady === '1' && native.parentElement?.classList.contains('cs'))) return;
  native.dataset.csReady = '1';

  const wrap = document.createElement('div'); wrap.className = 'cs'; wrap.dataset.open = 'false';
  const widgetId = 'cs-' + (++csCounter);
  native.classList.add('cs-native');
  native.setAttribute('aria-hidden', 'true');
  native.tabIndex = -1;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');

  const value = document.createElement('span'); value.className = 'cs-value';
  const caret = document.createElement('span'); caret.className = 'cs-caret'; caret.setAttribute('aria-hidden', 'true');
  caret.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  trigger.append(value, caret);

  const menu = document.createElement('div');
  menu.className = 'cs-menu';
  menu.setAttribute('role', 'listbox');
  menu.id = widgetId + '-menu';
  menu.hidden = true;
  trigger.setAttribute('aria-controls', menu.id);

  const search = document.createElement('input');
  search.type = 'search';
  search.className = 'cs-search';
  search.placeholder = 'Search options';
  search.setAttribute('aria-label', 'Search options');
  search.setAttribute('aria-controls', menu.id);
  search.autocomplete = 'off';

  native.parentNode.insertBefore(wrap, native);
  wrap.append(native, trigger, menu);

  const options = () => [...native.options];
  const wantsSearch = () => native.dataset.search === 'true' || options().length > SEARCH_THRESHOLD;
  const visibleRows = () => [...menu.querySelectorAll('.cs-option')].filter(row => !row.hidden);
  let active = Math.max(0, native.selectedIndex);

  const setActive = i => {
    const rows = visibleRows();
    if (!rows.length) {
      active = -1;
      trigger.removeAttribute('aria-activedescendant');
      search.removeAttribute('aria-activedescendant');
      return;
    }
    active = Math.max(0, Math.min(i, rows.length - 1));
    menu.querySelectorAll('.cs-option').forEach(row => row.classList.remove('is-active'));
    rows[active].classList.add('is-active');
    rows[active].scrollIntoView({ block: 'nearest' });
    if (!menu.hidden) {
      const owner = search.value && document.activeElement === search ? search : trigger;
      owner.setAttribute('aria-activedescendant', rows[active].id);
    }
  };

  // Accessible name = field label + current value. WCAG 2.5.3 (visible text in
  // name) needs the value, 4.1.2 needs the value exposed; keep both, re-synced.
  const fieldLabel = () => {
    const labels = native.labels;
    if (labels && labels.length) {
      const c = labels[0].cloneNode(true);
      c.querySelectorAll('select,.cs').forEach(n => n.remove());
      const t = c.textContent.trim();
      if (t) return t;
    }
    const aria = native.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    const by = native.getAttribute('aria-labelledby');
    if (by) { const el = document.getElementById(by); if (el) return el.textContent.trim(); }
    return native.name ? native.name.replace(/_/g, ' ') : '';
  };

  const syncName = () => {
    const val = value.textContent.trim();
    const name = [fieldLabel(), val].filter(Boolean).join(' ').trim();
    if (name) trigger.setAttribute('aria-label', name);
  };

  const sync = () => {
    const opts = options();
    value.textContent = opts[native.selectedIndex]?.textContent.trim() || '—';
    syncName();
    trigger.disabled = native.disabled;
    menu.replaceChildren();

    if (wantsSearch()) {
      search.value = '';
      menu.append(search);
    }

    opts.forEach((opt, i) => {
      const row = document.createElement('div');
      row.className = 'cs-option';
      row.id = widgetId + '-opt-' + i;
      row.textContent = opt.textContent;
      row.dataset.index = i;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(i === native.selectedIndex));
      row.classList.toggle('is-selected', i === native.selectedIndex);
      row.setAttribute('aria-disabled', String(opt.disabled));
      row.tabIndex = -1;
      row.addEventListener('mouseenter', () => setActive(visibleRows().indexOf(row)));
      row.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (!opt.disabled) choose(row); });
      menu.append(row);
    });

    active = Math.max(0, native.selectedIndex);
    setActive(active);
    if (native.value) wrap.classList.remove('is-invalid');
  };

  const placeFixed = () => {
    if (!menu.classList.contains('is-fixed')) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.max(rect.width, 190);
    const height = Math.min(280, menu.offsetHeight || 280);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    Object.assign(menu.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` });
  };

  const close = focus => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    search.removeAttribute('aria-activedescendant');
    menu.classList.remove('is-fixed');
    menu.removeAttribute('style');
    wrap.dataset.open = 'false';
    window.removeEventListener('scroll', placeFixed, true);
    window.removeEventListener('resize', placeFixed);
    if (focus) trigger.focus();
  };

  // Inside a scrolling table the menu would be clipped, so pin it to the viewport.
  const open = () => {
    if (native.disabled) return;
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    wrap.dataset.open = 'true';
    if (wantsSearch()) { search.value = ''; filter(); }
    setActive(native.selectedIndex);
    if (trigger.closest('.tablewrap')) {
      menu.classList.add('is-fixed');
      placeFixed();
      window.addEventListener('scroll', placeFixed, true);
      window.addEventListener('resize', placeFixed);
    }
    if (wantsSearch()) search.focus();
  };

  const filter = () => {
    const term = search.value.trim().toLowerCase();
    menu.querySelectorAll('.cs-option').forEach(row => {
      row.hidden = Boolean(term) && !row.textContent.toLowerCase().includes(term);
    });
    setActive(0);
  };

  const choose = row => {
    const opt = options()[Number(row.dataset.index)];
    if (!opt || opt.disabled) return;
    // Close (hide) the menu before mutating the DOM so the in-flight click
    // cannot be retargeted at a trigger or option now occupying this spot.
    close(false);
    native.selectedIndex = Number(row.dataset.index);
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
    sync();
    trigger.focus();
  };

  search.addEventListener('input', filter);
  search.addEventListener('keydown', e => {
    const key = e.key;
    if (key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (key === 'Home') { e.preventDefault(); setActive(0); }
    else if (key === 'End') { e.preventDefault(); setActive(visibleRows().length - 1); }
    else if (key === 'Enter') { e.preventDefault(); const row = visibleRows()[active]; if (row) choose(row); }
    else if (key === 'Escape') { e.preventDefault(); close(true); }
    else if (key === 'Tab') { close(false); }
  });

  trigger.addEventListener('click', () => menu.hidden ? open() : close(false));
  trigger.addEventListener('keydown', e => {
    const key = e.key;
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape', 'Tab'].includes(key)) e.preventDefault();
    if (key === 'ArrowDown') menu.hidden ? open() : setActive(active + 1);
    else if (key === 'ArrowUp') menu.hidden ? open() : setActive(active - 1);
    else if (key === 'Home') setActive(0);
    else if (key === 'End') setActive(visibleRows().length - 1);
    else if (key === 'Enter' || key === ' ') {
      if (menu.hidden) open();
      else { const row = visibleRows()[active]; if (row) choose(row); }
    }
    else if (key === 'Escape') close(true);
    else if (key === 'Tab') close(false);
    else if (key.length === 1) {
      if (wantsSearch()) { open(); search.value = key; filter(); }
      else {
        const q = key.toLowerCase();
        const found = visibleRows().findIndex(row => row.textContent.trim().toLowerCase().startsWith(q));
        if (found >= 0) setActive(found);
      }
    }
  });

  native.addEventListener('change', sync);
  native.addEventListener('invalid', e => {
    e.preventDefault();
    wrap.classList.add('is-invalid');
    trigger.focus();
  }, { capture: true });

  const observer = new MutationObserver(sync);
  observer.observe(native, { childList: true, subtree: true, attributes: true, attributeFilter: ['selected', 'disabled'] });
  native.__csRefresh = sync;

  // Programmatic `el.value = x` / `el.selectedIndex = n` fire no event or mutation;
  // shadow the prototype accessors so the trigger label re-syncs.
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (valueDesc?.get && valueDesc?.set && valueDesc.configurable !== false) {
    Object.defineProperty(native, 'value', {
      configurable: true,
      enumerable: true,
      get() { return valueDesc.get.call(this); },
      set(v) { valueDesc.set.call(this, v); sync(); }
    });
  }
  const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  if (indexDesc?.get && indexDesc?.set && indexDesc.configurable !== false) {
    Object.defineProperty(native, 'selectedIndex', {
      configurable: true,
      enumerable: true,
      get() { return indexDesc.get.call(this); },
      set(v) { indexDesc.set.call(this, v); sync(); }
    });
  }

  // form.reset() restores defaults without firing change or mutating options.
  native.closest('form')?.addEventListener('reset', () => setTimeout(sync, 0));

  sync();
}

/**
 * Re-read options + selected label for an already-enhanced select.
 * Manual escape hatch; safe on non-enhanced or absent nodes.
 * @param {HTMLSelectElement|null} nativeSelect
 */
export function refreshSelect(nativeSelect) {
  try { nativeSelect?.__csRefresh?.(); } catch { /* detached node */ }
}
