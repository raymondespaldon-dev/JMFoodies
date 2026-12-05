import { supabase, isConfigured } from './supabase.js';
import { logoMark } from './brand.js';
import { mountDatePicker, formatHuman, todayISO } from './datepicker.js';
import { skeleton } from './skeleton.js';

const app = document.querySelector('#app');
const money = value => new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', maximumFractionDigits: 2
}).format(Number(value || 0));
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

// Copy that is NOT derived from the database or from a written business rule.
// Kept generic on purpose: no invented ratings, event counts, opening hours or
// contact details. Replace any line here with a verified figure when the
// business supplies one.
const COPY = {
  facts: [
    ['Fresh', 'Cooked on the day'],
    ['Yours', 'Menus shaped to your event'],
    ['Filipino', 'Comfort food, shared']
  ]
};

const heroSlides = [
  {
    title: 'Adobo Feast',
    alt: 'Filipino chicken adobo with rice and vegetables',
    image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1200&q=86'
  },
  {
    title: 'Pancit Palabok',
    alt: 'A generous plate of Filipino noodles with shrimp',
    image: 'https://images.unsplash.com/photo-1559314809-0d155014e29e?auto=format&fit=crop&w=1200&q=86'
  },
  {
    title: 'Crispy Pata',
    alt: 'Crispy pata served for a Filipino celebration',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=86'
  },
  {
    title: 'Sinigang na Hipon',
    alt: 'Sinigang na hipon with shrimp and vegetables',
    image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=86'
  },
  {
    title: 'Lechon Kawali',
    alt: 'Sliced crispy pork with herbs and dipping sauce',
    image: 'https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=1200&q=86'
  }
];

const ICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  cloche: '<path d="M4 19V9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10"/><path d="M2 19h20M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  tray: '<path d="M4 4h16v4a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M8 12v8M16 12v8M6 20h12"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 11h18"/>',
  platter: '<path d="M3 11h18M5 11a7 7 0 0 1 14 0M12 11v9"/>',
  cake: '<path d="M4 20h16M5 20v-6h14v6M9 14V9m6 5V9M12 14V8"/><path d="M12 6.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.3L21 7H6"/>'
};

