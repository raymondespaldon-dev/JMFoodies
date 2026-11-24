import { supabase, isConfigured } from './supabase.js';
import { logoMark } from './brand.js';
import { mountDatePicker, formatHuman, todayISO } from './datepicker.js';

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
  strip: 'holiday celebrations and year-end parties',
  badgeTop: 'Fresh',
  badgeBottom: 'cooked<br>for your date',
  noteStrong: 'Carefully cooked',
  noteTail: 'for the day of your event',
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

const categoryPills = [
  ['Event catering', 'cloche', '/booking.html'],
  ['Food packages', 'tray', '#packages'],
  ['Booking updates', 'calendar', '/track-booking.html'],
  ['Party trays', 'platter', '/packages.html'],
  ['Desserts', 'cake', '/packages.html']
];

function packageCard(pkg) {
  const art = pkg.image_url
    ? `<img src="${esc(pkg.image_url)}" alt="" loading="lazy">`
    : `<span class="cf-pkg-mono" aria-hidden="true">JM</span>`;
  return `<article class="cf-pkg">
    <div class="cf-pkg-art">${art}</div>
    <div class="cf-pkg-body">
      <p class="cf-pkg-kicker">${pkg.minimum_guests ? `${esc(pkg.minimum_guests)} guest minimum` : 'Menu collection'}</p>
      <h3>${esc(pkg.name)}</h3>
      <p>${esc(pkg.description || 'A thoughtfully prepared menu for your celebration.')}</p>
      <div class="cf-pkg-foot">
        <span class="cf-pkg-price">${money(pkg.price_per_person)} <small>/ person</small></span>
        <a class="cf-pill-link" href="/booking.html?package=${encodeURIComponent(pkg.id)}">Customize</a>
      </div>
    </div>
  </article>`;
}

