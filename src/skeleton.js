// Layout-shaped loading placeholders. Each shape mirrors the real content it
// replaces so pages never collapse to empty space while data is fetched.
const line = (w, h = 12) => `<span class="sk-line" style="width:${w};height:${h}px"></span>`;
const block = (w, h, radius = 6) => `<span class="sk-block" style="width:${w};height:${h}px;border-radius:${radius}px"></span>`;

function stats() {
  return `<div class="sk-stats">${Array.from({ length: 4 }, () =>
    `<div class="sk-stat">${line('48%', 10)}${line('62%', 28)}</div>`).join('')}</div>`;
}

function table(rows = 5) {
  const cells = ['22%', '26%', '18%', '12%', '16%'];
  return `<div class="sk-table"><div class="sk-thead">${cells.map(w => line(w, 10)).join('')}</div>
    ${Array.from({ length: rows }, () => `<div class="sk-trow">${cells.map(w => line(w, 14)).join('')}</div>`).join('')}</div>`;
}

function cards(count = 3) {
  return `<div class="sk-cards">${Array.from({ length: count }, () =>
    `<div class="sk-card">${block('100%', 120, 6)}${line('62%', 20)}${line('100%', 10)}${line('84%', 10)}${line('40%', 24)}${block('46%', 36, 999)}</div>`).join('')}</div>`;
}

function rows(count = 6) {
  return `<div class="sk-rows">${Array.from({ length: count }, () =>
    `<div class="sk-row">${block(36, 36, 999)}<span class="sk-row-lines">${line('56%', 12)}${line('34%', 10)}</span></div>`).join('')}</div>`;
}

function form(fields = 4) {
  return `<div class="sk-form">${Array.from({ length: fields }, () =>
    `<span>${line('28%', 10)}${block('100%', 42, 6)}</span>`).join('')}${block('100%', 42, 999)}</div>`;
}

function summary() {
  return `<div class="sk-summary">${Array.from({ length: 3 }, () =>
    `<span>${line('48%', 12)}${line('24%', 12)}</span>`).join('')}${line('100%', 1)}${line('58%', 22)}</div>`;
}

function panel() {
  return `<div class="sk-panel">${line('42%', 22)}${line('100%', 12)}${line('86%', 12)}${line('64%', 12)}</div>`;
}

const KINDS = { stats, table, cards, rows, form, summary, panel, line: () => line('60%', 10) };

export function skeleton(kind = 'panel') {
  return (KINDS[kind] || panel)();
}

export function setSkeleton(selector, kind) {
  const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (el) el.innerHTML = skeleton(kind);
  return el;
}