const ico = (name, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;



function packageCard(pkg) {
  return `<article class="cf-pkg">
    <div class="cf-pkg-body">
      <h3>${esc(pkg.name)}</h3>
      <p>${esc(pkg.description || 'A thoughtfully prepared menu for your celebration.')}</p>
      <div class="cf-pkg-foot">
        <span class="cf-pkg-price">${money(pkg.price_per_person)} <small>/ person</small></span>
        <a class="cf-pill-link" href="/booking?package=${encodeURIComponent(pkg.id)}">Customize</a>
      </div>
    </div>
  </article>`;
}

function markup(user = null) {
  return `<a class="skip-link" href="#cf-main">Skip to main content</a><div class="cf-home">
    <header class="cf-nav" data-cf-nav>
      <div class="cf-wrap cf-nav-in">
        <a class="cf-brand" href="/index" aria-label="JMFoodies catering home">
          <span class="cf-brand-mark">${logoMark(46)}</span>
          <span><b>JMFoodies</b> <small>catering</small></span>
        </a>
        <nav class="cf-nav-links" id="cf-navigation" aria-label="Main navigation">
          <a href="/index" aria-current="page">Home</a>
          <a href="#services">Services</a>
          <a href="#packages">Packages</a>
          <a href="#contact">Contact</a>
        </nav>
        <div class="cf-nav-right">
          ${user ? `<a class="cf-btn cf-btn-outline" href="/my-bookings">My bookings</a>
          <a class="cf-btn cf-btn-outline" href="/account">My account</a>
          <button class="cf-btn cf-btn-maroon" type="button" data-cf-signout>Sign out</button>` : `<a class="cf-btn cf-btn-outline" href="/login">Sign in</a>
          <a class="cf-btn cf-btn-maroon" href="/booking">Book an Event</a>`}
          <button class="cf-menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="cf-navigation">${ico("menu")}</button>
        </div>
      </div>
    </header>
    <main class="cf-main" id="cf-main">
      <section class="cf-hero" aria-labelledby="cf-title">
        <div class="cf-hero-bg" aria-hidden="true"></div>
        <div class="cf-wrap">
          <div class="cf-hero-center">
            <h1 id="cf-title">Filipino <em>flavors</em><br>made for gathering.</h1>
            <p class="cf-hero-lede">Comforting food, generous tables, and thoughtful service for every reason to bring people together.</p>
            <div class="cf-hero-actions">
              <a class="cf-btn cf-btn-white" href="/booking">Book an Event</a>
              <a class="cf-btn cf-btn-ghost" href="#services">See what we do</a>
            </div>
          </div>
          <div class="cf-gallery" data-cf-slider role="region" tabindex="0" aria-roledescription="carousel" aria-label="Featured JMFoodies dishes">
            <div class="cf-slide-track"></div>
            <div class="cf-gallery-cap"><span>On the table</span><em data-cf-caption aria-live="polite">${esc(heroSlides[0].title)}</em></div>
            <div class="cf-plate-dots" role="group" aria-label="Choose a featured dish"></div>
            <button class="cf-round cf-round-prev" type="button" aria-label="Previous featured dish">${ico("left")}</button>
            <button class="cf-round cf-round-next" type="button" aria-label="Next featured dish">${ico("right")}</button>
          </div>
          <div class="cf-facts">
            ${COPY.facts.map(([big, small]) => `<div><b>${big}</b><span>${small}</span></div>`).join("")}
          </div>
        </div>
        <div class="cf-booker" data-cf-booker>
          <button class="cf-field" type="button" data-cf-date-trigger aria-haspopup="dialog" aria-expanded="false">
            <small>Event date</small>
            <span class="cf-field-value"><span data-cf-date-value class="is-placeholder">Choose a date</span>${ico("chevron")}</span>
          </button>
          <button class="cf-field" type="button" data-cf-guests-trigger aria-haspopup="dialog" aria-expanded="false">
            <small>Guests</small>
            <span class="cf-field-value"><span data-cf-guests-value class="is-placeholder">Any group size</span>${ico("chevron")}</span>
          </button>
          <button class="cf-orb" type="button" data-cf-search aria-label="Search packages">${ico("search")}<span class="cf-orb-label">Search</span></button>
        </div>
      </section>
      <section class="cf-band" id="services" aria-labelledby="cf-services-title">
        <div class="cf-wrap">
          <div class="cf-head">
            <h2 id="cf-services-title">Good food is the start of it all</h2>
            <p>Choose the kind of gathering you're planning.</p>
          </div>
          <div class="cf-svc-grid">
            <a class="cf-svc" href="/booking">
              <img src="${heroSlides[0].image}" alt="" loading="lazy">
              <div><h3>Event catering</h3><p>Build a menu around your celebration and guests.</p><span class="cf-svc-link">Plan a menu ${ico("arrow")}</span></div>
            </a>
            <a class="cf-svc" href="#packages">
              <img src="${heroSlides[1].image}" alt="" loading="lazy">
              <div><h3>Food packages</h3><p>Start with a prepared package, then make it yours.</p><span class="cf-svc-link">View packages ${ico("arrow")}</span></div>
            </a>
            <a class="cf-svc" href="/track-booking">
              <img src="${heroSlides[3].image}" alt="" loading="lazy">
              <div><h3>Booking updates</h3><p>Follow your request from submission to confirmation.</p><span class="cf-svc-link">Track a booking ${ico("arrow")}</span></div>
            </a>
          </div>
        </div>
      </section>
      <section class="cf-band cf-band-white" id="packages" aria-labelledby="cf-packages-title">
        <div class="cf-wrap">
          <div class="cf-head cf-head-row">
            <div><h2 id="cf-packages-title">A package for every celebration</h2></div>
            <a class="cf-btn cf-btn-outline" href="/packages">See all packages ${ico("arrow")}</a>
          </div>
          <p class="cf-pkg-sub">Compare inclusions, then make the menu your own.</p>
          <div id="cf-package-list" class="cf-pkg-grid">${skeleton('cards')}</div>
        </div>
      </section>
      <section class="cf-band" id="contact" aria-labelledby="cf-cta-title">
        <div class="cf-wrap">
          <div class="cf-cta">
            <h2 id="cf-cta-title">Handa na ba tayo?</h2>
            <p>Tell us your date, your guests, and your favorites — we'll take care of the rest.</p>
            <div class="cf-cta-actions"><a class="cf-btn cf-btn-maroon" href="/booking">Book an Event</a></div>
          </div>
        </div>
      </section>
    </main>
    <footer class="cf-foot">
      <div class="cf-wrap">
        <div class="cf-foot-grid">
          <div class="cf-foot-brand">
            <a class="cf-brand cf-brand-foot" href="/index" aria-label="JMFoodies catering home">
              <span class="cf-brand-mark">${logoMark(46)}</span>
              <span><b>JMFoodies</b> <small>Catering</small></span>
            </a>
            <p class="cf-foot-blurb">Filipino catering for birthdays, reunions, and every celebration worth sharing.</p>
          </div>
          <button type="button" class="cf-scroll-top" aria-label="Scroll to top" hidden>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
          </button>
        </div>
        <div class="cf-foot-bottom"><span>© ${new Date().getFullYear()} JMFoodies. All rights reserved.</span></div>
      </div>
    </footer>
  </div>`;
}
function wireScrollTop() {
  const btn = document.querySelector('.cf-scroll-top');
  if (!btn) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toggle = () => { btn.hidden = window.scrollY < 400; };
  toggle();
  window.addEventListener('scroll', toggle, { passive: true });
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  });
}