function markup() {
  return `<div class="cf-home">
    <div class="cf-strip"><div class="cf-wrap"><b>Now booking</b> ${COPY.strip} · <a href="#packages">See available dates</a></div></div>

    <header class="cf-nav" data-cf-nav>
      <div class="cf-wrap cf-nav-in">
        <a class="cf-brand" href="/index.html" aria-label="JMFoodies home">
          <span class="cf-brand-mark">${logoMark(46)}</span>
          <span><b>JMFoodies</b><small>catering</small></span>
        </a>
        <nav class="cf-nav-links" id="cf-navigation" aria-label="Main navigation">
          <a href="/index.html" aria-current="page">Home</a>
          <a href="#services">Services</a>
          <a href="#packages">Packages</a>
          <a href="#contact">Contact</a>
        </nav>
        <div class="cf-nav-right">
          <a class="cf-btn cf-btn-outline" href="/login.html">Sign in</a>
          <a class="cf-btn cf-btn-maroon" href="/booking.html">Book Now</a>
          <button class="cf-menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="cf-navigation">${ico('menu')}</button>
        </div>
      </div>
    </header>

    <main class="cf-main">
      <section class="cf-hero" aria-labelledby="cf-title">
        <div class="cf-hero-glow" aria-hidden="true"></div>
        <div class="cf-wrap">
          <div class="cf-hero-grid">
            <div class="cf-hero-copy">
              <span class="cf-kicker">We cater, you celebrate</span>
              <h1 id="cf-title">Filipino <em>flavors</em><br>made for gathering.</h1>
              <p class="cf-hero-lede">From family milestones to team celebrations, JMFoodies brings comforting food and thoughtful catering to the table.</p>
              <div class="cf-hero-actions">
                <a class="cf-btn cf-btn-white" href="/booking.html">Plan your event</a>
                <a class="cf-btn cf-btn-ghost" href="#packages">Explore packages</a>
              </div>
              <div class="cf-hero-note">
                <span class="cf-stars" aria-hidden="true">✦</span>
                <span><strong>${COPY.noteStrong}</strong> ${COPY.noteTail}</span>
              </div>
            </div>

            <div class="cf-plate" data-cf-slider role="region" aria-roledescription="carousel" aria-label="Featured JMFoodies dishes" tabindex="0">
              <span class="cf-badge"><span><b>${COPY.badgeTop}</b>${COPY.badgeBottom}</span></span>
              <div class="cf-plate-frame">
                <div class="cf-slide-track"></div>
                <div class="cf-plate-cap"><span>On the table</span><em data-cf-caption>${esc(heroSlides[0].title)}</em></div>
                <div class="cf-plate-dots" role="group" aria-label="Choose a featured dish"></div>
                <button class="cf-round cf-round-prev" type="button" aria-label="Previous featured dish">${ico('left')}</button>
                <button class="cf-round cf-round-next" type="button" aria-label="Next featured dish">${ico('right')}</button>
              </div>
            </div>
          </div>

          <div class="cf-facts">
            ${COPY.facts.map(([big, small]) => `<div><b>${big}</b><span>${small}</span></div>`).join('')}
          </div>
        </div>

        <div class="cf-booker" data-cf-booker>
          <button class="cf-field" type="button" data-cf-date-trigger aria-haspopup="dialog" aria-expanded="false">
            <small>Event date</small>
            <span class="cf-field-value"><span data-cf-date-value class="is-placeholder">Choose a date</span>${ico('chevron')}</span>
          </button>
          <button class="cf-field" type="button" data-cf-guests-trigger aria-haspopup="dialog" aria-expanded="false">
            <small>Guests</small>
            <span class="cf-field-value"><span data-cf-guests-value class="is-placeholder">50–200 people</span>${ico('chevron')}</span>
          </button>
          <button class="cf-orb" type="button" data-cf-search aria-label="Search packages">${ico('search')}<span class="cf-orb-label">Search</span></button>
        </div>
      </section>

      <div class="cf-cat-band">
        <div class="cf-wrap">
          <div class="cf-cats" role="group" aria-label="Browse by occasion">
            ${categoryPills.map(([label, icon, href]) => `<a class="cf-cat" href="${href}">${ico(icon)}${label}</a>`).join('')}
          </div>
        </div>
      </div>

      <section class="cf-band" id="services" aria-labelledby="cf-services-title">
        <div class="cf-wrap">
          <div class="cf-head">
            <span class="cf-kicker cf-kicker-dark">What we do</span>
            <h2 id="cf-services-title">Good food is <em>the start of it all.</em></h2>
            <p>Choose the kind of gathering you’re planning and let’s make the menu feel just right.</p>
          </div>
          <div class="cf-svc-grid">
            <a class="cf-svc" href="/booking.html">
              <span class="cf-svc-ico">${ico('cloche')}</span>
              <h3>Event catering</h3>
              <p>Build a menu around your celebration, your guests, and your occasion.</p>
              <span class="cf-svc-link">Plan a menu ${ico('arrow')}</span>
            </a>
            <a class="cf-svc" href="#packages">
              <span class="cf-svc-ico">${ico('tray')}</span>
              <h3>Food packages</h3>
              <p>Start with a prepared package, then customize it with dishes you love.</p>
              <span class="cf-svc-link">View packages ${ico('arrow')}</span>
            </a>
            <a class="cf-svc" href="/track-booking.html">
              <span class="cf-svc-ico">${ico('calendar')}</span>
              <h3>Booking updates</h3>
              <p>Keep track of your request from submission through confirmation.</p>
              <span class="cf-svc-link">Track a booking ${ico('arrow')}</span>
            </a>
          </div>
        </div>
      </section>

      <section class="cf-band cf-band-white" id="packages" aria-labelledby="cf-packages-title">
        <div class="cf-wrap">
          <div class="cf-head cf-head-row">
            <div>
              <span class="cf-kicker cf-kicker-dark">Our menu collections</span>
              <h2 id="cf-packages-title">A package for every <em>kind of celebration.</em></h2>
            </div>
            <a class="cf-btn cf-btn-outline" href="/packages.html">See all packages ${ico('arrow')}</a>
          </div>
          <div id="cf-package-list" class="cf-pkg-grid"><p class="cf-loading">Loading available packages…</p></div>
        </div>
      </section>

      <section class="cf-band cf-band-dark" aria-labelledby="cf-feature-title">
        <div class="cf-wrap cf-feature">
          <div class="cf-feature-img">
            <img src="https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=82" alt="Chicken adobo with rice and vegetables" loading="lazy">
          </div>
          <div>
            <span class="cf-kicker">Made by hand, every time</span>
            <h2 id="cf-feature-title">Cooking that tastes like <em>someone’s home.</em></h2>
            <p class="cf-feature-lede">Every menu is cooked for the day it’s served, not days ahead.</p>
            <ul class="cf-feature-list">
              <li><span class="cf-tick">${ico('check')}</span><span><b>Freshly cooked on the day</b>Menus are prepared for your serving window.</span></li>
              <li><span class="cf-tick">${ico('check')}</span><span><b>Portioned for your guest count</b>Tell us the headcount and we’ll shape the trays around it.</span></li>
              <li><span class="cf-tick">${ico('check')}</span><span><b>One team, start to finish</b>The people who cook your food also set it up.</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section class="cf-band" aria-labelledby="cf-how-title">
        <div class="cf-wrap">
          <div class="cf-head cf-head-center">
            <span class="cf-kicker cf-kicker-dark">How booking works</span>
            <h2 id="cf-how-title">Three steps to <em>a full table.</em></h2>
          </div>
          <ol class="cf-steps">
            <li><span class="cf-step-num">01</span><h3>Choose a package</h3><p>Start from a set menu collection, then customize the dishes inside it.</p></li>
            <li><span class="cf-step-num">02</span><h3>Tell us about the event</h3><p>Date, headcount, venue and any special requests — we read every note.</p></li>
            <li><span class="cf-step-num">03</span><h3>We confirm the details</h3><p>Send the request and track it from submitted through confirmed.</p></li>
          </ol>
        </div>
      </section>

      <section class="cf-band cf-band-white" id="contact" aria-labelledby="cf-cta-title">
        <div class="cf-wrap">
          <div class="cf-cta">
            <h2 id="cf-cta-title">Let’s put something <em>delicious together.</em></h2>
            <p>Start with a package or send us the details of your next gathering.</p>
            <div class="cf-cta-actions">
              <a class="cf-btn cf-btn-maroon" href="/booking.html">Book an event</a>
              <a class="cf-btn cf-btn-outline" href="/register.html">Create an account</a>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="cf-foot">
      <div class="cf-wrap">
        <div class="cf-foot-grid">
          <div>
            <a class="cf-brand cf-brand-foot" href="/index.html" aria-label="JMFoodies home">
              <span class="cf-brand-mark">${logoMark(46)}</span>
              <span><b>JMFoodies</b><small>catering</small></span>
            </a>
            <p class="cf-foot-blurb">Thoughtfully prepared food for birthdays, reunions, and every gathering in between.</p>
          </div>
          <div>
            <h4>Explore</h4>
            <a href="#services">Services</a>
            <a href="#packages">Packages</a>
            <a href="/track-booking.html">Booking updates</a>
          </div>
          <div>
            <h4>Booking</h4>
            <a href="/booking.html">Book an event</a>
            <a href="/packages.html">All packages</a>
            <a href="/register.html">Create an account</a>
          </div>
          <div>
            <h4>Account</h4>
            <a href="/login.html">Sign in</a>
            <a href="/my-bookings.html">My bookings</a>
            <a href="/notifications.html">Notifications</a>
          </div>
        </div>
        <div class="cf-foot-bottom">
          <span>© ${new Date().getFullYear()} JMFoodies. All rights reserved.</span>
          <span>Masarap na handa. Masayang salu-salo.</span>
        </div>
      </div>
    </footer>

    <button class="cf-frap" type="button" aria-label="Book now" data-cf-frap>${ico('cart')}</button>
    <span class="cf-frap-label">Book Now</span>
  </div>`;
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
  const slider = document.querySelector('[data-cf-slider]');
  if (!slider) return;
  const track = slider.querySelector('.cf-slide-track');
  const dots = slider.querySelector('.cf-plate-dots');
  const caption = slider.querySelector('[data-cf-caption]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  track.innerHTML = heroSlides.map((slide, index) => `<figure class="cf-slide${index === 0 ? ' is-active' : ''}" data-slide="${index}">
    <img src="${slide.image}" alt="${esc(slide.alt)}" loading="${index === 0 ? 'eager' : 'lazy'}" decoding="async">
  </figure>`).join('');

  dots.innerHTML = heroSlides.map((slide, index) => `<button type="button" class="cf-dot${index === 0 ? ' is-active' : ''}" data-slide-to="${index}" aria-label="Show ${esc(slide.title)}" aria-pressed="${index === 0}"></button>`).join('');

  let active = 0;
  let timer;

  const show = index => {
    const next = (index + heroSlides.length) % heroSlides.length;
    if (next === active) return;
    track.querySelectorAll('.cf-slide').forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === next));
    dots.querySelectorAll('.cf-dot').forEach((dot, dotIndex) => {
      const isActive = dotIndex === next;
      dot.classList.toggle('is-active', isActive);
      dot.setAttribute('aria-pressed', String(isActive));
    });
    if (caption) caption.textContent = heroSlides[next].title;
    active = next;
  };

  const stop = () => clearInterval(timer);
  const start = () => {
    stop();
    if (!reducedMotion.matches) timer = window.setInterval(() => show(active + 1), 5400);
  };

  slider.querySelector('.cf-round-prev')?.addEventListener('click', () => { show(active - 1); start(); });
  slider.querySelector('.cf-round-next')?.addEventListener('click', () => { show(active + 1); start(); });
  dots.addEventListener('click', event => {
    const dot = event.target.closest('[data-slide-to]');
    if (!dot) return;
    show(Number(dot.dataset.slideTo));
    start();
  });
  slider.addEventListener('mouseenter', stop);
  slider.addEventListener('mouseleave', start);
  slider.addEventListener('focusin', stop);
  slider.addEventListener('focusout', event => { if (!slider.contains(event.relatedTarget)) start(); });
  slider.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(active - 1); start(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(active + 1); start(); }
  });

  start();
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
    guestsValue.textContent = count > 0 ? `${count} ${count === 1 ? 'person' : 'people'}` : '50–200 people';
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
    location.href = `/booking.html${query ? `?${query}` : ''}`;
  });

  document.querySelector('[data-cf-frap]')?.addEventListener('click', () => { location.href = '/booking.html'; });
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

export async function renderHomePage() {
  app.innerHTML = markup();
  wireNav();
  wireSlider();
  wireBooker();
  await loadPackages();
}