function wireNav() {
  const nav = document.querySelector('[data-cf-nav]');
  const toggle = nav?.querySelector('.cf-menu-toggle');
  const links = nav?.querySelector('.cf-nav-links');
  if (!nav || !toggle || !links) return;

  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  });
  links.addEventListener('click', event => {
    if (!event.target.closest('a')) return;
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation');
  });
  window.addEventListener('scroll', () => nav.classList.toggle('is-scrolled', window.scrollY > 10), { passive: true });
}

function wireSlider() {
  const slides = heroSlides.slice(0, 4);
  const slider = document.querySelector('[data-cf-slider]');
  if (!slider) return;
  const track = slider.querySelector('.cf-slide-track');
  const caption = slider.querySelector('[data-cf-caption]');
  const dotsWrap = slider.querySelector('.cf-plate-dots');
  if (!track || !dotsWrap) return;

  track.innerHTML = slides.map((slide, index) => `<figure class="cf-slide" data-slide="${index}" ${index === 0 ? 'aria-current="true"' : ''}>
    <img src="${slide.image}" alt="${esc(slide.alt)}" loading="${index === 0 ? 'eager' : 'lazy'}" decoding="async">
  </figure>`).join('');

  dotsWrap.innerHTML = slides.map((slide, index) => `<button type="button" class="cf-dot" data-slide="${index}" aria-label="Show ${esc(slide.title)}" aria-pressed="${index === 0 ? 'true' : 'false'}"></button>`).join('');

  let active = 0;
  const setActive = index => {
    active = (index + slides.length) % slides.length;
    track.querySelectorAll('.cf-slide').forEach((s, i) => s.toggleAttribute('aria-current', i === active));
    dotsWrap.querySelectorAll('.cf-dot').forEach((d, i) => d.setAttribute('aria-pressed', String(i === active)));
    if (caption) caption.textContent = slides[active].title;
    slider.setAttribute('aria-label', `Featured JMFoodies dishes — ${slides[active].title}`);
  };

  dotsWrap.addEventListener('click', e => {
    const btn = e.target.closest('.cf-dot');
    if (!btn) return;
    setActive(Number(btn.dataset.slide));
  });
  slider.querySelector('.cf-round-prev')?.addEventListener('click', () => setActive(active - 1));
  slider.querySelector('.cf-round-next')?.addEventListener('click', () => setActive(active + 1));
  slider.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(slides.length - 1); }
  });
}
function wireBooker() {
  const booker = document.querySelector('[data-cf-booker]');
  if (!booker) return;

  const dateTrigger = booker.querySelector('[data-cf-date-trigger]');
  const dateValue = booker.querySelector('[data-cf-date-value]');
  const guestsTrigger = booker.querySelector('[data-cf-guests-trigger]');
  const guestsValue = booker.querySelector('[data-cf-guests-value]');
  const search = booker.querySelector('[data-cf-search]');

  const state = { date: '', guests: '' };

  const paintDate = () => {
    const human = formatHuman(state.date);
    dateValue.textContent = human || 'Choose a date';
    dateValue.classList.toggle('is-placeholder', !human);
  };

  const paintGuests = () => {
    const count = Number(state.guests);
    guestsValue.textContent = count > 0 ? `${count} ${count === 1 ? 'person' : 'people'}` : 'Any group size';
    guestsValue.classList.toggle('is-placeholder', !(count > 0));
  };

  mountDatePicker(dateTrigger, {
    min: todayISO(),
    onChange: value => {
      state.date = value;
      paintDate();
    }
  });

  // Guests popover — a plain headcount field. No minimum, maximum or range is
  // enforced here: package minimums come from the packages table and are
  // validated again by the create_booking server function.
  let guestsPanel = null;

  const closeGuests = (restoreFocus = true) => {
    if (!guestsPanel) return;
    guestsPanel.remove();
    guestsPanel = null;
    guestsTrigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onGuestsPointerDown, true);
    if (restoreFocus) guestsTrigger.focus({ preventScroll: true });
  };

  const onGuestsPointerDown = event => {
    if (!guestsPanel) return;
    if (guestsPanel.contains(event.target) || guestsTrigger.contains(event.target)) return;
    closeGuests(false);
  };

  const openGuests = () => {
    if (guestsPanel) return;
    guestsPanel = document.createElement('div');
    guestsPanel.className = 'cf-pop';
    guestsPanel.setAttribute('role', 'dialog');
    guestsPanel.setAttribute('aria-label', 'Number of guests');
    guestsPanel.innerHTML = `
      <p class="cf-pop-title">How many guests?</p>
      <div class="cf-stepper">
        <button type="button" data-step="-1" aria-label="Fewer guests">−</button>
        <input type="number" min="1" step="1" inputmode="numeric" placeholder="80" aria-label="Number of guests" value="${state.guests}">
        <button type="button" data-step="1" aria-label="More guests">+</button>
      </div>
      <p class="cf-pop-hint">Your headcount sizes the menu. The package’s guest minimum is applied when you book.</p>
      <button type="button" class="cf-pop-done">Done</button>`;

    document.body.appendChild(guestsPanel);
    guestsTrigger.setAttribute('aria-expanded', 'true');

    const rect = guestsTrigger.getBoundingClientRect();
    const width = guestsPanel.offsetWidth || 300;
    const height = guestsPanel.offsetHeight || 220;
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 12 && rect.top - height - 8 > 12) top = rect.top - height - 8;
    guestsPanel.style.left = `${Math.round(left)}px`;
    const maxTop = Math.max(12, window.innerHeight - height - 12);
    guestsPanel.style.top = `${Math.round(Math.min(Math.max(12, top), maxTop))}px`;

    const input = guestsPanel.querySelector('input');
    const clamp = value => {
      const number = Math.round(Number(value));
      if (!Number.isFinite(number) || number < 1) return '';
      return String(Math.min(number, 9999));
    };
    const commit = value => {
      state.guests = clamp(value);
      paintGuests();
    };

    input.addEventListener('input', () => commit(input.value));
    guestsPanel.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
      const current = Number(input.value || state.guests || 50);
      commit(current + Number(button.dataset.step));
      input.value = state.guests;
    }));
    guestsPanel.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); closeGuests(); }
      if (event.key === 'Enter') { event.preventDefault(); closeGuests(); }
    });
    guestsPanel.querySelector('.cf-pop-done').addEventListener('click', () => closeGuests());

    document.addEventListener('pointerdown', onGuestsPointerDown, true);
    input.focus({ preventScroll: true });
    input.select();
  };

  guestsTrigger.addEventListener('click', () => {
    if (guestsPanel) closeGuests(false);
    else openGuests();
  });

  search.addEventListener('click', () => {
    const params = new URLSearchParams();
    if (state.date) params.set('date', state.date);
    if (state.guests) params.set('guests', state.guests);
    const query = params.toString();
    location.href = `/booking${query ? `?${query}` : ''}`;
  });
}
async function loadPackages() {
  const list = document.querySelector('#cf-package-list');
  if (!list) return;

  if (!isConfigured || !supabase) {
    list.innerHTML = '<p class="cf-empty">Packages will appear here once the catalogue is connected.</p>';
    return;
  }

  const { data, error } = await supabase.from('packages').select('*').eq('is_active', true).order('sort_order');
  list.innerHTML = error
    ? '<p class="cf-empty">Packages could not be loaded right now. Please try again later.</p>'
    : data?.length
      ? data.slice(0, 3).map(packageCard).join('')
      : '<p class="cf-empty">No packages are published yet. Please check back soon.</p>';
}

export async function renderHomePage(user = null) {
  app.innerHTML = markup(user);
  wireNav();
  wireScrollTop();
  const signoutBtn = document.querySelector('[data-cf-signout]');
  signoutBtn?.addEventListener('click', async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    location.href = '/index';
  });
  wireSlider();
  wireBooker();
  await loadPackages();
}
