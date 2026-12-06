import './styles.css';
import { supabase, isConfigured } from './supabase.js';
import { logoMark } from './brand.js';
import { enhanceSelects } from './ui-select.js';
import { renderHomePage } from './home-page.js';
import { skeleton } from './skeleton.js';
import { mountDatePicker, formatHuman } from './datepicker.js';
import { mountTimePicker, formatTime, recordTimeHabit } from './timepicker.js';

const app = document.querySelector('#app');
let path = location.pathname;
let isAdminPage = path.includes('/admin/');
let page = path.split('/').pop().replace(/\.html$/, '') || 'index';
let renderQueue = Promise.resolve();
let cachedUser = null;
let cachedUserAt = 0;
let notificationChannel = null;
const money = n => {
  if (n === null || n === undefined) return '₱0.00';
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP',maximumFractionDigits:2}).format(v);
};
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatEventDate(value){
  if(!value) return 'Date not specified';

  return new Date(`${value}T00:00:00`).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

function formatEventTime(value){
  if(!value) return 'Time not specified';

  const [hours, minutes] = value.split(':');

  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString('en-PH', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}
// Toast timing: errors need longer to read than confirmations, and a newer toast
// cancels the pending hide so a stale timer never wipes fresh text.
let noticeTimer = 0;
let noticeToken = 0;
const notify = (msg, bad = false) => {
  const el = document.querySelector('#notice');
  if (!el) return;
  const token = ++noticeToken;
  clearTimeout(noticeTimer);
  el.classList.remove('is-leaving');
  el.textContent = msg;
  el.className = `notice ${bad ? 'bad' : 'good'}`;
  el.setAttribute('aria-live', bad ? 'assertive' : 'polite');
  const hide = () => {
    if (token !== noticeToken) return;
    clearTimeout(noticeTimer);
    el.classList.add('is-leaving');
    noticeTimer = setTimeout(() => {
      if (token !== noticeToken) return;
      el.textContent = '';
      el.className = 'notice';
    }, 200);
  };
  noticeTimer = setTimeout(hide, bad ? 8000 : 4000);
  el.onclick = hide;
};

const ICONS = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  box:'<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="M4 7v10l8 4 8-4V7M12 11v10"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M12 13v5m-2.5-2.5h5"/>',
  search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
  clipboard:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8 9h8M8 13h6M8 17h4"/>',
  bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  userPlus:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6m-3-3h6"/>',
  gauge:'<path d="M4 19a8 8 0 1 1 16 0M12 11l4-4M5 19h14"/>',
  x:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  gift:'<path d="M3 10h18v11H3zM2 7h20v3H2zM12 7v14M12 7H8a2 2 0 1 1 2-4c2 0 2 4 2 4Zm0 0h4a2 2 0 1 0-2-4c-2 0-2 4-2 4Z"/>',
  fork:'<path d="M7 3v7m-3-7v4a3 3 0 0 0 6 0V3M7 10v11M17 3v18M17 3c4 2 4 6 0 8"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68h.09A1.65 1.65 0 0 0 10.6 3.1V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.32 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  signIn:'<path d="M14 8V4H4v16h10v-4M10 12h11m-4-4 4 4-4 4"/>',
  signOut:'<path d="M10 4H4v16h6m5-12 4 4-4 4m4-4H8"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  collapse:'<path d="M4 5h16v14H4zM9 5v14m4-9 2 2-2 2"/>'
};
const icon = name => `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICONS[name] || ''}</svg></span>`;
const navLink = (href, key, label, name, extra='') => `<a href="${href}" class="sidebar-link ${extra}" data-page="${key}" title="${label}" aria-label="${label}">${icon(name)}<span class="label">${label}</span></a>`;

function sidebarSections(user, admin) {
  const customer = `<div class="sidebar-section"><div class="sidebar-section-title">Customer</div>${navLink('/index','index','Home','home')}${navLink('/packages','packages','Packages','box')}${navLink('/booking','booking','Book an Event','calendar')}${user ? '' : navLink('/track-booking','track-booking','Track Booking','search')}</div>`;
  const account = user ? `<div class="sidebar-section"><div class="sidebar-section-title">Account</div>${navLink('/my-bookings','my-bookings','My Bookings','clipboard')}${navLink('/notifications','notifications','Notifications','bell','notification-nav-link')}<span id="notificationNavBadge" class="notification-badge" hidden>0</span>${navLink('/account','account','My Account','user')}</div>` : `<div class="sidebar-section"><div class="sidebar-section-title">Account</div>${navLink('/login','login','Sign In','signIn')}${navLink('/register','register','Create Account','userPlus')}</div>`;
  if(!admin) return customer + account;
  // Admin panel: only admin destinations. Customer and account links live on
  // the customer pages; showing them here doubles the list and forces scrolling.
  return `<div class="sidebar-section"><div class="sidebar-section-title">Operations</div>${navLink('/admin/dashboard','dashboard','Dashboard','gauge')}${navLink('/admin/bookings','bookings','Bookings','clipboard')}${navLink('/admin/cancellation-requests','cancellation-requests','Cancellations','x')}${navLink('/admin/availability','availability','Availability','calendar')}</div><div class="sidebar-section"><div class="sidebar-section-title">Catalog</div>${navLink('/admin/packages','packages','Packages','gift')}${navLink('/admin/food-management','food-management','Food Menu','fork')}</div><div class="sidebar-section"><div class="sidebar-section-title">Finance</div>${navLink('/admin/payments','payments','Payments','chart')}${navLink('/admin/expenses','expenses','Expenses','gift')}</div><div class="sidebar-section"><div class="sidebar-section-title">Insights</div>${navLink('/admin/reports','reports','Reports','chart')}</div><div class="sidebar-section"><div class="sidebar-section-title">System</div>${navLink('/admin/settings','settings','Settings','gear')}</div>`;
}

// One backdrop rule for every right-side drawer (booking, package, food, expense).
document.addEventListener('pointerdown', e => {
  const dialog = e.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.open || !dialog.matches('dialog.booking-drawer')) return;
  const rect = dialog.getBoundingClientRect();
  const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
  if (!inside) dialog.close();
});

function renderFrame(content, { admin = false, user = null } = {}) {
  const collapsed=localStorage.getItem('jm.sidebarCollapsed')==='1';
  const currentPage = path.split('/').pop().replace('.html','') || (admin ? 'dashboard' : 'index');
  const shellTitle = currentPage === 'index' ? 'Home' : currentPage.replaceAll('-',' ');
  const label = user?.full_name || (admin ? 'Administrator' : 'Guest');
  // Keep the live-region toast node across re-renders so a notify() before or
  // between renders is not wiped (CLICK-PATH-002/003).
  const savedNotice = app.querySelector('#notice');
  app.innerHTML = `<a class="skip-link" href="#shellmain">Skip to main content</a><button class="sidebar-toggle" id="sidebarToggle" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button><div class="sidebar-scrim" id="sidebarScrim" hidden></div><div class="app-shell is-preload${admin ? ' is-admin' : ''}${collapsed ? ' is-collapsed' : ''}" id="appShell"><aside class="sidebar" id="sidebar"><a class="brand" href="${admin ? '/admin/dashboard' : '/index'}"><span class="brandmark" aria-hidden="true">${logoMark(40)}</span><span class="brandtext"><strong>JMFoodies</strong><small>${admin ? 'Admin' : 'Catering'}</small></span></a><div class="sidebar-body">${sidebarSections(user, admin)}</div><div class="sidebar-footer"><div class="sidebar-user"><span class="sidebar-avatar">${esc(label.slice(0,1).toUpperCase())}</span><span class="sidebar-user-text"><strong class="sidebar-user-name">${esc(label)}</strong><small class="sidebar-user-role">${admin ? 'Administrator' : user ? 'Customer' : 'Visitor'}</small></span></div><button class="sidebar-signout" id="${admin ? 'logout' : 'customerLogout'}" title="${user ? 'Sign out' : 'Sign in'}" aria-label="${user ? 'Sign out' : 'Sign in'}" type="button">${icon(user ? 'signOut' : 'signIn')}<span class="label">${user ? 'Sign out' : 'Sign in'}</span></button></div></aside><div class="main-with-sidebar"><header class="topbar"><div class="topbar-left"><button class="sidebar-collapse" id="sidebarCollapse" aria-label="Collapse sidebar" aria-expanded="true" type="button">${icon('collapse')}</button><span class="topbar-title">${esc(shellTitle)}</span></div>${admin ? '' : '<div class="topbar-right">JMFoodies · Catering</div>'}</header><main class="shellmain${admin ? ' adminmain' : ''}" id="shellmain">${content}</main>${admin ? '' : '<footer>JMFoodies Catering</footer>'}<div id="notice" class="notice" role="status" aria-live="polite"></div></div></div>`;
  if (savedNotice) app.querySelector('#notice')?.replaceWith(savedNotice);
  document.querySelectorAll('.sidebar-link[data-page]').forEach(link => { if(link.dataset.page === currentPage){ link.classList.add('active'); link.setAttribute('aria-current','page'); } });
  document.querySelectorAll('select').forEach(select => enhanceSelects(select.parentElement || document));
fixSelectA11y(document);
  const shellEl = document.querySelector('#appShell'), sidebar = document.querySelector('#sidebar'), scrim = document.querySelector('#sidebarScrim'), mobile = document.querySelector('#sidebarToggle');
  const setMobile = open => { sidebar?.classList.toggle('open', open); mobile?.setAttribute('aria-expanded', String(open)); mobile?.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); if(scrim) scrim.hidden = !open; };
  mobile?.addEventListener('click', () => setMobile(!sidebar?.classList.contains('open'))); scrim?.addEventListener('click', () => setMobile(false));
  const collapse = document.querySelector('#sidebarCollapse'); requestAnimationFrame(()=>requestAnimationFrame(()=>shellEl?.classList.remove('is-preload'))); collapse?.setAttribute('aria-expanded', String(!collapsed)); collapse?.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const next = !shellEl.classList.contains('is-collapsed'); shellEl.classList.toggle('is-collapsed', next); localStorage.setItem('jm.sidebarCollapsed', next ? '1' : '0'); collapse.setAttribute('aria-expanded', String(!next)); });
  const logout = document.querySelector('#logout, #customerLogout'); logout?.addEventListener('click', async () => { if(!user) { location.href='/login'; return; } const { error } = await supabase.auth.signOut(); if(error) return notify(error.message, true); clearUserCache(); location.href=admin?'/login':'/'; });
}

const shell = async content => {
  // Show the page's shaped skeleton immediately, before auth/profile resolves.
  const userPromise = getUser();
  renderFrame(content, { user: null, admin: false });
  const user = await userPromise;
  // Reuse the original, un-enhanced markup: the first render already wrapped
  // selects in .cs, and cloning that wrapper would carry dead listeners along.
  renderFrame(content, { user, admin: false });

  // Live customer notification counter
  if(user?.role === 'customer'){
    const badges = [document.querySelector('#notificationNavBadge')].filter(Boolean);
    async function updateNotificationBadge(){
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if(error){ console.error('Could not load notification count:', error.message); return; }
      badges.forEach(badge => {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.hidden = !count;
      });
    }
    updateNotificationBadge();
    if(notificationChannel) supabase.removeChannel(notificationChannel);
    notificationChannel = supabase
      .channel('customer-notifications-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user.id }, () => updateNotificationBadge())
      .subscribe();
  } else if(notificationChannel){
    supabase.removeChannel(notificationChannel);
    notificationChannel = null;
  }
};

const adminShell = content => renderFrame(content, { admin: true, user: { full_name: 'Admin' , role: 'admin' } });

const needDb = () => { if(!isConfigured){shell(`<section class="hero"><h1>Connect your Supabase project</h1><p>Add your project URL and publishable/anon key to <code>.env</code>, then restart Vite. Setup instructions are in README.md.</p><a class="btn" href="/packages">View setup-aware package page</a></section>`);return false;} return true; };

async function getUser(){
  if(!supabase) return null;
  if(cachedUser && Date.now() - cachedUserAt < 5 * 60 * 1000) return cachedUser;

  const { data, error } = await supabase.auth.getUser();
  if(error || !data.user){ cachedUser = null; cachedUserAt = 0; return null; }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, role')
    .eq('id', data.user.id)
    .maybeSingle();

  if(profileError){
    console.error('Could not retrieve user profile:', profileError.message);
  }

  cachedUser = {
    ...data.user,
    full_name: profile?.full_name || '',
    role: profile?.role || null
  };
  cachedUserAt = Date.now();
  return cachedUser;
}

function clearUserCache(){ cachedUser = null; cachedUserAt = 0; if(notificationChannel){ supabase?.removeChannel(notificationChannel); notificationChannel = null; } }

async function requireAdmin(){ if(!needDb())return false; const user=await getUser(); if(!user){location.href='/login';return false;} if(user.role!=='admin'){shell('<section class="panel"><h1>Administrator access required</h1><p>This account is not authorized to access the dashboard.</p><a href="/login">Sign in with an administrator account</a></section>');return false;} return true; }
function navCard(p){return `<article class="package">${p.image_url?`<div class="package-art"><img src="${esc(p.image_url)}" alt=""></div>`:''}<div class="pad"><p class="muted tiny">${p.minimum_guests?`${esc(p.minimum_guests)} guest minimum`:'Menu collection'}</p><h3>${esc(p.name)}</h3><p class="muted">${esc(p.description||'A thoughtfully prepared menu for your event.')}</p><div class="price">${money(p.price_per_person)} <small>/ person</small></div><a class="btn outline" href="/booking?package=${p.id}">Customize package</a></div></article>`;}
const HUB_STATUS = {
  pending: 'Pending review',
  under_review: 'Under review',
  approved: 'Approved',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rejected: 'Not approved'
};

function hubBooking(b){
  return `<li class="hub-booking">
    <div class="hub-booking-main">
      <a class="hub-booking-ref" href="/track-booking?ref=${encodeURIComponent(b.booking_reference)}" aria-label="View booking ${esc(b.booking_reference)}">${esc(b.booking_reference)}</a>
      <span class="hub-booking-name">${esc(b.event_name || 'Catering booking')}</span>
      <span class="hub-booking-meta">${esc(formatEventDate(b.event_date))} · ${esc(b.guest_count)} guests</span>
    </div>
    <div class="hub-booking-side">
      <span class="status status-${esc(b.status)}">${esc(HUB_STATUS[b.status] || b.status)}</span>
      <span class="hub-booking-total">${money(b.estimated_total)}</span>
    </div>
  </li>`;
}

function hubMarkup(user){
  const name = String(user.full_name || '').trim().split(/\s+/)[0];
  return `<section class="hub" aria-labelledby="hub-title">
    <header class="hub-head">
      <h1 id="hub-title">${name ? `Welcome back, ${esc(name)}` : 'Welcome back'}</h1>
      <p>Your upcoming events and requests at a glance.</p>
      <div class="hub-actions">
        <a class="btn" href="/booking">Book an Event</a>
        <a class="btn outline" href="/track-booking">Track Booking</a>
      </div>
    </header>
    <div class="hub-grid">
      <section class="panel hub-activity" aria-labelledby="hub-activity-title">
        <div class="sectionhead">
          <h2 id="hub-activity-title">Your bookings</h2>
          <a href="/my-bookings">View all</a>
        </div>
        <p class="hub-summary" id="hubSummary" role="status">Loading your bookings…</p>
        <div id="hubBookings">${skeleton('rows')}</div>
      </section>
      <section class="panel hub-planner" aria-labelledby="hub-planner-title">
        <h2 id="hub-planner-title">Start a new plan</h2>
        <p class="muted">Pick a date and headcount — we'll carry them into your request.</p>
        <form class="hub-form" id="hubPlanForm">
          <label>Event date
            <button class="uc-dp-trigger" type="button" id="hubDateTrigger"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button>
            <input type="hidden" name="date" id="hubDate">
          </label>
          <label>Guests <input name="guests" type="number" min="1" step="1" inputmode="numeric" placeholder="e.g. 80"></label>
          <button class="btn block" type="submit">Find a menu</button>
        </form>
        <p class="tiny muted">Free to request — nothing is confirmed until we approve it.</p>
      </section>
    </div>
  </section>`;
}

function wireHubPlanner(){
  const dateTrigger = document.querySelector('#hubDateTrigger');
  const dateInput = document.querySelector('#hubDate');
  if(dateTrigger && dateInput){
    mountDatePicker(dateTrigger, {
      min: new Date().toISOString().slice(0,10),
      onChange: iso => {
        dateInput.value = iso || '';
        const value = dateTrigger.querySelector('.uc-dp-value');
        if(value){
          value.textContent = iso ? formatHuman(iso) : 'Choose a date';
          value.classList.toggle('is-empty', !iso);
        }
      }
    });
  }

  document.querySelector('#hubPlanForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const params = new URLSearchParams();
    const date = String(form.get('date') || '');
    const guests = Number(form.get('guests'));
    if(date) params.set('date', date);
    if(Number.isInteger(guests) && guests > 0) params.set('guests', String(guests));
    const query = params.toString();
    navigate(`/booking${query ? `?${query}` : ''}`);
  });
}

async function loadHub(user){
  const summary = document.querySelector('#hubSummary');
  const list = document.querySelector('#hubBookings');

  if(!isConfigured || !supabase){
    if(summary) summary.textContent = 'Connect your Supabase project to see your bookings.';
    if(list) list.innerHTML = '';
    return;
  }

  const today = new Date().toISOString().slice(0,10);
  const { data: bookings, error } = await supabase.from('bookings')
    .select('id, booking_reference, event_name, event_date, guest_count, estimated_total, status')
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if(error){
    if(summary) summary.textContent = 'Your bookings could not be loaded right now.';
    if(list) list.innerHTML = '<p class="muted">Please refresh to try again.</p>';
  } else if(!bookings?.length){
    if(summary) summary.textContent = 'No bookings yet — start a new plan when you are ready.';
    if(list) list.innerHTML = '<p class="muted">When you send a request, its status and event details appear here.</p>';
  } else {
    const pending = bookings.filter(b => ['pending','under_review'].includes(b.status)).length;
    const confirmed = bookings.filter(b => ['approved','confirmed'].includes(b.status)).length;
    const upcoming = bookings
      .filter(b => b.event_date >= today && !['cancelled','rejected'].includes(b.status))
      .sort((a,b) => String(a.event_date).localeCompare(String(b.event_date)));
    const next = upcoming[0];
    if(summary) summary.textContent = [
      next ? `Next event ${formatEventDate(next.event_date)}` : null,
      pending ? `${pending} awaiting review` : null,
      confirmed ? `${confirmed} confirmed` : null
    ].filter(Boolean).join(' · ') || 'No upcoming events';
    const shown = (upcoming.length ? upcoming : bookings).slice(0,2);
    if(list) list.innerHTML = `<ul class="hub-booking-list">${shown.map(hubBooking).join('')}</ul>`;
  }
}

async function home(){
  const user = await getUser();
  // Guests (and admins, who have their own panel) keep the public marketing page.
  if(!user || user.role === 'admin'){ await renderHomePage(user); return; }
  await shell(hubMarkup(user));
  wireHubPlanner();
  await loadHub(user);
}
async function packagesPage(){await shell(`<section class="pagehead"><h1>Our catering packages</h1><p>Compare inclusions, then customize the menu around your event.</p></section><div id="packages" class="cards">${skeleton('cards')}</div>`);if(!needDb())return;const {data,error}=await supabase.from('packages').select('*').eq('is_active',true).order('sort_order');document.querySelector('#packages').innerHTML=error?'<p>Unable to load packages.</p>':data?.length?data.map(navCard).join(''):'<p>No active packages are available yet.</p>';}
const loginSlides = [
  ['Adobo Feast', 'Filipino chicken adobo with rice and vegetables', 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1920&q=88'],
  ['Pancit Palabok', 'A generous plate of Filipino noodles with shrimp', 'https://images.unsplash.com/photo-1559314809-0d155014e29e?auto=format&fit=crop&w=1920&q=88'],
  ['Crispy Pata', 'Crispy pata served for a Filipino celebration', 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1920&q=88'],
  ['Sinigang na Hipon', 'Sinigang na hipon with shrimp and vegetables', 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1920&q=88'],
  ['Lechon Kawali', 'Sliced crispy pork with herbs and dipping sauce', 'https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=1920&q=88']
];

async function loginPage(){
  // Already signed in? Skip the form and go where the account belongs.
  const signedIn = await getUser();
  if(signedIn){ location.href = signedIn.role === 'admin' ? '/admin/dashboard' : '/my-bookings'; return; }
  app.innerHTML = `<main class="login-page"><div class="login-backdrop" aria-hidden="true">${loginSlides.map(([name, alt, image], index) => `<figure class="login-slide${index === 0 ? ' is-active' : ''}" data-slide="${index}"><img src="${image}" alt="${alt}"><figcaption>${name}</figcaption></figure>`).join('')}</div><div class="login-overlay" aria-hidden="true"></div><section class="login-card" aria-labelledby="login-title"><a class="login-back" href="/index" aria-label="Back to home"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</a><a class="login-logo-link" href="/index" aria-label="Go to JMFoodies home"><div class="login-logo">${logoMark(84)}</div></a><h1 id="login-title">Welcome back</h1><p class="login-subtitle">Sign in to continue planning your next gathering.</p><form id="authform" novalidate><label>Email address<span class="login-input"><span class="login-input-icon">${icon('mail')}</span><input name="email" type="email" required autocomplete="email" placeholder="Enter your email"></span></label><label>Password<span class="login-input"><span class="login-input-icon">${icon('lock')}</span><input name="password" type="password" minlength="8" required autocomplete="current-password" placeholder="••••••••"><button type="button" class="password-toggle" aria-label="Show password">Show</button></span></label><button class="login-submit" type="submit">Sign in</button></form><p class="login-register">New to JMFoodies? <a href="/register">Create an account</a></p><button type="button" class="login-forgot" id="forgot">Forgot password?</button><div id="notice" class="notice" role="status" aria-live="polite"></div></section><div class="login-dots" aria-label="Food photography slideshow">${loginSlides.map(([, name], index) => `<button type="button" class="login-dot${index === 0 ? ' is-active' : ''}" aria-label="${name}" data-dot="${index}" aria-pressed="${index === 0 ? 'true' : 'false'}"></button>`).join('')}</div></main>`;
  const preload = image => { const img = new Image(); img.src = image; return img; };
  loginSlides.forEach(([, , image]) => preload(image));
  let current = 0;
  const slides = [...document.querySelectorAll('.login-slide')];
  const dots = [...document.querySelectorAll('.login-dot')];
  const showSlide = next => { slides[current].classList.remove('is-active'); dots[current].classList.remove('is-active'); dots[current].setAttribute('aria-pressed','false'); current = next % slides.length; slides[current].classList.add('is-active'); dots[current].classList.add('is-active'); dots[current].setAttribute('aria-pressed','true'); };
  let timer = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : setInterval(() => showSlide(current + 1), 6000);
  const pause = () => { if (timer) { clearInterval(timer); timer = null; } };
  const resume = () => { if (!timer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => showSlide(current + 1), 6000); };
  const backdrop = document.querySelector('.login-backdrop');
  backdrop?.addEventListener('mouseenter', pause);
  backdrop?.addEventListener('mouseleave', resume);
  backdrop?.addEventListener('focusin', pause);
  backdrop?.addEventListener('focusout', resume);
  dots.forEach(dot => dot.addEventListener('click', () => { pause(); showSlide(Number(dot.dataset.dot)); }));
  document.querySelector('.password-toggle')?.addEventListener('click', e => { const input = e.currentTarget.previousElementSibling; input.type = input.type === 'password' ? 'text' : 'password'; e.currentTarget.textContent = input.type === 'password' ? 'Show' : 'Hide'; e.currentTarget.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password'); });
  document.querySelector('#authform').addEventListener('submit', async e => { e.preventDefault();
    // `novalidate` suppresses native browser validation UI; we keep the `required`
    // state for AT but run our own accessible check: announce in the role=status
    // live region (#notice) and flag the offending field(s) with aria-invalid
    // (WCAG 3.3.1 Error Identification / 3.3.3 Suggestion / 4.1.2 Name,Role,Value).
    const form = e.currentTarget, f = new FormData(form), email = (f.get('email') || '').toString().trim(), password = (f.get('password') || '').toString();
    const emailInput = form.querySelector('[name="email"]'), passwordInput = form.querySelector('[name="password"]');
    emailInput?.removeAttribute('aria-invalid'); passwordInput?.removeAttribute('aria-invalid');
    if(!isConfigured) return notify('Connect your Supabase project before signing in.', true);
    if(!email || !password) {
      if(!email) emailInput?.setAttribute('aria-invalid', 'true');
      if(!password) passwordInput?.setAttribute('aria-invalid', 'true');
      return notify('Enter your email and password.', true);
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password }); if(error) return notify(error.message, true); clearUserCache(); const user = await getUser(); if(user?.role === 'admin') location.href = '/admin/dashboard'; else location.href = '/my-bookings'; });
  document.querySelector('#forgot').addEventListener('click', async e => { e.preventDefault(); const emailInput = document.querySelector('#authform [name="email"]'); const email = emailInput?.value.trim(); if(!email) { emailInput?.setAttribute('aria-invalid', 'true'); emailInput?.focus(); return notify('Enter your email above, then choose “Forgot password?”.', true); } if(!isConfigured) return notify('Connect your Supabase project before requesting a reset.', true); const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/login' }); notify(error?.message || 'Password reset email requested.', !!error); });
  return () => timer && clearInterval(timer);
}

async function authPage(register=false){ if(!register) return loginPage(); return registerPage(); }

async function registerPage(){
  app.innerHTML = `<main class="reg-page">
    <a class="reg-back" href="/index" aria-label="Back to home"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</a>
    <section class="reg-card" aria-labelledby="reg-title">
      <a class="reg-brand" href="/index" aria-label="JMFoodies home"><span class="reg-mark">${logoMark(44)}</span><strong>JMFoodies</strong></a>
      <h1 id="reg-title">Create your account</h1>
      <p class="reg-sub">Save your bookings and make every celebration easier.</p>
      <form id="authform">
        <label>Email address<input name="email" type="email" required autocomplete="email" placeholder="you@example.com"></label>
        <label>Password<span class="reg-pass"><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="At least 8 characters"><button type="button" class="password-toggle" aria-label="Show password">Show</button></span></label>
        <label>Full name<input name="name" required autocomplete="name" placeholder="Your full name"></label>
        <button class="reg-submit" type="submit">Create account</button>
      </form>
      <p class="reg-switch">Already have an account? <a href="/login">Sign in</a></p>
      <div id="notice" class="notice" role="status" aria-live="polite"></div>
    </section>
  </main>`;

  document.querySelector('.password-toggle')?.addEventListener('click', e => {
    const input = e.currentTarget.previousElementSibling;
    input.type = input.type === 'password' ? 'text' : 'password';
    e.currentTarget.textContent = input.type === 'password' ? 'Show' : 'Hide';
    e.currentTarget.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password');
  });

  document.querySelector('#authform').addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if(!isConfigured) return notify('Connect your Supabase project before creating an account.', true);
    const result = await supabase.auth.signUp({
      email: f.get('email'),
      password: f.get('password'),
      options: { data: { full_name: f.get('name') } }
    });
    if(result.error) return notify(result.error.message, true);
    if(result.data?.session){ location.href = '/my-bookings'; return; }
    notify('Account created. Check your email if confirmation is enabled.');
  });
}
let currentPackage=null, categories=[], foodItems=[], selections=new Set(), mode='suggested';
async function bookingPage(){
await shell(`<section class="pagehead"><h1>Build your catering booking</h1><p>Choose a package, make it yours, and send a request for our team to review.</p></section><div class="bookinggrid"><section class="panel"><div class="step"><div><h2>Choose a package</h2><p class="muted">Your package sets the base price and selection rules.</p></div></div><div id="pkgchoices" role="radiogroup" aria-label="Choose a package">${skeleton('cards')}</div><div class="step"><div><h2>Choose your menu</h2><p class="muted">Use the suggested menu or customize from the official menu.</p></div></div><div class="toggle"><button data-mode="suggested" class="active" aria-pressed="true">Suggested menu</button><button data-mode="custom" aria-pressed="false">Customize menu</button></div><div id="menuarea"><p class="muted">Select a package to view its menu.</p></div></section><aside class="panel summary"><h2>Price summary</h2><div id="summary">${skeleton('summary')}</div><hr><h3>Event details</h3><form id="bookingform"><label>Full name<input name="full_name" required></label><label>Email<input name="email" type="email" required></label><label>Contact number<input name="phone" required></label><label>Event name<input name="event_name" required placeholder="e.g. Ana's 18th birthday"></label><label>Event type<select name="event_type" required><option value="">Choose one</option>${['Birthday','Wedding','Anniversary','Corporate Event','Graduation','Other'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Event date<button type="button" class="uc-dp-trigger" id="bookingDateTrigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button><input type="hidden" name="event_date" id="bookingDate" required></label><label>Event time<button type="button" class="uc-dp-trigger" id="bookingTimeTrigger" aria-haspopup="dialog" aria-expanded="false" aria-label="Event time"><span class="uc-dp-value is-empty">--:-- --</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg></button><input type="hidden" name="event_time" id="bookingTime" required></label><label>Venue / address<input name="venue" required></label><label>Number of guests<input name="guest_count" type="number" min="1" value="50" required></label><label>Special instructions<textarea name="special_requests" rows="3"></textarea></label><label>Special food request (optional)<textarea name="special_food_request" rows="2" placeholder="Requires administrator approval; not included in this estimate."></textarea></label><button class="btn block" type="submit">Submit booking request</button><p class="tiny muted">Submitting sends a request only. Your reservation is not confirmed until approved by JMFoodies.</p></form></aside></div>`);
 const bookingDateTrigger=document.querySelector('#bookingDateTrigger');
 const bookingDateInput=document.querySelector('#bookingDate');
 const bookingDateValue=bookingDateTrigger.querySelector('.uc-dp-value');
 const bookingToday=new Date().toISOString().slice(0,10);
 const bookingDatePicker=mountDatePicker(bookingDateTrigger,{min:bookingToday,view:bookingToday,onChange:iso=>{bookingDateInput.value=iso||'';bookingDateValue.textContent=iso?formatHuman(iso):'Choose a date';bookingDateValue.classList.toggle('is-empty',!iso);}});
 const bookingTimeTrigger=document.querySelector('#bookingTimeTrigger');
 const bookingTimeInput=document.querySelector('#bookingTime');
 const bookingTimeValue=bookingTimeTrigger.querySelector('.uc-dp-value');
 mountTimePicker(bookingTimeTrigger,{label:'Event time',onChange:v=>{bookingTimeInput.value=v||'';bookingTimeValue.textContent=v?formatTime(v):'--:-- --';bookingTimeValue.classList.toggle('is-empty',!v);}});
 if(!needDb())return;
 const [{data:pkgs,error},{data:cats},{data:foods}] = await Promise.all([supabase.from('packages').select('*').eq('is_active',true).order('sort_order'),supabase.from('food_categories').select('*').order('sort_order'),supabase.from('food_items').select('*, food_categories(name)').eq('is_available',true).order('name')]);
 if(error){notify('Could not load packages: '+error.message,true);return;} categories=cats||[];foodItems=foods||[];
 document.querySelector('#pkgchoices').innerHTML=pkgs?.length?pkgs.map(p=>`<label class="pkgchoice"><input type="radio" name="package" value="${p.id}"><span><b>${esc(p.name)}</b><small>${esc(p.description||'')}</small></span><strong>${money(p.price_per_person)}<small>/person</small></strong></label>`).join(''):'<p>No packages available.</p>';
 document.querySelectorAll('[name=package]').forEach(el=>el.addEventListener('change',()=>loadPackage(el.value)));
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});renderMenu();}));
 document.querySelector('#bookingform [name=guest_count]').addEventListener('input',renderSummary);
 document.querySelector('#bookingform').addEventListener('submit',submitBooking);
 const id=new URLSearchParams(location.search).get('package');if(id){const el=document.querySelector(`[name=package][value="${CSS.escape(id)}"]`);if(el){el.checked=true;loadPackage(id);}}
  // Homepage quick-search prefill: editable defaults only. The create_booking
  // server function still validates the date and recomputes every price.
  const query=new URLSearchParams(location.search);
  const date=query.get('date');if(/^\d{4}-\d{2}-\d{2}$/.test(date||''))bookingDatePicker.setValue(date);
  const guests=Number(query.get('guests'));if(Number.isInteger(guests)&&guests>0){const field=document.querySelector('#bookingform [name=guest_count]');if(field)field.value=String(guests);}
  renderSummary();enhanceSelects(document); fixSelectA11y(document);
}
async function loadPackage(id){const {data,error}=await supabase.from('packages').select('*').eq('id',id).single();if(error)return notify(error.message,true);currentPackage=data;selections.clear();const {data:defaults}=await supabase.from('package_food_items').select('food_item_id').eq('package_id',id).eq('is_default',true);(defaults||[]).forEach(x=>selections.add(x.food_item_id));renderMenu();renderSummary();}
async function renderMenu(){const area=document.querySelector('#menuarea');if(!currentPackage){area.innerHTML='<p>Select a package first.</p>';return;}
 const {data:rules}=await supabase.from('package_categories').select('*').eq('package_id',currentPackage.id);currentPackage.package_categories=rules||[];
 const grouped=categories.map(cat=>{const rule=rules?.find(r=>r.category_id===cat.id);if(!rule)return '';const items=foodItems.filter(x=>x.category_id===cat.id && (!x.package_ids || x.package_ids.includes(currentPackage.id)));return `<section class="foodgroup"><div class="grouphead"><h3>${esc(cat.name)}</h3><small>Select ${rule.selection_limit} · ${rule.is_required?'Required':'Optional'}</small></div><div class="foodgrid">${items.map(item=>{const included=Number(item.extra_price||0)===0;return `<label class="fooditem"><input type="checkbox" data-food="${item.id}" data-cat="${cat.id}" ${selections.has(item.id)?'checked':''}><span><b>${esc(item.name)}</b><small>${included?'Included':'+'+money(item.extra_price)+' / person'}</small><small>${esc(item.description||'')}</small></span></label>`;}).join('')}</div></section>`;}).join('');
 area.innerHTML=(grouped||'<p>No food categories are configured for this package yet.</p>')+'<p class="muted tiny">Items marked unavailable are hidden. Special food requests are reviewed separately and are not included in this estimate.</p>';
 area.querySelectorAll('[data-food]').forEach(input=>input.addEventListener('change',()=>{const id=input.dataset.food,cat=input.dataset.cat;if(input.checked){const rule=rules.find(r=>r.category_id===cat);const limit=Number(rule?.selection_limit);const inCategory=[...selections].filter(x=>foodItems.find(f=>f.id===x)?.category_id===cat);if(inCategory.length>=limit){if(limit>=1){const oldest=inCategory[0];selections.delete(oldest);const oldInput=area.querySelector('[data-food="'+oldest+'"]');if(oldInput)oldInput.checked=false;}else{input.checked=false;return;}}selections.add(id);}else{selections.delete(id);}renderSummary();}));
}
function priceData(){const extras=[...selections].map(id=>foodItems.find(x=>x.id===id)).filter(Boolean);return {extras:extras.reduce((s,x)=>s+Number(x.extra_price||0),0),items:extras};}
function renderSummary(){if(!currentPackage)return;const {extras,items}=priceData(),per=Number(currentPackage.price_per_person)+extras,guests=Number(document.querySelector('[name=guest_count]')?.value||0);document.querySelector('#summary').innerHTML=`<div class="sumline"><span>${esc(currentPackage.name)}</span><b>${money(currentPackage.price_per_person)}</b></div><div class="sumline"><span>Food upgrades / person</span><b>${money(extras)}</b></div><div class="sumline total"><span>Estimated / person</span><b>${money(per)}</b></div><div class="sumline"><span>Guests</span><b>${guests}</b></div><div class="sumline grand"><span>Estimated total</span><b>${money(per*guests)}</b></div><p class="tiny muted">${items.length} menu item(s) selected</p><ul class="selectedlist">${items.map(x=>`<li>${esc(x.name)} ${Number(x.extra_price)>0?`(+${money(x.extra_price)})`:''}</li>`).join('')}</ul>`;}
const RPC_SQLSTATE_TO_CODE = {
  '42501': 'UNAUTHENTICATED',
  'P0001': 'MISSING_REQUIRED_FIELDS',
  'P0010': 'INVALID_PACKAGE',
  'P0011': 'PACKAGE_INACTIVE',
  'P0012': 'GUESTS_BELOW_MINIMUM',
  'P0002': 'EVENT_DATE_PAST',
  'P0003': 'MINIMUM_NOTICE_NOT_MET',
  'P0004': 'TIME_SLOT_UNAVAILABLE',
  'P0005': 'TIME_SLOT_COLLISION',
  'P0020': 'INVALID_FOOD_SELECTION',
  'P0021': 'FOOD_ITEM_UNAVAILABLE',
  'P0022': 'MENU_SELECTION_LIMIT_EXCEEDED',
  'P0023': 'MENU_REQUIRED_CATEGORY_MISMATCH',
  'P0024': 'FOOD_ITEM_NOT_IN_PACKAGE',
  'P0030': 'PRICE_TAMPERING_ATTEMPT'
};

function extractRpcErrorCode(error, raw) {
  const prefix = String(raw || '').match(/^([A-Z][A-Z0-9_]*)(?:\s*[:\s])/);
  if (prefix && prefix[1]) return prefix[1];
  if (error?.code && RPC_SQLSTATE_TO_CODE[error.code]) return RPC_SQLSTATE_TO_CODE[error.code];
  return null;
}

function mapRpcErrorToMessage(error) {
  const raw = String(error?.message || '');
  const code = extractRpcErrorCode(error, raw);

  const messages = {
    UNAUTHENTICATED: 'Please sign in or create an account before submitting your booking.',
    MISSING_REQUIRED_FIELDS: 'Please fill in all required event and contact fields.',
    INVALID_PACKAGE: 'The selected package does not exist. Please re-select a package.',
    PACKAGE_INACTIVE: 'The selected package is currently unavailable. Please choose another package.',
    GUESTS_BELOW_MINIMUM: `This package requires at least ${currentPackage?.minimum_guests || ''} guests.`.trim(),
    EVENT_DATE_PAST: 'Event date cannot be in the past.',
    MINIMUM_NOTICE_NOT_MET: 'Bookings require at least 3 calendar days advance notice.',
    TIME_SLOT_UNAVAILABLE: 'The selected date and time is blocked for catering. Please choose another time.',
    TIME_SLOT_COLLISION: 'An approved reservation already exists at this exact time. Please select another time.',
    INVALID_FOOD_SELECTION: 'One or more selected dishes could not be found. Please refresh your menu choices.',
    FOOD_ITEM_UNAVAILABLE: 'One or more selected dishes are currently unavailable. Please adjust your menu.',
    MENU_SELECTION_LIMIT_EXCEEDED: 'You selected more items than allowed for a menu category. Please adjust your menu.',
    MENU_REQUIRED_CATEGORY_MISMATCH: 'Please select the required number of items for each menu category.',
    FOOD_ITEM_NOT_IN_PACKAGE: 'One or more selected dishes are not offered by this package. Please adjust your menu.',
    PRICE_TAMPERING_ATTEMPT: 'Invalid booking request. Pricing has been recalculated based on official menu rules.'
  };

  if (code && messages[code]) return messages[code];
  for (const key of Object.keys(messages)) {
    if (raw.includes(key)) return messages[key];
  }
  return 'We could not submit your booking. Please try again or contact JMFoodies.';
}

async function submitBooking(e){
  e.preventDefault();
  const form = e.currentTarget;
  /* Date/time live in hidden inputs behind their picker triggers, so native
     reportValidity() cannot point at them. Fail here with a perceivable prompt. */
  if (!form.querySelector('#bookingDate')?.value) { notify('Please choose an event date.', true); document.querySelector('#bookingDateTrigger')?.focus(); return; }
  if (!form.querySelector('#bookingTime')?.value) { notify('Please choose an event time.', true); document.querySelector('#bookingTimeTrigger')?.focus(); return; }
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  if(!currentPackage)return notify('Please choose a package.',true);
  const f=new FormData(form),guests=Number(f.get('guest_count')),minimum=Number(currentPackage.minimum_guests||1);
  if (!Number.isInteger(guests) || guests <= 0) return notify('Guests must be a whole number greater than zero.', true);
  if(guests<minimum)return notify(`This package requires at least ${minimum} guests.`,true);

const { data: rules, error: rulesError } = await supabase
  .from('package_categories')
  .select('*')
  .eq('package_id', currentPackage.id);

if (rulesError) return notify('Could not load menu rules. Please try again.', true);

for (const rule of rules || []) {
  const selectedCount = [...selections].filter(id =>
    foodItems.some(item =>
      item.id === id && item.category_id === rule.category_id
    )
  ).length;

  const categoryName =
    categories.find(c => c.id === rule.category_id)?.name || 'Menu category';

  if (selectedCount > Number(rule.selection_limit)) {
    return notify(
      `You selected more items than allowed for ${categoryName}.`,
      true
    );
  }

  if (rule.is_required && selectedCount !== Number(rule.selection_limit)) {
    return notify(
      `Please select exactly ${rule.selection_limit} item(s) for ${categoryName}.`,
      true
    );
  }
}

 const user=await getUser();if(!user){notify('Please sign in or create an account before submitting.',true);return;}
 // Client-side estimate for display only; never sent as billable total.
 const {extras}=priceData();const base=Number(currentPackage.price_per_person),extra=extras,per=base+extra,total=per*guests;
 const selected_food_item_ids=[...selections];
 const payload={package_id:currentPackage.id,full_name:f.get('full_name'),email:f.get('email'),phone:f.get('phone'),event_name:f.get('event_name'),event_type:f.get('event_type'),event_date:f.get('event_date'),event_time:f.get('event_time'),venue:f.get('venue'),guest_count:guests,menu_mode:mode,selected_food_item_ids,special_requests:f.get('special_requests')||null,special_food_request:f.get('special_food_request')||null};
 const {data,error}=await supabase.rpc('create_booking',{payload});
 if(error){notify(mapRpcErrorToMessage(error),true);return;}
 recordTimeHabit(f.get('event_time'));
 location.href='/track-booking?ref='+encodeURIComponent(data.booking_reference);
}

async function trackPage(){
  const user = await getUser();
  await shell(`
    <section class="pagehead">
      <h1>Track your booking</h1>
      <p>${user ? 'Enter your booking reference to view its status and details.' : 'Sign in to view your requests, or enter your booking reference.'}</p>
    </section>

    <section class="panel narrow">
      <form id="trackform">
        <label>
          Booking reference
          <input name="ref" placeholder="JM-…" required>
        </label>
        <button class="btn">Find booking</button>
      </form>
      <div id="trackresult"></div>
    </section>
  `);

  if(!needDb()) return;

  const ref = new URLSearchParams(location.search).get('ref');

  if(ref){
    document.querySelector('[name=ref]').value = ref;
  }

  document.querySelector('#trackform').addEventListener('submit', async e => {
    e.preventDefault();

    const bookingRef = new FormData(e.currentTarget)
      .get('ref').trim();

    const area = document.querySelector('#trackresult');
    area.innerHTML = skeleton('panel');

    const {data, error} = await supabase
      .from('bookings')
      .select(`
  id,
  package_id,
  booking_reference,
  event_name,
  event_date,
  event_time,
  event_type,
  venue,
  guest_count,
  base_price_per_person,
  extra_price_per_person,
  final_price_per_person,
  estimated_total,
  special_requests,
  special_food_request,
  menu_mode,
  status,
  created_at
`)
      .eq('booking_reference', bookingRef)
      .maybeSingle();

    if(error){
      area.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
      return;
    }

    if(!data){
      area.innerHTML = '<p>No booking found. Check the reference and try again.</p>';
      return;
    }


// Retrieve the selected package
const {data: packageData, error: packageError} = await supabase
  .from('packages')
  .select('name, description')
  .eq('id', data.package_id)
  .maybeSingle();

// Retrieve the food selections saved with this booking
const {data: foodSelections, error: foodError} = await supabase
  .from('booking_food_items')
  .select('item_name_snapshot, category_name_snapshot, extra_price_snapshot')
  .eq('booking_id', data.id)
  .order('category_name_snapshot');

// Log retrieval errors for troubleshooting
if(packageError){
  console.error('Package details:', packageError.message);
}

if(foodError){
  console.error('Food selections:', foodError.message);
}


    const status = String(data.status || '').toLowerCase();

    const steps = [
      {key:'submitted', label:'Booking submitted'},
      {key:'review', label:'Under review'},
      {key:'approved', label:'Booking approved'},
      {key:'completed', label:'Event completed'}
    ];

    let currentStep = 0;

    if(['pending', 'under_review'].includes(status)){
      currentStep = 1;
    } else if(['approved', 'confirmed'].includes(status)){
      currentStep = 2;
    } else if(status === 'completed'){
      currentStep = 3;
    }

    const isCancelled = ['cancelled', 'rejected'].includes(status);

    const timeline = isCancelled
      ? `
        <div class="booking-timeline cancelled">
          <div class="timeline-line"></div>
          <div class="timeline-step done">
            <span class="timeline-dot" aria-hidden="true">✓</span>
            <div>
              <strong>Booking submitted</strong>
              <small>Your reservation was received.</small>
            </div>
          </div>
          <div class="timeline-step current">
            <span class="timeline-dot" aria-hidden="true">!</span>
            <div>
              <strong>${status === 'cancelled' ? 'Booking cancelled' : 'Booking rejected'}</strong>
              <small>${status === 'cancelled' ? 'This reservation has been cancelled.' : 'This reservation was not approved.'}</small>
            </div>
          </div>
        </div>
      `
      : `
        <div class="booking-timeline">
          <div class="timeline-line"></div>
          ${steps.map((step, index) => {
            const done = index < currentStep;
            const active = index === currentStep;

            return `
              <div class="timeline-step ${done ? 'done' : ''} ${active ? 'current' : ''}">
                <span class="timeline-dot" aria-hidden="true">
                  ${done ? '✓' : index + 1}
                </span>
                <div>
                  <strong>${step.label}</strong>
                  <small>
                    ${active ? 'Current booking status' :
                      done ? 'Completed' : 'Waiting for previous step'}
                  </small>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

    
area.innerHTML = `
  <div class="trackcard">

    <span class="status">${esc(status)}</span>

    <h2>${esc(data.event_name)}</h2>

    <p>
      ${esc(data.event_type)}
      · ${esc(formatEventDate(data.event_date))}
      at ${esc(formatEventTime(data.event_time))}
    </p>

    <p>
      ${esc(data.venue)}
      · ${esc(data.guest_count)} guests
    </p>

    <hr>

    <h3>Booking progress</h3>
    ${timeline}

    <hr>

    <h3>Booking details</h3>

    <div class="sumline">
      <span>Catering package</span>
      <b>${esc(packageData?.name || 'Package information unavailable')}</b>
    </div>

    ${packageData?.description ? `
      <p class="tiny muted">${esc(packageData.description)}</p>
    ` : ''}

    <h4>Selected food items</h4>

    ${
      foodError
        ? '<p class="muted">Food selections could not be loaded.</p>'
        : foodSelections?.length
          ? `
            <div class="booking-food-list">
              ${
                Object.entries(
                  foodSelections.reduce((groups, item) => {
                    const category = item.category_name_snapshot || 'Other items';

                    (groups[category] ||= []).push(item);

                    return groups;
                  }, {})
                ).map(([category, items]) => `
                  <div class="food-category">

                    <strong>${esc(category)}</strong>

                    <ul>
                      ${items.map(item => `
                        <li>
                          ${esc(item.item_name_snapshot)}

                          ${
                            Number(item.extra_price_snapshot) > 0
                              ? `<span>+${money(item.extra_price_snapshot)} / person</span>`
                              : ''
                          }
                        </li>
                      `).join('')}
                    </ul>

                  </div>
                `).join('')
              }
            </div>
          `
          : '<p class="muted">No individual food selections were recorded.</p>'
    }

    ${
      data.special_requests
        ? `
          <h4>Special instructions</h4>
          <p>${esc(data.special_requests)}</p>
        `
        : ''
    }

    ${
      data.special_food_request
        ? `
          <h4>Special food request</h4>
          <p>${esc(data.special_food_request)}</p>
          <p class="tiny muted">
            Subject to administrator approval and not included in the estimate.
          </p>
        `
        : ''
    }

    <hr>

    <h3>Price breakdown</h3>

    <div class="sumline">
      <span>Base price / person</span>
      <b>${money(data.base_price_per_person)}</b>
    </div>

    <div class="sumline">
      <span>Food upgrades / person</span>
      <b>${money(data.extra_price_per_person)}</b>
    </div>

    <div class="sumline">
      <span>Final price / person</span>
      <b>${money(data.final_price_per_person)}</b>
    </div>

    <div class="sumline">
      <span>Number of guests</span>
      <b>${esc(data.guest_count)}</b>
    </div>

    <div class="sumline total">
      <span>Estimated total</span>
      <b>${money(data.estimated_total)}</b>
    </div>

       <p class="tiny muted">
      Reference: ${esc(data.booking_reference)}
    </p>

    <hr>

    <h3>Cancellation request</h3>

    <p class="muted">
      Need to cancel this booking? You may submit a request for our
      administrator to review.
    </p>

    <div id="cancellationSection">
      <span class="sk-line" style="width:60%;height:10px"></span>
    </div>

  </div>
`;
    // Load the customer's latest cancellation request
    const cancellationSection = document.querySelector('#cancellationSection');

    if (cancellationSection) {
      const { data: cancellationRequest, error: cancellationError } =
        await supabase
          .from('booking_cancellation_requests')
          .select('id, reason, status, admin_note, created_at')
          .eq('booking_id', data.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

      if (cancellationError) {
        cancellationSection.innerHTML = `
          <p class="muted">
            Unable to load cancellation request status.
          </p>
        `;
      } else if (cancellationRequest?.status === 'pending') {
        cancellationSection.innerHTML = `
          <p><strong>Request status:</strong> Pending review</p>
          <p class="tiny muted">
            Your cancellation request is waiting for administrator review.
          </p>
        `;
      } else if (cancellationRequest?.status === 'approved') {
        cancellationSection.innerHTML = `
          <p><strong>Request status:</strong> Approved</p>
          <p class="tiny muted">
            Your cancellation request has been approved.
          </p>
        `;
           } else if (cancellationRequest?.status === 'rejected') {
        cancellationSection.innerHTML = `
          <p><strong>Previous request:</strong> Rejected</p>
          ${cancellationRequest.admin_note
            ? `<p class="tiny muted">Admin note: ${esc(cancellationRequest.admin_note)}</p>`
            : ''}
          <p class="tiny muted">
            You may submit another request if needed.
          </p>
        `;
      } else if (
        ['pending', 'under_review', 'approved', 'confirmed'].includes(data.status)
      ) {
        cancellationSection.innerHTML = `
          <form id="cancellationRequestForm">
            <label for="cancellationReason">
              Why do you want to cancel this booking?
            </label>

            <textarea
              id="cancellationReason"
              name="reason"
              rows="4"
              required
              placeholder="Please explain your reason..."
            ></textarea>

            <button type="submit" class="btn">
              Request Cancellation
            </button>

            <p class="tiny muted">
              Your booking will not be cancelled immediately.
              An administrator must review your request first.
            </p>
          </form>
        `;
      } else {
        cancellationSection.innerHTML = `
          <p class="muted">
            Cancellation requests are unavailable for this booking.
          </p>
        `;
      }

      // Handle cancellation request submission
      document.querySelector('#cancellationRequestForm')
        ?.addEventListener('submit', async event => {
          event.preventDefault();

          const form = event.currentTarget;
          const reason = new FormData(form).get('reason').trim();
          const button = form.querySelector('button[type="submit"]');

          if (!reason) {
            return notify('Please provide a reason for cancellation.', true);
          }

          const user = await getUser();

          if (!user) {
            return notify('Please sign in before requesting cancellation.', true);
          }

          button.disabled = true;
          button.textContent = 'Submitting...';

          const { error } = await supabase
            .from('booking_cancellation_requests')
            .insert({
              booking_id: data.id,
              customer_id: user.id,
              reason: reason,
              status: 'pending'
            });

          if (error) {
            button.disabled = false;
            button.textContent = 'Request Cancellation';

            return notify(error.message, true);
          }

          cancellationSection.innerHTML = `
            <p><strong>Request status:</strong> Pending review</p>
            <p class="tiny muted">
              Your cancellation request has been submitted successfully.
              Please wait for administrator review.
            </p>
            <p class="tiny muted">
              Reason: ${esc(reason)}
            </p>
          `;

          notify('Cancellation request submitted successfully.');
        });

    }
  });

  if(ref){
    document.querySelector('#trackform')
      .requestSubmit();
  }
}

async function accountPage(){
  const user = await getUser();

  if(!user){
    location.href = '/login';
    return;
  }

  if(user.role === 'admin'){
    location.href = '/admin/dashboard';
    return;
  }

  if(user.role !== 'customer'){
    await shell('<section class="panel"><h1>Account unavailable</h1><p>Your account profile could not be verified.</p></section>');
    return;
  }

  await shell(`
    <section class="pagehead">
      <h1>Welcome back, ${esc(user.full_name || 'Customer')}!</h1>
      <p>Manage your profile and keep track of your celebrations.</p>
    </section>

    <section class="panel">
      <div class="sectionhead">
        <h2>Profile information</h2>
      </div>
      <div id="accountProfile">${skeleton('panel')}</div>
    </section>
  `);

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, phone')
    .eq('id', user.id)
    .maybeSingle();

  if(profileError){
    document.querySelector('#accountProfile').textContent = profileError.message;
  } else {
   
document.querySelector('#accountProfile').innerHTML = `
  <form id="profileForm" class="formgrid">
    <label>
      Full name
      <input
        type="text"
        name="full_name"
        value="${esc(profile?.full_name || '')}"
        required
      >
    </label>

    <label>
      Email address
      <input
        type="email"
        value="${esc(user.email || '')}"
        disabled
      >
    </label>

    <label class="wide">
      Phone number
      <input
        type="tel"
        name="phone"
        value="${esc(profile?.phone || '')}"
        placeholder="Enter your phone number"
      >
    </label>

    <label class="wide">
      <span class="label-text">Default event / delivery address <span class="field-hint">(optional)</span></span>
      <textarea
        name="address"
        rows="3"
        placeholder="Street or venue, barangay / city&#10;Landmark or access notes"
      >${esc(user.user_metadata?.address || '')}</textarea>
    </label>

    <div class="wide form-footer">
      <p><strong>Account type:</strong> CUSTOMER</p>
      <button type="submit" class="btn">Save changes</button>
    </div>
  </form>
`;

  }

document.querySelector('#profileForm')?.addEventListener('submit', async e => {
  e.preventDefault();

  // Capture the form now: e.currentTarget is null once the handler awaits.
  const formEl = e.currentTarget;
  const form = new FormData(formEl);

  const full_name = form.get('full_name').trim();
  const phone = form.get('phone').trim();
  const address = (form.get('address') || '').trim();

  if(!full_name){
    return notify('Please enter your full name.', true);
  }

  const { error } = await supabase
    .from('profiles')
    .update({ full_name, phone: phone || null })
    .eq('id', user.id);

  if(error){
    return notify(error.message, true);
  }

  // Address lives in the signed-in user's metadata: no schema change needed
  // and the anon key may update its own user.
  const { error: addressError } = await supabase.auth.updateUser({ data: { address: address || null } });
  if(addressError){
    return notify(addressError.message, true);
  }
  clearUserCache();

  notify('Profile updated successfully.');

  document.querySelector('.pagehead h1').textContent =
    `Welcome back, ${full_name}!`;

  formEl.querySelector('[name="full_name"]').value = full_name;
  formEl.querySelector('[name="address"]').value = address;
});
}


function fixSelectA11y(root=document){
  root.querySelectorAll('.cs').forEach(wrap=>{
    const sel=wrap.querySelector('select');
    const trigger=wrap.querySelector('.cs-trigger');
    if(sel && trigger && !trigger.hasAttribute('aria-label') && !trigger.hasAttribute('aria-labelledby')){
      const clone=sel.closest('label')?.cloneNode(true);
      let label='';
      if(clone){ clone.querySelectorAll('select,.cs').forEach(n=>n.remove()); label=clone.textContent.trim(); }
      if(!label && sel.name) label=sel.name.replace(/_/g,' ');
      if(label) trigger.setAttribute('aria-label', label);
    }
    if(sel) sel.setAttribute('tabindex','-1');
  });
}

async function myBookingsPage(){
  const user = await getUser();

  if(!user){
    location.href = '/login';
    return;
  }

  if(user.role === 'admin'){
    location.href = '/admin/dashboard';
    return;
  }

  if(user.role !== 'customer'){
    await shell('<section class="panel"><h1>Access unavailable</h1><p>Your account could not be verified.</p></section>');
    return;
  }

  await shell(`
    <section class="pagehead">
      <h1>My Bookings</h1>
      <p>View and monitor all your catering reservations.</p>
    </section>

    <section class="panel">
      <div class="sectionhead">
        <h2>Booking history</h2>
      </div>
      <form class="booking-toolbar" id="bookingRefForm">
        <label class="booking-filter">
          <span>Booking reference</span>
          <input id="bookingRefInput" name="ref" placeholder="JM-…" autocomplete="off" required>
        </label>
        <button class="btn" type="submit">Find booking</button>
        <span class="tiny muted">Look up a reference, or filter the list by event date below.</span>
      </form>
      <div id="bookingRefResult" role="status" aria-live="polite"></div>
      <div id="myBookingList">${skeleton('rows')}</div>
    </section>
  `);

  const { data: bookings, error } = await supabase
    .from('bookings')
    .select('id, booking_reference, event_name, event_type, event_date, event_time, venue, guest_count, estimated_total, status, created_at')
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  const area = document.querySelector('#myBookingList');

  document.querySelector('#bookingRefForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const result = document.querySelector('#bookingRefResult');
    const ref = document.querySelector('#bookingRefInput').value.trim().toUpperCase();
    if (!ref || !result) return;
    result.innerHTML = '<p class="muted">Searching…</p>';
    const { data: found, error: lookupError } = await supabase
      .from('bookings')
      .select('id, booking_reference, event_name, event_date, guest_count, estimated_total, status')
      .eq('customer_id', user.id)
      .eq('booking_reference', ref)
      .maybeSingle();
    if (lookupError) {
      result.innerHTML = `<p class="error" role="alert">${esc(lookupError.message)}</p>`;
      return;
    }
    if (!found) {
      result.innerHTML = `<p class="muted">No booking found with reference ${esc(ref)}.</p>`;
      return;
    }
    result.innerHTML = `
      <div class="ref-result">
        <div class="ref-result-head">
          <strong>${esc(found.booking_reference)}</strong>
          <span class="status status-${esc(found.status)}">${esc(HUB_STATUS[found.status] || found.status)}</span>
        </div>
        <p>${esc(found.event_name)} · ${esc(formatEventDate(found.event_date))} · ${esc(found.guest_count)} guests · ${money(found.estimated_total)}</p>
        <a href="/track-booking?ref=${encodeURIComponent(found.booking_reference)}">View full details</a>
      </div>`;
  });

  if(error){
    area.textContent = 'Could not load bookings: ' + error.message;
    return;
  }

  if(!bookings?.length){
    area.innerHTML = `
      <p class="muted">You haven't made any bookings yet.</p>
      <a class="btn" href="/packages">Explore packages</a>
    `;
    return;
  }

  const all = bookings;
  const PER_PAGE = 10;
  let filterDate = '';
  let page = 1;

  const filtered = () => filterDate ? all.filter(b => b.event_date === filterDate) : all;

  const render = (focusSelector) => {
    const rows = filtered();
    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    page = Math.min(page, pages);
    const start = (page - 1) * PER_PAGE;
    const slice = rows.slice(start, start + PER_PAGE);
    const pagerChevron = dir => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M${dir === 'prev' ? 15 : 9} 6l${dir === 'prev' ? '-6 6 6' : '6 6-6'} 6"/></svg>`;
    const pagerPages = [];
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - page) <= 1) pagerPages.push(p);
      else if (pagerPages[pagerPages.length - 1] !== 'gap') pagerPages.push('gap');
    }

    area.innerHTML = `
      <div class="booking-toolbar">
        <label class="booking-filter">
          <span id="bookingDateLabel">Event date</span>
          <button type="button" class="uc-dp-trigger" id="bookingDateTrigger" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="bookingDateLabel">
            <span class="uc-dp-value ${filterDate ? '' : 'is-empty'}">${filterDate ? formatHuman(filterDate) : 'Choose a date'}</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>
          </button>
        </label>
        <button type="button" class="btn outline" id="bookingFilterClear" ${filterDate ? '' : 'disabled'}>Clear</button>
        <span class="tiny muted">${rows.length} booking${rows.length === 1 ? '' : 's'}</span>
      </div>
      ${rows.length ? `
        <div class="tablewrap">
          <table class="my-bookings-table" aria-label="Booking history">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Event</th>
                <th>Event date</th>
                <th>Guests</th>
                <th>Estimated total</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${slice.map(b => `
                <tr>
                  <td>
                    <a href="/track-booking?ref=${encodeURIComponent(b.booking_reference)}">
                      ${esc(b.booking_reference)}
                    </a>
                  </td>
                  <td>${esc(b.event_name)}</td>
                  <td>${esc(b.event_date)}</td>
                  <td>${esc(b.guest_count)}</td>
                  <td>${money(b.estimated_total)}</td>
                  <td><span class="status status-${esc(b.status)}">${esc(HUB_STATUS[b.status] || b.status)}</span></td>
                  <td>${(b.status==='pending'||b.status==='under_review')?`<button class="btn outline" data-edit="${b.id}">Edit guests</button>`:''}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="pagination-bar is-centered">
          <p class="tiny muted">Showing ${start + 1}–${Math.min(start + PER_PAGE, rows.length)} of ${rows.length}</p>
          <nav class="pager" aria-label="Booking pages">
            <button type="button" data-page-btn="prev" aria-label="Previous page" ${page === 1 ? 'disabled' : ''}>${pagerChevron('prev')}</button>
            ${pagerPages.map(p => p === 'gap'
              ? '<span class="pager-gap" aria-hidden="true">…</span>'
              : `<button type="button" data-page-btn="${p}" ${p === page ? 'class="is-current" aria-current="page"' : ''}>${p}</button>`).join('')}
            <button type="button" data-page-btn="next" aria-label="Next page" ${page === pages ? 'disabled' : ''}>${pagerChevron('next')}</button>
          </nav>
        </div>
      ` : `<p class="muted">No bookings on ${esc(formatHuman(filterDate) || filterDate)}.</p>`}
    `;

    const dateTrigger = area.querySelector('#bookingDateTrigger');
    if (dateTrigger) {
      mountDatePicker(dateTrigger, {
        min: '2000-01-01',
        value: filterDate,
        view: filterDate || undefined,
        onChange: iso => { filterDate = iso || ''; page = 1; render('#bookingDateTrigger'); }
      });
    }
    area.querySelector('#bookingFilterClear')?.addEventListener('click', () => {
      filterDate = '';
      page = 1;
      render('#bookingDateTrigger');
    });
    area.querySelectorAll('[data-page-btn]').forEach(btn => btn.addEventListener('click', () => {
      const target = btn.dataset.pageBtn;
      if (target === 'prev') page -= 1;
      else if (target === 'next') page += 1;
      else page = Number(target);
      render(`[data-page-btn="${target}"]`);
    }));

    area.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.edit;
        const b = all.find(x => x.id === id);
        if (!b) return;
        const cell = btn.parentElement;
        if (!cell) return;
        cell.innerHTML = `<form class="inline-edit" data-edit-form="${id}" aria-label="Edit guest count for ${esc(b.booking_reference)}">
          <label for="guests-${id}">Guests</label>
          <input id="guests-${id}" name="guests" type="number" min="1" value="${esc(b.guest_count)}" aria-describedby="edit-status-${id}" required>
          <button type="submit" class="btn">Save</button>
          <button type="button" class="btn outline" data-cancel>Cancel</button>
          <div id="edit-status-${id}" role="status" aria-live="polite" class="tiny"></div>
        </form>`;
        const form = cell.querySelector(`[data-edit-form="${id}"]`);
        const statusEl = cell.querySelector(`#edit-status-${id}`);
        form?.querySelector('[data-cancel]')?.addEventListener('click', () => render(`[data-edit="${id}"]`));
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const guests = Number(new FormData(form).get('guests'));
          if (!Number.isInteger(guests) || guests <= 0) {
            if (statusEl) statusEl.textContent = 'Guests must be a whole number greater than zero.';
            return;
          }
          if (statusEl) statusEl.textContent = 'Saving...';
          const { data: items } = await supabase
            .from('booking_food_items')
            .select('food_item_id')
            .eq('booking_id', id);
          const selected = (items || []).map(x => x.food_item_id);
          const { data: full } = await supabase
            .from('bookings')
            .select('special_requests,special_food_request,menu_mode')
            .eq('id', id)
            .single();
          const { error } = await supabase.rpc('update_booking', {
            p_booking_id: id,
            payload: {
              guest_count: guests,
              menu_mode: full?.menu_mode || 'custom',
              selected_food_item_ids: selected,
              special_requests: full?.special_requests || '',
              special_food_request: full?.special_food_request || ''
            }
          });
          if (error) {
            if (statusEl) statusEl.textContent = error.message;
            notify(error.message, true);
          } else {
            b.guest_count = guests;
            render();
            notify('Booking updated. It will be re-reviewed by our team.');
          }
        });
        form?.querySelector('input[name="guests"]')?.focus();
      });
    });

    // Re-render replaces the controls; keep keyboard focus on the same one.
    if (focusSelector) {
      for (const sel of focusSelector.split(',')) {
        const target = area.querySelector(sel.trim());
        if (target && !target.disabled) { target.focus(); break; }
      }
    }
  };
  render();
}


async function notificationsPage(){
  const user = await getUser();

  if(!user){
    location.href = '/login';
    return;
  }

  if(user.role === 'admin'){
    location.href = '/admin/dashboard';
    return;
  }

  if(user.role !== 'customer'){
    await shell('<section class="panel"><h1>Access unavailable</h1></section>');
    return;
  }

  await shell(`
    <section class="pagehead">
      <h1>Notifications</h1>
      <p>Stay updated on your JMFoodies bookings and requests.</p>
    </section>

    <section class="panel">
      <div class="sectionhead">
        <h2>Your notifications</h2>
        <button class="btn outline" id="markAllRead" type="button">
          Mark all as read
        </button>
      </div>
      <div id="notificationList">${skeleton('rows')}</div>
    </section>
  `);

  const area = document.querySelector('#notificationList');

  async function loadNotifications(){
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, type, is_read, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if(error){
      area.textContent = 'Could not load notifications: ' + error.message;
      return;
    }

    if(!data?.length){
      area.innerHTML = '<p class="muted">You have no notifications yet.</p>';
      const markAll = document.querySelector('#markAllRead');
      if(markAll) markAll.disabled = true;
      return;
    }

    area.innerHTML = `
      <ul class="notif-list">
        ${data.map(n => `
          <li class="notif-item${n.is_read ? ' is-read' : ''}">
            <div class="notif-head">
              <h3>${esc(n.title)}</h3>
              <span class="status">${n.is_read ? 'Read' : 'Unread'}</span>
            </div>
            <p>${esc(n.message)}</p>
            <div class="notif-foot">
              <span class="tiny muted">
                ${new Date(n.created_at).toLocaleString('en-PH', {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })}
              </span>
              ${n.is_read ? '' : `
                <button class="btn outline" type="button" data-mark-read="${n.id}">
                  Mark as read
                </button>
              `}
            </div>
          </li>
        `).join('')}
      </ul>
    `;
    const markAll = document.querySelector('#markAllRead');
    if(markAll) markAll.disabled = !data.some(n => !n.is_read);

    area.querySelectorAll('[data-mark-read]').forEach(button => {
      button.addEventListener('click', async () => {
        const { error } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', button.dataset.markRead)
          .eq('user_id', user.id);

        if(error){
          notify(error.message, true);
          return;
        }

        loadNotifications();
      });
    });
  }

  document.querySelector('#markAllRead').addEventListener('click', async () => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if(error){
      notify(error.message, true);
      return;
    }

    loadNotifications();
  });

  await loadNotifications();
}

async function adminDashboard() {
  if (!await requireAdmin()) return;

  adminShell(`
    <div class="dashboard-heading">
      <div><p class="eyebrow">JMFoodies · Admin</p><h1>Business dashboard</h1>
      <p class="muted">A live overview of your catering bookings and business activity.</p></div>
      <a class="button" href="/admin/bookings">Manage bookings</a>
    </div>
    <div id="dashboardStats" class="dashboard-stats">${skeleton('stats')}</div>
    <div id="financeStats" class="dashboard-stats finance-stats"><div class="panel">Loading financial summary…</div></div>
    <div class="dashboard-grid">
      <section class="panel dashboard-panel">
        <div class="sectionhead"><div><h2 id="weeklyTitle">Booking value this week</h2><p class="muted" id="weeklySubtitle">Estimated value of bookings created each day</p></div><div class="chart-range" role="group" aria-label="Booking value period"><button type="button" data-range="week" aria-pressed="true">Week</button><button type="button" data-range="month" aria-pressed="false">Month</button><button type="button" data-range="year" aria-pressed="false">Year</button></div></div>
        <div id="weeklySales" class="weekly-chart">${skeleton('stats')}</div>
      </section>
      <section class="panel dashboard-panel">
        <div class="sectionhead"><div><h2>Bookings by package</h2><p class="muted">Most frequently booked packages</p></div></div>
        <div id="packageBreakdown" class="package-breakdown"><p class="muted">Loading…</p></div>
      </section>
      <section class="panel dashboard-panel dashboard-wide">
        <div class="sectionhead"><div><h2>Upcoming catering events</h2><p class="muted">Your next scheduled events</p></div><a href="/admin/bookings">View all</a></div>
        <div id="upcomingEvents">${skeleton('table')}</div>
      </section>
      <section class="panel dashboard-panel dashboard-wide">
        <div class="sectionhead"><div><h2>Recent bookings</h2><p class="muted">Latest customer booking activity</p></div><a href="/admin/bookings">Manage</a></div>
        <div id="recentBookings">${skeleton('table')}</div>
      </section>
    </div>
    <section class="dashboard-data-note"><strong>Financial records</strong><span>Payments and expenses are recorded separately from booking estimates. Cash difference is payments received minus expenses recorded; it is not an accrual-basis net profit.</span><a href="/admin/payments">Manage payments</a> · <a href="/admin/expenses">Manage expenses</a></section>
  `);

  const today = new Date();
  const localDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const todayKey = localDate(today);
  const weekStart = new Date(today); weekStart.setDate(today.getDate()-6); weekStart.setHours(0,0,0,0);
  const weekKey = localDate(weekStart);
  const [{data: bookings, error}, {count: customers}] = await Promise.all([
    supabase.from('bookings').select('id,booking_reference,event_name,event_date,guest_count,status,estimated_total,created_at,packages(name)').order('created_at',{ascending:false}),
    supabase.from('profiles').select('*',{count:'exact',head:true}).eq('role','customer')
  ]);

  if (error) {
    document.querySelector('#dashboardStats').innerHTML = `<div class="panel"><p class="error-text">Unable to load dashboard data: ${esc(error.message)}</p></div>`;
    return;
  }
  const rows = bookings || [];
  const [{data: payments, error: paymentsError}, {data: expenses, error: expensesError}] = await Promise.all([
    supabase.from('payments').select('booking_id,amount,payment_date'),
    supabase.from('expenses').select('amount,expense_date')
  ]);
  const financeBox = document.querySelector('#financeStats');
  if (paymentsError || expensesError) {
    financeBox.innerHTML = `<div class="panel"><strong>Financial tables not ready</strong><p class="muted">Run <code>database/08_financial_management.sql</code> in Supabase SQL Editor, then refresh. Booking overview remains available.</p></div>`;
  } else {
    const paidRows = payments || [], expenseRows = expenses || [];
    const receivedToday = paidRows.filter(p=>p.payment_date===todayKey).reduce((n,p)=>n+Number(p.amount||0),0);
    const expensesToday = expenseRows.filter(e=>e.expense_date===todayKey).reduce((n,e)=>n+Number(e.amount||0),0);
    const validBookings = rows.filter(b=>!['cancelled','rejected'].includes(b.status));
    const paidByBooking = new Map(); paidRows.forEach(p=>paidByBooking.set(p.booking_id,(paidByBooking.get(p.booking_id)||0)+Number(p.amount||0)));
    const receivables = validBookings.reduce((n,b)=>n+Math.max(0,Number(b.estimated_total||0)-(paidByBooking.get(b.id)||0)),0);
    const cashDifference = receivedToday-expensesToday;
    financeBox.innerHTML = [
      ['Payments received today',money(receivedToday),'Recorded customer collections','good'],
      ['Expenses today',money(expensesToday),'Recorded operating costs','warm'],
      ['Cash difference today',money(cashDifference),'Collections minus expenses','neutral'],
      ['Outstanding balances',money(receivables),'Estimated booking value less payments','neutral']
    ].map(([label,value,sub,tone])=>`<article class="dashboard-stat ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(sub)}</small></article>`).join('');
  }
  const sum = list => list.reduce((total,b) => total + Number(b.estimated_total || 0), 0);
  const todaysBookings = rows.filter(b => (b.created_at || '').slice(0,10) === todayKey);
  const completed = rows.filter(b => b.status === 'completed');
  const upcoming = rows.filter(b => b.event_date >= todayKey && !['cancelled','rejected','completed'].includes(b.status)).sort((a,b)=>a.event_date.localeCompare(b.event_date));
  const pending = rows.filter(b => ['pending','under_review'].includes(b.status)).length;
  const confirmed = rows.filter(b => ['approved','confirmed'].includes(b.status)).length;
  const stats = [
    ['Total bookings', rows.length, 'All booking records', 'neutral'],
    ["Today's booking value", money(sum(todaysBookings)), `${todaysBookings.length} bookings created today`, 'warm'],
    ['Completed event value', money(sum(completed)), `${completed.length} completed events · estimated value`, 'good'],
    ['Upcoming events', upcoming.length, `${confirmed} approved / confirmed · ${pending} awaiting review`, 'neutral']
  ];
  document.querySelector('#dashboardStats').innerHTML = stats.map(([label,value,sub,tone])=>`<article class="dashboard-stat ${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(sub)}</small></article>`).join('');

  const dayValue = key => sum(rows.filter(b=>(b.created_at||'').slice(0,10)===key));
  const monthValue = key => sum(rows.filter(b=>(b.created_at||'').slice(0,7)===key));
  const shortDate = d => d.toLocaleDateString('en-PH',{month:'short',day:'numeric'});
  const chartCopy = {
    week:['Booking value this week','Estimated value of bookings created each day'],
    month:['Booking value this month','Last 30 days · estimated value created each day'],
    year:['Booking value this year','Last 12 months · estimated value created each month']
  };
  const chartSeries = range => {
    if (range === 'year') return Array.from({length:12},(_,i)=>{const d=new Date(today.getFullYear(),today.getMonth()-11+i,1);const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;return {key,label:d.toLocaleDateString('en-PH',{month:'short'}),full:d.toLocaleDateString('en-PH',{month:'long',year:'numeric'}),value:monthValue(key)};});
    const days = range === 'week' ? 7 : 30;
    const start = new Date(today); start.setDate(today.getDate()-(days-1)); start.setHours(0,0,0,0);
    return Array.from({length:days},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const key=localDate(d);return {key,label:days===7?d.toLocaleDateString('en-PH',{weekday:'short'}):shortDate(d),full:d.toLocaleDateString('en-PH',{weekday:'short',month:'short',day:'numeric'}),value:dayValue(key),edge:i===0||i===days-1};});
  };
  const niceMax = v => { const p = 10 ** Math.floor(Math.log10(v)); const n = v/p; return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p; };
  const tickLabel = n => n >= 1000000 ? `₱${(n/1000000).toLocaleString('en-PH',{maximumFractionDigits:1})}m` : n >= 1000 ? `₱${(n/1000).toLocaleString('en-PH',{maximumFractionDigits:1})}k` : `₱${n}`;
  let chartRange = 'week';
  const renderWeeklyChart = () => {
    const daily = chartSeries(chartRange);
    const max = Math.max(...daily.map(d=>d.value));
    const axisMax = max > 0 ? niceMax(max) : 0;
    const ticks = axisMax ? Array.from({length:5},(_,i)=>axisMax - (axisMax/4)*i) : [];
    const peak = daily.reduce((best,d)=>d.value>best.value?d:best,daily[0]);
    const dense = daily.length > 12;
    document.querySelector('#weeklyTitle').textContent = chartCopy[chartRange][0];
    document.querySelector('#weeklySubtitle').textContent = chartCopy[chartRange][1];
    const box = document.querySelector('#weeklySales');
    box.classList.toggle('is-dense', dense);
    box.innerHTML = `<div class="chart-axis" aria-hidden="true">${ticks.map(t=>`<span>${tickLabel(t)}</span>`).join('')}</div><div class="chart-plot">${ticks.length ? `<div class="chart-grid" aria-hidden="true">${ticks.map(()=>'<i></i>').join('')}</div>` : ''}<div class="chart-bars" style="grid-template-columns:repeat(${daily.length},minmax(0,1fr))">${daily.map((d,i)=>{const isPeak = d.value > 0 && d.key === peak.key;const label = d.value ? money(d.value) : 'No bookings created';const aria = `${d.full || d.label}: ${d.value ? money(d.value) : 'no bookings created'}`;return `<div class="chart-column${isPeak ? ' is-peak' : ''}" tabindex="0" role="group" aria-label="${esc(aria)}"><div class="chart-track"><div class="chart-bar" style="height:${d.value && axisMax ? Math.max(4, d.value/axisMax*100) : 0}%;animation-delay:${Math.min(i*32, 320)}ms"><span class="chart-tip" aria-hidden="true">${esc(label)}</span></div></div><span class="chart-day${d.edge ? ' is-edge' : ''}${d.key===todayKey ? ' is-today' : ''}">${esc(d.label)}</span></div>`;}).join('')}</div></div>`;
  };
  document.querySelectorAll('.chart-range button').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.range === chartRange) return;
    chartRange = btn.dataset.range;
    document.querySelectorAll('.chart-range button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    renderWeeklyChart();
  }));
  renderWeeklyChart();

  const packageCounts = new Map();
  rows.forEach(b=>{const name=b.packages?.name || 'Unspecified package';packageCounts.set(name,(packageCounts.get(name)||0)+1);});
  const topPackages = [...packageCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);
  const packageMax = Math.max(1,...topPackages.map(x=>x[1]));
  document.querySelector('#packageBreakdown').innerHTML = topPackages.length ? topPackages.map(([name,count],i)=>`<div class="package-rank" style="animation-delay:${i*70}ms"><div class="package-rank-head"><span><b>${i+1}.</b> ${esc(name)}</span><strong>${count}</strong></div><div class="package-rank-track"><span style="width:${count/packageMax*100}%;animation-delay:${120+i*70}ms"></span></div></div>`).join('') : '<p class="muted">No package bookings yet.</p>';

  const PAGE_SIZE = 10;
  const pageSlice = (list, page) => {
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const current = Math.min(Math.max(1, page), pages);
    return { items: list.slice((current-1)*PAGE_SIZE, current*PAGE_SIZE), current, pages };
  };
  const pagerMarkup = (current, pages) => pages < 2 ? '' : `<nav class="pager" aria-label="Pagination"><button type="button" data-page="${current-1}"${current===1?' disabled':''} aria-label="Previous page">‹</button><span class="pager-current" aria-current="page" aria-label="Page ${current} of ${pages}">${current}</span><button type="button" data-page="${current+1}"${current===pages?' disabled':''} aria-label="Next page">›</button></nav>`;
  const bookingRow = (b, withAmount) => {
    const d = new Date(`${b.event_date || ''}T00:00:00`);
    const hasDate = !Number.isNaN(d.getTime());
    return `<li class="row-card">
      <div class="row-date"><span>${hasDate ? esc(d.toLocaleDateString('en-PH',{weekday:'short'})) : '—'}</span><b>${hasDate ? d.getDate() : ''}</b><span>${hasDate ? esc(d.toLocaleDateString('en-PH',{month:'short'})) : ''}</span></div>
      <div class="row-main"><b>${esc(b.event_name || 'Untitled event')}</b><span>${esc(b.booking_reference || '')}${withAmount ? '' : ` · ${esc(b.guest_count ?? 0)} guests`}</span></div>
      <span class="status">${esc(String(b.status || '').replaceAll('_',' '))}</span>
      ${withAmount ? `<div class="row-amount"><b>${esc(money(b.estimated_total))}</b><span>estimate</span></div>` : ''}
      <a class="row-go" href="/admin/bookings" aria-label="Manage booking ${esc(b.booking_reference || '')}">›</a>
    </li>`;
  };
  const mountRows = (selector, list, withAmount, emptyText) => {
    const box = document.querySelector(selector);
    let page = 1;
    const render = () => {
      const { items, current, pages } = pageSlice(list, page);
      page = current;
      box.innerHTML = items.length
        ? `<ul class="row-list${withAmount ? ' row-list--money' : ''}">${items.map(b => bookingRow(b, withAmount)).join('')}</ul>${pagerMarkup(current, pages)}`
        : `<p class="muted">${emptyText}</p>`;
      box.querySelectorAll('.pager button').forEach(btn => btn.addEventListener('click', () => { page = Number(btn.dataset.page); render(); }));
    };
    render();
  };
  mountRows('#upcomingEvents', upcoming, false, 'No upcoming events.');
  mountRows('#recentBookings', rows, true, 'No bookings recorded yet.');
}


async function adminCancellationRequests() {
  if (!await requireAdmin()) return;

  adminShell(`
    <h1>Cancellation Requests</h1>
    <p class="muted">
      Review and manage customer cancellation requests.
    </p>

    <div class="review-queue">
      <div class="rq-filters" id="rqFilters" role="group" aria-label="Filter requests by status">
        ${skeleton('stats')}
      </div>

      <div id="cancellationRequests">${skeleton('table')}</div>
      <p class="rq-sr" id="rqStatus" role="status" aria-live="polite" aria-atomic="true"></p>
    </div>
  `);

  const filtersEl = document.querySelector('#rqFilters');
  const listEl = document.querySelector('#cancellationRequests');
  const statusEl = document.querySelector('#rqStatus');

  const FILTERS = [
    ['all', 'All requests'],
    ['pending', 'Pending requests'],
    ['approved', 'Approved requests'],
    ['rejected', 'Rejected requests']
  ];

  // Normalises raw enum values: "under_review" -> "Under review".
  const label = value => {
    const text = String(value ?? '').replaceAll('_', ' ').trim();
    return text ? text[0].toUpperCase() + text.slice(1).toLowerCase() : 'Unknown';
  };

  const pillClass = value => ['pending', 'approved', 'rejected'].includes(value) ? value : 'neutral';
  const pill = (value, tone = pillClass(String(value ?? '').toLowerCase())) =>
    `<span class="rq-badge rq-badge--${tone}">${esc(label(value))}</span>`;

  let rows = [];
  let filter = 'all';

  const stamp = (value, options) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime())
      ? date.toLocaleString('en-PH', options)
      : '';
  };

  const detailBlock = (booking, request) => {
    const cells = [];
    const cell = (term, html, wide) =>
      cells.push(`<div${wide ? ' class="rq-grid-wide"' : ''}><dt>${term}</dt><dd>${html}</dd></div>`);

    if (booking) {
      cell('Email', esc(booking.email || '—'));
      cell('Event time', esc(formatEventTime(booking.event_time)));
      cell('Venue', esc(booking.venue || '—'));
      cell('Guests', esc(booking.guest_count ?? '—'));
      cell('Cancellation reason', esc(request.reason || '—'), true);
      cell('Booking status', pill(booking.status, 'neutral'));
      cell('Administrator note', esc(request.admin_note || '—'));
    } else {
      cell('Cancellation reason', esc(request.reason || '—'), true);
      cell('Administrator note', esc(request.admin_note || '—'), true);
    }

    const open = String(request.status).toLowerCase() === 'pending' ? ' open' : '';
    return `
      <details class="rq-details"${open}>
        <summary>${booking ? 'Booking details' : 'Request details'}</summary>
        <dl class="rq-grid">${cells.join('')}</dl>
      </details>`;
  };

  function item({ request, booking, customer }) {
    const status = String(request.status || '').toLowerCase();
    const submitted = stamp(request.created_at, { dateStyle: 'medium', timeStyle: 'short' });
    const reviewed = stamp(request.reviewed_at, { dateStyle: 'medium' });
    const customerName = customer?.full_name || booking?.full_name || 'Customer unavailable';

    return `
      <li class="rq-item">
        <div class="rq-head">
          <div class="rq-ident">
            ${pill(status)}
            <h3 class="rq-event">${esc(booking?.event_name || 'Booking details unavailable')}</h3>
          </div>
          ${booking ? `<span class="rq-total">${money(booking.estimated_total)}</span>` : ''}
        </div>

        <div class="rq-meta">
          ${booking ? `<span class="rq-ref">${esc(booking.booking_reference)}</span>` : ''}
          <span>${esc(customerName)}</span>
          ${booking?.event_date ? `<span>${esc(formatEventDate(booking.event_date))}</span>` : ''}
          ${submitted ? `<span>Submitted ${esc(submitted)}</span>` : ''}
          ${reviewed ? `<span>Reviewed ${esc(reviewed)}</span>` : ''}
        </div>

        ${detailBlock(booking, request)}

        ${status === 'pending' ? `
          <div class="rq-review">
            <label class="rq-note-field">
              <span>Administrator note <em>(optional)</em></span>
              <textarea
                id="note-${request.id}"
                rows="2"
                placeholder="Shared with the customer when the request is reviewed."
              ></textarea>
            </label>

            <div class="rq-actions">
              <button class="btn" type="button" data-review="approved" data-id="${request.id}">
                Approve cancellation
              </button>
              <button class="btn outline" type="button" data-review="rejected" data-id="${request.id}">
                Reject request
              </button>
            </div>
          </div>
        ` : ''}
      </li>`;
  }

  function renderFilters() {
    const count = status => rows.filter(r => String(r.request.status).toLowerCase() === status).length;
    filtersEl.innerHTML = FILTERS.map(([key, text]) => `
      <button type="button" class="rq-filter" data-filter="${key}" aria-pressed="${filter === key}">
        <span class="rq-filter-n">${key === 'all' ? rows.length : count(key)}</span>
        <span class="rq-filter-l">${text}</span>
      </button>
    `).join('');
  }

  function renderList() {
    const shown = filter === 'all'
      ? rows
      : rows.filter(r => String(r.request.status).toLowerCase() === filter);

    listEl.innerHTML = shown.length
      ? `<ul class="rq-list">${shown.map(item).join('')}</ul>`
      : `<p class="rq-empty">${filter === 'all'
          ? 'No cancellation requests yet.'
          : `No ${filter} requests.`}</p>`;

    statusEl.textContent = shown.length
      ? `Showing ${shown.length} ${filter === 'all' ? 'cancellation' : filter} ${shown.length === 1 ? 'request' : 'requests'}.`
      : '';
  }

  async function loadRequests() {
    listEl.innerHTML = skeleton('table');

    const { data: requests, error } = await supabase
      .from('booking_cancellation_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      listEl.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p>`;
      return;
    }

    const all = requests || [];
    const bookingIds = [...new Set(all.map(r => r.booking_id))];
    const customerIds = [...new Set(all.map(r => r.customer_id))];

    if (!all.length) {
      rows = [];
      renderFilters();
      renderList();
      return;
    }

    const [
      { data: bookings, error: bookingError },
      { data: customers, error: customerError }
    ] = await Promise.all([
      supabase
        .from('bookings')
        .select(`
          id,
          booking_reference,
          full_name,
          email,
          event_name,
          event_date,
          event_time,
          venue,
          guest_count,
          estimated_total,
          status
        `)
        .in('id', bookingIds),

      supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', customerIds)
    ]);

    if (bookingError || customerError) {
      listEl.innerHTML = `
        <p class="error" role="alert">
          Could not load booking/customer details:
          ${esc(bookingError?.message || customerError?.message)}
        </p>
      `;
      return;
    }

    const bookingMap = new Map((bookings || []).map(b => [b.id, b]));
    const customerMap = new Map((customers || []).map(c => [c.id, c]));

    rows = all.map(request => ({
      request,
      booking: bookingMap.get(request.booking_id) || null,
      customer: customerMap.get(request.customer_id) || null
    }));

    renderFilters();
    renderList();
  }

  filtersEl.addEventListener('click', event => {
    const button = event.target.closest('[data-filter]');
    if (!button || button.dataset.filter === filter) return;

    filter = button.dataset.filter;
    filtersEl.querySelectorAll('[data-filter]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.filter === filter));
    });
    renderList();
  });

  listEl.addEventListener('click', async event => {
    const button = event.target.closest('[data-review]');
    if (!button) return;

    const requestId = button.dataset.id;
    const decision = button.dataset.review;

    const note = document
      .querySelector(`#note-${requestId}`)
      ?.value.trim() || null;

    const action = decision === 'approved' ? 'approve' : 'reject';

    if (!confirm(`Are you sure you want to ${action} this cancellation request?`)) {
      return;
    }

    button.disabled = true;
    button.textContent = 'Processing...';

    const { error } = await supabase.rpc(
      'review_booking_cancellation_request',
      {
        p_request_id: requestId,
        p_decision: decision,
        p_admin_note: note
      }
    );

    if (error) {
      notify(error.message, true);
      button.disabled = false;
      button.textContent = decision === 'approved'
        ? 'Approve cancellation'
        : 'Reject request';
      return;
    }

    notify(`Cancellation request ${decision}.`);

    await loadRequests();
  });

  await loadRequests();
}


function table(rows,cols){return `<div class="tablewrap"><table><thead><tr>${cols.map(c=>`<th>${c.replaceAll('_',' ')}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
async function adminBookings(){
  if(!await requireAdmin())return;

  const PAGE_SIZE=10;
  const STATUSES=['pending','under_review','approved','confirmed','completed','cancelled','rejected'];
  const NEXT={
    pending:['under_review','approved','confirmed','rejected','cancelled'],
    under_review:['approved','confirmed','rejected','cancelled'],
    approved:['confirmed','rejected','cancelled'],
    confirmed:['completed','cancelled'],
    completed:[],cancelled:[],rejected:[]
  };
  const state={page:1,from:'',to:'',status:'',q:'',sort:'newest',count:0};
  // Terminal rows still need to say why and when they closed, not just that they are locked.
  const closedLabel=b=>{
    const d=b.updated_at?new Date(b.updated_at):null;
    const when=d&&!Number.isNaN(d.getTime())?d.toLocaleDateString('en-PH',{day:'numeric',month:'short'}):'';
    return [when,String(b.admin_notes||'').trim()].filter(Boolean).join(' · ')||'—';
  };

  adminShell(`
    <div class="booking-console">
      <h1>Booking management</h1>

      <div class="statline" aria-label="Booking counts">
        <div class="stat accent"><div class="n" data-count="pending">–</div><div class="l">Pending</div></div>
        <div class="stat blue"><div class="n" data-count="under_review">–</div><div class="l">Under review</div></div>
        <div class="stat"><div class="n" data-count="approved">–</div><div class="l">Approved</div></div>
        <div class="stat"><div class="n" data-count="confirmed">–</div><div class="l">Confirmed</div></div>
        <div class="stat"><div class="n" data-count="closed">–</div><div class="l">Completed / closed</div></div>
      </div>

      <form class="filterpanel" role="search" onsubmit="return false">
        <div class="filterrow">
          <div class="field">
            <label for="search">Search</label>
            <input id="search" type="search" placeholder="Reference, customer, or event" autocomplete="off">
          </div>
          <div class="field">
            <label id="from-label">Event date from</label>
            <button class="uc-dp-trigger" id="fromTrigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="from-label">
              <span class="uc-dp-value is-empty">Any date</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>
            </button>
          </div>
          <div class="field">
            <label id="to-label">Event date to</label>
            <button class="uc-dp-trigger" id="toTrigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="to-label">
              <span class="uc-dp-value is-empty">Any date</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>
            </button>
          </div>
          <div class="field">
            <label for="filter">Status</label>
            <select id="filter">
              <option value="">All statuses</option>
              ${STATUSES.map(s=>`<option value="${s}">${s.replaceAll('_',' ')}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="sort">Sort</label>
            <select id="sort">
              <option value="newest">Newest first</option>
              <option value="date">Event date</option>
              <option value="total">Estimated total</option>
            </select>
          </div>
          <button class="btn outline" type="button" id="clearFilters">Clear</button>
        </div>
        <div class="presets">
          <span class="plabel">Quick range</span>
          <button class="seg" type="button" data-range="today" aria-pressed="false">Today</button>
          <button class="seg" type="button" data-range="week" aria-pressed="false">This week</button>
          <button class="seg" type="button" data-range="month" aria-pressed="false">This month</button>
          <button class="seg" type="button" data-range="next30" aria-pressed="false">Next 30 days</button>
        </div>
      </form>

      <div class="results-head">
        <h2>Bookings</h2>
        <span class="visuallyhidden" id="resultCount" role="status">Loading…</span>
      </div>

      <div id="rows">${skeleton('table')}</div>

      <div class="pagination" id="pager" hidden>
        <p class="small" id="pageSummary"></p>
        <nav class="pager" id="pagerNav" aria-label="Booking pages"></nav>
      </div>

      <dialog class="booking-drawer" id="bookingDrawer" aria-labelledby="drawerTitle"></dialog>
    </div>
  `);

  const rowsEl=document.querySelector('#rows');
  const pager=document.querySelector('#pager');
  const resultCount=document.querySelector('#resultCount');
  const drawer=document.querySelector('#bookingDrawer');
  const fromTrigger=document.querySelector('#fromTrigger');
  const toTrigger=document.querySelector('#toTrigger');

  function paint(trigger,iso){
    const el=trigger.querySelector('.uc-dp-value');
    el.textContent=iso?formatHuman(iso):'Any date';
    el.classList.toggle('is-empty',!iso);
  }

  let loadTimer=null;
  const schedule=()=>{clearTimeout(loadTimer);loadTimer=setTimeout(load,120);};

  const fromPicker=mountDatePicker(fromTrigger,{min:'2000-01-01',onChange:iso=>{state.from=iso;state.page=1;paint(fromTrigger,iso);schedule();}});
  const toPicker=mountDatePicker(toTrigger,{min:'2000-01-01',onChange:iso=>{state.to=iso;state.page=1;paint(toTrigger,iso);schedule();}});

  const isoDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const today=new Date();
  const ranges={
    today:[isoDate(today),isoDate(today)],
    week:[isoDate(new Date(today.getFullYear(),today.getMonth(),today.getDate()-((today.getDay()+6)%7))),isoDate(today)],
    month:[isoDate(new Date(today.getFullYear(),today.getMonth(),1)),isoDate(new Date(today.getFullYear(),today.getMonth()+1,0))],
    next30:[isoDate(today),isoDate(new Date(today.getFullYear(),today.getMonth(),today.getDate()+30))]
  };

  document.querySelectorAll('[data-range]').forEach(button=>{
    button.addEventListener('click',()=>{
      const [start,end]=ranges[button.dataset.range];
      fromPicker.setValue(start);
      toPicker.setValue(end);
      document.querySelectorAll('[data-range]').forEach(x=>x.setAttribute('aria-pressed','false'));
      button.setAttribute('aria-pressed','true');
    });
  });

  async function loadCounts(){
    const results=await Promise.all(STATUSES.map(s=>
      supabase.from('bookings').select('*',{count:'exact',head:true}).eq('status',s)
    ));
    const counts={};
    STATUSES.forEach((s,i)=>{counts[s]=results[i].count||0;});
    ['pending','under_review','approved','confirmed'].forEach(s=>{
      const el=document.querySelector(`[data-count="${s}"]`);
      if(el)el.textContent=counts[s];
    });
    const closedEl=document.querySelector('[data-count="closed"]');
    if(closedEl)closedEl.textContent=(counts.completed||0)+(counts.cancelled||0)+(counts.rejected||0);
  }

  // One drawer per booking instead of a select + disabled button on every row.
  const byId=new Map();
  const statusLabel=s=>String(s).replaceAll('_',' ');

  function drawerMarkup(b){
    const allowed=NEXT[b.status]||[];

    return `
      <div class="drawer-head">
        <div class="drawer-ident">
          <p class="drawer-ref">${esc(b.booking_reference)}</p>
          <h2 id="drawerTitle">${esc(b.event_name)}</h2>
          <p class="drawer-sub">${esc(b.full_name)}</p>
        </div>
        <button class="drawer-close" type="button" data-close aria-label="Close booking details">${icon('close')}</button>
      </div>

      <div class="drawer-body">
        <div class="drawer-statusline">
          <span class="status status-${esc(b.status)}">${esc(statusLabel(b.status))}</span>
          ${b.event_date?`<span class="drawer-when">${esc(formatHuman(b.event_date))} · ${esc(formatEventTime(b.event_time))}</span>`:''}
        </div>

        <dl class="drawer-grid">
          <div><dt>Guests</dt><dd>${esc(b.guest_count)}</dd></div>
          <div><dt>Estimated total</dt><dd>${money(b.estimated_total)}</dd></div>
        </dl>

        ${allowed.length?`
          <div class="drawer-form">
            <label class="drawer-field">Move to
              <select id="drawerStatus">
                <option value="">Choose a new status…</option>
                ${allowed.map(s=>`<option value="${s}">${esc(statusLabel(s))}</option>`).join('')}
              </select>
            </label>

            <label class="drawer-field" id="drawerReasonField" hidden>Reason
              <em>Required when a booking is cancelled or rejected.</em>
              <textarea id="drawerReason" rows="3" placeholder="Shared with the customer."></textarea>
            </label>

            <p class="drawer-error" id="drawerError" role="alert" hidden></p>

            <div class="drawer-actions">
              <button class="btn" type="button" data-save>Save status</button>
              <button class="btn outline" type="button" data-close>Cancel</button>
            </div>
          </div>`:`
          <div class="drawer-form">
            <p class="drawer-note">Closed ${esc(closedLabel(b))}</p>
          </div>`}
      </div>`;
  }

  function openDrawer(id){
    const booking=byId.get(id);
    if(!booking)return;
    drawer.dataset.id=id;
    drawer.innerHTML=drawerMarkup(booking);
    drawer.showModal();
    drawer.querySelector('#drawerStatus')?.focus();
  }

  async function saveStatus(){
    const booking=byId.get(drawer.dataset.id);
    const select=drawer.querySelector('#drawerStatus');
    if(!booking||!select)return;

    const errorEl=drawer.querySelector('#drawerError');
    const reasonField=drawer.querySelector('#drawerReasonField');
    const reason=drawer.querySelector('#drawerReason');
    const value=select.value;
    errorEl.hidden=true;

    if(!value){
      errorEl.textContent='Choose the status this booking moves to.';
      errorEl.hidden=false;select.focus();return;
    }

    const needsReason=value==='cancelled'||value==='rejected';
    const text=reason.value.trim();
    if(needsReason&&!text){
      errorEl.textContent='A reason is required for cancelled or rejected bookings.';
      errorEl.hidden=false;reasonField.hidden=false;reason.focus();return;
    }

    const save=drawer.querySelector('[data-save]');
    save.disabled=true;save.textContent='Saving…';

    const patch={status:value};
    if(needsReason)patch.admin_notes=text;

    const {error}=await supabase.from('bookings').update(patch).eq('id',booking.id);
    if(error){notify(error.message,true);save.disabled=false;save.textContent='Save status';return;}

    drawer.close();
    notify('Booking status updated.');
    await Promise.all([load(),loadCounts()]);
  }

  drawer.addEventListener('click',event=>{
    if(event.target.closest('[data-close]')){drawer.close();return;}
    if(event.target.closest('[data-save]'))saveStatus();
  });

  drawer.addEventListener('change',event=>{
    if(event.target.id!=='drawerStatus')return;
    const needs=['cancelled','rejected'].includes(event.target.value);
    const field=drawer.querySelector('#drawerReasonField');
    field.hidden=!needs;
    if(needs)drawer.querySelector('#drawerReason').focus();
  });

  rowsEl.addEventListener('click',event=>{
    const button=event.target.closest('[data-open]');
    if(button)openDrawer(button.dataset.open);
  });

  function renderPager(){
    const totalPages=Math.max(1,Math.ceil(state.count/PAGE_SIZE));
    pager.hidden=state.count===0;
    const nav=document.querySelector('#pagerNav');
    if(state.count===0){document.querySelector('#pageSummary').textContent='';nav.innerHTML='';return;}
    const offset=(state.page-1)*PAGE_SIZE;
    document.querySelector('#pageSummary').textContent=
      `${offset+1}–${Math.min(offset+PAGE_SIZE,state.count)} of ${state.count}`;
    nav.hidden=totalPages<=1;
    if(totalPages<=1){nav.innerHTML='';return;}

    const pages=[];
    for(let p=1;p<=totalPages;p++){
      if(p===1||p===totalPages||Math.abs(p-state.page)<=1)pages.push(p);
      else if(pages[pages.length-1]!=='gap')pages.push('gap');
    }
    const chevron=dir=>`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M${dir==='prev'?15:9} 6l${dir==='prev'?'-6 6 6':'6 6-6'} 6"/></svg>`;
    nav.innerHTML=
      `<button type="button" data-page="${state.page-1}" aria-label="Previous page" ${state.page<=1?'disabled':''}>${chevron('prev')}</button>`+
      pages.map(p=>p==='gap'
        ?`<span class="pager-gap" aria-hidden="true">…</span>`
        :`<button type="button" data-page="${p}" ${p===state.page?'class="is-current" aria-current="page"':''}>${p}</button>`
      ).join('')+
      `<button type="button" data-page="${state.page+1}" aria-label="Next page" ${state.page>=totalPages?'disabled':''}>${chevron('next')}</button>`;
  }

  async function load(){
    const offset=(state.page-1)*PAGE_SIZE;
    let q=supabase.from('bookings')
      .select('id,booking_reference,full_name,event_name,event_date,event_time,guest_count,estimated_total,status,admin_notes,updated_at',{count:'exact'});

    if(state.status)q=q.eq('status',state.status);
    if(state.from)q=q.gte('event_date',state.from);
    if(state.to)q=q.lte('event_date',state.to);

    const quotedTerm=state.q.replace(/\\/g,'\\\\\\\\').replace(/"/g,'\\"').replace(/[%_]/g,'\\\\$&');
    /*PostgREST unescapes one level: LIKE literals need \\% and \\_, a literal backslash needs \\\\*/
    if(quotedTerm)q=q.or(`booking_reference.ilike."%${quotedTerm}%",full_name.ilike."%${quotedTerm}%",event_name.ilike."%${quotedTerm}%"`);

    if(state.sort==='date')q=q.order('event_date',{ascending:true});
    else if(state.sort==='total')q=q.order('estimated_total',{ascending:false});
    else q=q.order('created_at',{ascending:false});

    q=q.range(offset,offset+PAGE_SIZE-1);

    const {data,error,count}=await q;
    if(error){rowsEl.innerHTML=`<div class="empty-state">Could not load bookings: ${esc(error.message)}</div>`;return;}

    state.count=count||0;

    if(state.page>1&&offset>=state.count){
      state.page=Math.max(1,Math.ceil(state.count/PAGE_SIZE));
      return load();
    }

    const list=data||[];
    byId.clear();
    list.forEach(b=>byId.set(b.id,b));
    resultCount.textContent=state.count===1?'1 booking':`${state.count} bookings`;

    rowsEl.innerHTML=list.length?`
      <div class="tablewrap">
        <table>
          <caption class="visuallyhidden">Bookings</caption>
          <thead>
            <tr>
              <th scope="col">Reference</th>
              <th scope="col">Customer</th>
              <th scope="col">Event</th>
              <th scope="col">Event date</th>
              <th scope="col">Start</th>
              <th scope="col" class="num">Guests</th>
              <th scope="col" class="num">Est. total</th>
              <th scope="col">Status</th>
              <th scope="col" class="cell-action">Action</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(b=>{
              const allowed=NEXT[b.status]||[];
              return `<tr>
                <td><span class="ref">${esc(b.booking_reference)}</span></td>
                <td>${esc(b.full_name)}</td>
                <td>${esc(b.event_name)}</td>
                <td>${b.event_date?esc(formatHuman(b.event_date)):'—'}</td>
                <td>${esc(formatEventTime(b.event_time))}</td>
                <td class="num">${b.guest_count}</td>
                <td class="num">${money(b.estimated_total)}</td>
                <td><span class="status status-${esc(b.status)}">${esc(String(b.status).replaceAll('_',' '))}</span></td>
                <td class="cell-action">
                  <button class="btn btn-sm" type="button" data-open="${esc(b.id)}" aria-haspopup="dialog">
                    ${allowed.length?'Manage':'View'}
                  </button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`:`<div class="empty-state">No bookings match these filters.</div>`;

    renderPager();
  }

  document.querySelector('#search').addEventListener('input',e=>{
    clearTimeout(window._bookingSearchTimer);
    window._bookingSearchTimer=setTimeout(()=>{
      state.q=e.target.value.trim();
      state.page=1;
      load();
    },300);
  });

  document.querySelector('#filter').addEventListener('change',e=>{
    state.status=e.target.value;
    state.page=1;
    load();
  });

  document.querySelector('#sort').addEventListener('change',e=>{
    state.sort=e.target.value;
    state.page=1;
    load();
  });

  document.querySelector('#pagerNav').addEventListener('click',e=>{
    const button=e.target.closest('button[data-page]');
    if(!button||button.disabled)return;
    const next=Number(button.dataset.page);
    if(next>=1&&next<=Math.ceil(state.count/PAGE_SIZE)&&next!==state.page){
      state.page=next;
      load();
    }
  });

  document.querySelector('#clearFilters').addEventListener('click',()=>{
    state.page=1;state.from='';state.to='';state.status='';state.q='';state.sort='newest';
    fromPicker.setValue('');
    toPicker.setValue('');
    document.querySelector('#search').value='';
    document.querySelector('#filter').value='';
    document.querySelector('#sort').value='newest';
    document.querySelectorAll('[data-range]').forEach(x=>x.setAttribute('aria-pressed','false'));
    load();
  });

  enhanceSelects(document);
  fixSelectA11y(document);
  load();
  loadCounts();
}

async function adminPackages() {
  if (!await requireAdmin()) return;

  adminShell(`
    <h1>Package management</h1>

    <section class="panel">
      <h2>Add a package</h2>
      <form id="newpkg" class="formgrid">
        <label>Package name
          <input name="name" required>
        </label>

        <label>Price per person (₱)
          <input name="price_per_person" type="number" min="0" step=".01" required>
        </label>

        <label>Minimum guests
          <input name="minimum_guests" type="number" min="1" value="1" required>
        </label>

        <label>Image URL
          <input name="image_url" type="url">
        </label>

        <label class="wide">Description
          <textarea name="description"></textarea>
        </label>

        <button class="btn">Add package</button>
      </form>
    </section>

    <h2>Existing packages</h2>
    <p class="muted">Edit package details, prices, and dish selection limits.</p>
    <div class="toolbar" style="margin-bottom:12px">
      <input id="pkgSearch" type="search" placeholder="Search packages by name" aria-label="Search packages">
    </div>
    <div id="pkgBoard">
      <div id="pkglist" class="pkg-list">${skeleton('cards')}</div>
      <dialog class="booking-drawer pkg-drawer" id="pkgDrawer" aria-labelledby="pkgDrawerTitle"></dialog>
    </div>
  `);

  const { data: categories, error: categoryError } =
    await supabase
      .from('food_categories')
      .select('id, name')
      .in('name', ['Main Dish', 'Side Dish', 'Desserts']);

  if (categoryError) {
    notify(categoryError.message, true);
    return;
  }

  const categoryMap = Object.fromEntries(
    (categories || []).map(c => [c.name, c.id])
  );

  const requiredCategories = ['Main Dish', 'Side Dish', 'Desserts'];

  if (requiredCategories.some(name => !categoryMap[name])) {
    notify('A required food category is missing.', true);
    return;
  }

  let pkgImages = {};
  const pkgById = new Map();
  const pkgDrawer = document.querySelector('#pkgDrawer');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const limitText = l => {
    const parts = [];
    if (l.main) parts.push(plural(l.main, 'main dish', 'main dishes'));
    if (l.side) parts.push(plural(l.side, 'side dish', 'side dishes'));
    if (l.dessert) parts.push(plural(l.dessert, 'dessert', 'desserts'));
    return parts.join(' · ') || 'No dish limits set';
  };

  function cardMarkup({ pkg, limits }) {
    const gallery = pkgImages[pkg.id] || [];
    const thumb = pkg.image_url || gallery[0]?.url || '';

    return `
      <article class="pkg-card">
        ${thumb
          ? `<span class="pkg-thumb-wrap">
               <span class="pkg-thumb is-empty" aria-hidden="true">${icon('fork')}</span>
               <img class="pkg-thumb" src="${esc(thumb)}" alt="" loading="lazy" onerror="this.remove()">
             </span>`
          : `<span class="pkg-thumb-wrap"><span class="pkg-thumb is-empty" aria-hidden="true">${icon('fork')}</span></span>`}
        <div class="pkg-info">
          <div class="pkg-titleline">
            <h3>${esc(pkg.name)}</h3>
            <span class="pkg-state${pkg.is_active ? '' : ' is-off'}">${pkg.is_active ? 'Active' : 'Inactive'}</span>
          </div>
          <p class="pkg-price">${money(pkg.price_per_person)} <span>/ person</span></p>
          <p class="pkg-meta">
            ${pkg.minimum_guests ? `${esc(pkg.minimum_guests)} guest minimum` : 'No guest minimum'}
            <span aria-hidden="true">·</span> ${limitText(limits)}
          </p>
        </div>
        <div class="pkg-actions">
          <button class="btn outline btn-sm" type="button" data-edit-pkg="${esc(pkg.id)}" aria-haspopup="dialog">Edit</button>
          <button class="btn outline btn-sm" type="button" data-delete-pkg="${esc(pkg.id)}" aria-label="Delete ${esc(pkg.name)}">Delete</button>
        </div>
      </article>`;
  }

  function galleryMarkup(id) {
    const gallery = pkgImages[id] || [];
    const name = pkgById.get(id)?.pkg.name || '';
    return gallery.map(img => `
      <div class="pkg-gallery-item">
        <img src="${esc(img.url)}" alt="${esc(img.alt || name)}" loading="lazy">
        <button type="button" class="btn btn-sm" data-remove-img="${esc(img.id)}" aria-label="Remove image">${icon('close')}</button>
      </div>
    `).join('') || '<p class="muted tiny">No gallery images yet.</p>';
  }

  function drawerMarkup({ pkg, limits }) {
    return `
      <div class="drawer-head">
        <div class="drawer-ident">
          <p class="drawer-ref">${pkg.is_active ? 'Active' : 'Inactive'} package</p>
          <h2 id="pkgDrawerTitle">${esc(pkg.name)}</h2>
        </div>
        <button class="drawer-close" type="button" data-close aria-label="Close package editor">${icon('close')}</button>
      </div>

      <div class="drawer-body">
        <form class="package-edit-form" data-id="${esc(pkg.id)}">
          <div class="formgrid">
            <label class="wide">Package name
              <input name="name" value="${esc(pkg.name)}" required>
            </label>

            <label>Price per person (₱)
              <input name="price_per_person" type="number" min="0" step=".01" value="${pkg.price_per_person}" required>
            </label>

            <label>Minimum guests
              <input name="minimum_guests" type="number" min="1" value="${pkg.minimum_guests}" required>
            </label>

            <label>Main dishes to select
              <input name="main_limit" type="number" min="0" value="${limits.main}" required>
            </label>

            <label>Side dishes to select
              <input name="side_limit" type="number" min="0" value="${limits.side}" required>
            </label>

            <label>Desserts to select
              <input name="dessert_limit" type="number" min="0" value="${limits.dessert}" required>
            </label>

            <label class="wide">Image URL
              <input name="image_url" type="url" value="${esc(pkg.image_url || '')}">
            </label>

            <div class="wide">
              <label>Gallery images</label>
              <div class="pkg-gallery" data-pkg-gallery="${esc(pkg.id)}">
                ${galleryMarkup(pkg.id)}
              </div>
              <div class="gallery-add" style="display:flex;gap:8px;margin-top:8px">
                <input type="url" data-gallery-input="${esc(pkg.id)}" placeholder="https://... image URL" aria-label="Add gallery image URL">
                <button type="button" class="btn outline" data-add-img="${esc(pkg.id)}">Add image</button>
              </div>
            </div>

            <label class="wide">Description / Inclusions
              <textarea name="description">${esc(pkg.description || '')}</textarea>
            </label>

            <label class="wide pkg-check">
              <input name="is_active" type="checkbox" ${pkg.is_active ? 'checked' : ''}>
              Available to customers
            </label>
          </div>

          <div class="drawer-actions">
            <button class="btn" type="submit">Save changes</button>
            <button class="btn outline" type="button" data-close>Cancel</button>
          </div>
        </form>
      </div>`;
  }

  function openPkg(id) {
    const entry = pkgById.get(id);
    if (!entry) return;
    pkgDrawer.dataset.id = id;
    pkgDrawer.innerHTML = drawerMarkup(entry);
    pkgDrawer.showModal();
    pkgDrawer.querySelector('input')?.focus();
  }

  // Gallery edits refresh only the gallery so unsaved form fields stay put.
  function refreshGallery(id) {
    const box = pkgDrawer.querySelector('[data-pkg-gallery="' + id + '"]');
    if (box) box.innerHTML = galleryMarkup(id);
  }

  async function loadPackages() {
    const [{ data: packages, error }, { data: rules }, { data: images }] =
      await Promise.all([
        supabase.from('packages').select('*').order('sort_order'),
        supabase.from('package_categories').select('*'),
        supabase.from('package_images').select('*').order('sort_order')
      ]);
    pkgImages = {};
    (images || []).forEach(img => { (pkgImages[img.package_id] = pkgImages[img.package_id] || []).push(img); });

    const list = document.querySelector('#pkglist');
    const term = (document.querySelector('#pkgSearch')?.value || '').trim().toLowerCase();
    const filtered = (packages || []).filter(p => !term || (p.name || '').toLowerCase().includes(term));

    if (error) { list.innerHTML = esc(error.message); return; }
    if (!filtered?.length) { list.innerHTML = '<p class="muted">No packages found.</p>'; return; }

    pkgById.clear();
    list.innerHTML = filtered.map(pkg => {
      const packageRules = (rules || []).filter(r => r.package_id === pkg.id);
      const limit = name =>
        packageRules.find(r => r.category_id === categoryMap[name])?.selection_limit ?? 0;
      const limits = { main: limit('Main Dish'), side: limit('Side Dish'), dessert: limit('Desserts') };
      pkgById.set(pkg.id, { pkg, limits });
      return cardMarkup({ pkg, limits });
    }).join('');
    enhanceSelects(document); fixSelectA11y(document);
  }

  // Add a new package
  document.querySelector('#newpkg').addEventListener('submit', async e => {
    e.preventDefault();

    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));

    values.price_per_person = Number(values.price_per_person);
    values.minimum_guests = Number(values.minimum_guests);
    values.is_active = false;
    if (!values.image_url) delete values.image_url;

    const defaultRules = [
      { category_id: categoryMap['Main Dish'], selection_limit: 1 },
      { category_id: categoryMap['Side Dish'], selection_limit: 2 },
      { category_id: categoryMap['Desserts'], selection_limit: 1 }
    ].map(rule => ({ ...rule, is_required: true }));

    // One atomic write: package + selection rules land together or not at all.
    const params = {
      p_name: values.name,
      p_price_per_person: values.price_per_person,
      p_minimum_guests: values.minimum_guests,
      p_description: values.description || null,
      p_image_url: values.image_url || null,
      p_is_active: values.is_active,
      p_categories: defaultRules
    };
    if (!params.p_image_url) delete params.p_image_url; // omit empty image_url

    const { error } = await supabase.rpc('add_package', params);

    if (error) {
      notify(error.message, true);
      return;
    }

    form.reset();
    await loadPackages(); // re-render first, then notify (CLICK-PATH-002/003)
    notify('Package added successfully.');
  });

  // Save edits to existing packages
  document.querySelector('#pkgBoard').addEventListener('submit', async e => {
    if (!e.target.matches('.package-edit-form')) return;

    e.preventDefault();

    const form = e.target;
    const id = form.dataset.id;
    const values = Object.fromEntries(new FormData(form));

    const packageUpdate = {
      name: values.name.trim(),
      description: values.description,
      price_per_person: Number(values.price_per_person),
      minimum_guests: Number(values.minimum_guests),
      image_url: values.image_url || null,
      is_active: form.elements.is_active.checked,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('packages')
      .update(packageUpdate)
      .eq('id', id);

    if (error) {
      notify(error.message, true);
      return;
    }

    const limits = [
      { name: 'Main Dish', value: Number(values.main_limit) },
      { name: 'Side Dish', value: Number(values.side_limit) },
      { name: 'Desserts', value: Number(values.dessert_limit) }
    ];

    const { data: existingRules, error: fetchError } = await supabase
      .from('package_categories')
      .select('*')
      .eq('package_id', id);

    if (fetchError) {
      notify(fetchError.message, true);
      return;
    }

    for (const item of limits) {
      const categoryId = categoryMap[item.name];

      const existing = (existingRules || []).find(
        r => r.category_id === categoryId
      );

      const ruleData = {
        selection_limit: item.value,
        is_required: item.value > 0
      };

      const result = existing
        ? await supabase
            .from('package_categories')
            .update(ruleData)
            .eq('id', existing.id)
        : await supabase
            .from('package_categories')
            .insert({
              package_id: id,
              category_id: categoryId,
              ...ruleData
            });

      if (result.error) {
        notify('Package saved, but a selection rule failed: ' + result.error.message, true);
        await loadPackages();
        return;
      }
    }

    notify('Package and selection rules updated successfully.');
    pkgDrawer.close();
    await loadPackages();
  });

  // Open the editor drawer
  document.querySelector('#pkgBoard').addEventListener('click', e => {
    if (e.target.closest('[data-close]')) { pkgDrawer.close(); return; }
    const edit = e.target.closest('[data-edit-pkg]');
    if (edit) openPkg(edit.dataset.editPkg);
  });

  // Search filter
  document.querySelector('#pkgSearch')?.addEventListener('input', () => loadPackages());

  // Delete (soft if dependents, hard otherwise)
  document.querySelector('#pkgBoard')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-pkg]');
    if (!btn) return;
    const id = btn.dataset.deletePkg;
    if (!confirm('Delete this package? If it has bookings it will be deactivated instead.')) return;
    const { count: bookingCount } = await supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('package_id', id);
    if ((bookingCount || 0) > 0) {
      const { error } = await supabase.from('packages').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id);
      notify(error ? error.message : 'Package deactivated (has bookings).', !!error);
    } else {
      const { error } = await supabase.from('packages').delete().eq('id', id);
      if (error) {
        const { error: e2 } = await supabase.from('packages').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id);
        notify(e2 ? e2.message : 'Package deactivated (could not hard-delete).', !!e2);
      } else {
        notify('Package deleted.');
      }
    }
    await loadPackages();
  });

  // Gallery: add image
  document.querySelector('#pkgBoard')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-add-img]');
    if (!btn) return;
    const id = btn.dataset.addImg;
    const input = document.querySelector('[data-gallery-input="' + id + '"]');
    const url = (input?.value || '').trim();
    if (!url) { notify('Enter an image URL first.', true); return; }
    const { error } = await supabase.from('package_images').insert({ package_id: id, url, sort_order: (pkgImages[id] || []).length });
    if (error) notify(error.message, true); else { if (input) input.value = ''; await loadPackages(); refreshGallery(id); notify('Image added.'); }
  });

  // Gallery: remove image
  document.querySelector('#pkgBoard')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-remove-img]');
    if (!btn) return;
    const imgId = btn.dataset.removeImg;
    const id = pkgDrawer.dataset.id;
    if (!confirm('Remove this image?')) return;
    const { error } = await supabase.from('package_images').delete().eq('id', imgId);
    if (error) notify(error.message, true); else { await loadPackages(); refreshGallery(id); notify('Image removed.'); }
  });

    await loadPackages();
}

async function adminFood() {
  if (!await requireAdmin()) return;

  adminShell(`
    <h1>Food menu management</h1>

    <h2>Existing menu items</h2>
    <p class="muted">Edit dishes, categories, additional charges, and availability.</p>
    <div class="toolbar food-toolbar">
      <input id="foodSearch" type="search" placeholder="Search food items" aria-label="Search food items">
      <button class="btn" type="button" id="foodAdd">+ Add dish</button>
    </div>
    <div class="food-cats" id="foodCats" role="group" aria-label="Filter dishes by category"></div>
    <div id="foodlist">${skeleton('rows')}</div>
    <dialog class="booking-drawer pkg-drawer food-drawer" id="foodDrawer" aria-labelledby="foodDrawerTitle"></dialog>
  `);

  let cats = [];
  async function loadCategories() {
    const { data, error } = await supabase
      .from('food_categories')
      .select('*')
      .order('name');

    if (error) {
      notify(error.message, true);
      return false;
    }

    cats = data || [];
    return true;
  }

  if (!await loadCategories()) return;

  // Show the familiar menu order first, then anything else alphabetically.
  const categoryNames = ['Appetizers', 'Main Dish', 'Side Dish', 'Desserts'];
  const orderedCats = () => [...(cats || [])].sort((a, b) => {
    const ia = categoryNames.indexOf(a.name);
    const ib = categoryNames.indexOf(b.name);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.name.localeCompare(b.name);
  });
  const categoryName = id => (cats || []).find(c => c.id === id)?.name || 'Category';

  const foodDrawer = document.querySelector('#foodDrawer');
  const foodThumb = url => `
    <span class="pkg-thumb-wrap food-preview">
      <span class="pkg-thumb is-empty" aria-hidden="true">${icon('fork')}</span>
      ${url ? `<img class="pkg-thumb" src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
    </span>`;

  function foodDrawerMarkup({ item = null, categoryId = '' } = {}) {
    const selected = item?.category_id || categoryId || orderedCats()[0]?.id || '';
    const editing = Boolean(item);

    return `
      <div class="drawer-head">
        <div class="drawer-ident">
          <p class="drawer-ref">${editing ? 'Editing dish' : 'New dish'} · ${esc(categoryName(selected))}</p>
          <h2 id="foodDrawerTitle">${esc(editing ? item.name : 'Add dish')}</h2>
        </div>
        <button class="drawer-close" type="button" data-close aria-label="Close dish editor">${icon('close')}</button>
      </div>

      <div class="drawer-body">
        <form class="food-edit-form" id="foodEditForm" data-id="${editing ? esc(item.id) : ''}">
          <div class="formgrid">
            <label class="wide">Dish name
              <input name="name" value="${editing ? esc(item.name) : ''}" required>
            </label>

            <label>Category
              <select name="category_id" required>
                ${orderedCats().map(c => `
                  <option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>
                `).join('')}
              </select>
            </label>

            <label>Extra / person (₱)
              <input name="extra_price" type="number" min="0" step=".01" value="${editing ? (item.extra_price ?? 0) : 0}" required>
            </label>

            <label class="wide">Image URL
              <input name="image_url" type="url" value="${editing ? esc(item.image_url || '') : ''}" placeholder="https://...">
            </label>

            <div class="wide food-preview-field">
              ${foodThumb(editing ? item.image_url : '')}
              <span class="muted tiny">Preview follows the image URL. The fork icon shows when there is no image.</span>
            </div>

            <label class="wide">Description
              <textarea name="description" rows="3">${editing ? esc(item.description || '') : ''}</textarea>
            </label>

            <label class="wide pkg-check">
              <input name="is_available" type="checkbox" ${!editing || item.is_available ? 'checked' : ''}>
              Available
            </label>
          </div>

          <div class="drawer-actions">
            <button class="btn" type="submit">${editing ? 'Save changes' : 'Add dish'}</button>
            <button class="btn outline" type="button" data-close>Cancel</button>
          </div>
        </form>
      </div>`;
  }

  function openFood(item, categoryId) {
    foodDrawer.innerHTML = foodDrawerMarkup({ item, categoryId });
    foodDrawer.showModal();
    enhanceSelects(foodDrawer); fixSelectA11y(foodDrawer);
    foodDrawer.querySelector('input[name="name"]')?.focus();
  }

  // Keep the drawer preview in step with the image URL field.
  foodDrawer.addEventListener('input', e => {
    if (e.target.name !== 'image_url') return;
    const wrap = foodDrawer.querySelector('.food-preview');
    if (!wrap) return;
    wrap.querySelector('img')?.remove();
    const url = e.target.value.trim();
    if (!url) return;
    const img = document.createElement('img');
    img.className = 'pkg-thumb';
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    img.src = url;
    wrap.append(img);
  });

  // Gallery images per food item, needed when rendering the list rows.
  const foodImages = {};
  let foodRows = [];
  let foodCat = 'all';

  // Load all menu items
  async function loadFood() {
    const { data, error } = await supabase
      .from('food_items')
      .select(`
        id,
        name,
        category_id,
        extra_price,
        is_available,
        image_url,
        description,
        food_categories(name)
      `)
      .order('name');

    const { data: images } = await supabase
      .from('food_item_images')
      .select('id, food_item_id, url')
      .order('sort_order');

    Object.keys(foodImages).forEach(k => delete foodImages[k]);
    (images || []).forEach(img => {
      if (!foodImages[img.food_item_id]) foodImages[img.food_item_id] = [];
      foodImages[img.food_item_id].push(img);
    });

    if (error) { document.querySelector('#foodlist').innerHTML = esc(error.message); return; }
    foodRows = data || [];
    renderFood();
  }

  function foodCardMarkup(item) {
    const thumb = item.image_url || (foodImages[item.id] || [])[0]?.url || '';
    const description = (item.description || '').replace(/\s+/g, ' ').trim();

    return `
      <article class="pkg-card food-card">
        <span class="pkg-thumb-wrap">
          <span class="pkg-thumb is-empty" aria-hidden="true">${icon('fork')}</span>
          ${thumb ? `<img class="pkg-thumb" src="${esc(thumb)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
        </span>

        <div class="pkg-info">
          <div class="pkg-titleline">
            <h3>${esc(item.name)}</h3>
            <span class="pkg-state${item.is_available ? '' : ' is-off'}">${item.is_available ? 'Available' : 'Unavailable'}</span>
          </div>
          <p class="pkg-price">${money(item.extra_price ?? 0)} <span>extra / person</span></p>
          <p class="pkg-meta food-desc">${description ? esc(description) : 'No description yet.'}</p>
        </div>

        <div class="pkg-actions">
          <button class="btn outline btn-sm" type="button" data-edit-food="${esc(item.id)}" aria-haspopup="dialog">Edit</button>
          <button class="btn outline btn-sm" type="button" data-delete-food="${esc(item.id)}" aria-label="Delete ${esc(item.name)}">Delete</button>
        </div>
      </article>`;
  }

  function renderFood() {
    const list = document.querySelector('#foodlist');
    const pills = document.querySelector('#foodCats');
    if (!list) return;

    const term = (document.querySelector('#foodSearch')?.value || '').trim().toLowerCase();
    const matches = item => !term || [item.name, item.description]
      .some(value => String(value || '').toLowerCase().includes(term));
    const shown = foodRows.filter(matches);
    const grouped = new Map(orderedCats().map(c => [c.id, []]));

    shown.forEach(item => {
      if (!grouped.has(item.category_id)) grouped.set(item.category_id, []);
      grouped.get(item.category_id).push(item);
    });

    if (pills) {
      pills.innerHTML = `
        <button type="button" class="food-cat" data-food-cat="all" aria-pressed="${foodCat === 'all'}">All dishes <span>${shown.length}</span></button>
        ${orderedCats().map(c => `
          <button type="button" class="food-cat" data-food-cat="${c.id}" aria-pressed="${foodCat === c.id}">${esc(c.name)} <span>${(grouped.get(c.id) || []).length}</span></button>
        `).join('')}
        <button type="button" class="food-cat food-cat-add" data-add-cat>+ Add category</button>
      `;
    }

    if (!shown.length && !orderedCats().length) {
      list.innerHTML = '<p class="muted">No food items found.</p>';
      return;
    }

    list.innerHTML = orderedCats()
      .filter(c => foodCat === 'all' || foodCat === c.id)
      .map(c => {
        const items = grouped.get(c.id) || [];
        return `
          <section class="food-group">
            <div class="food-group-head">
              <h3 class="food-group-title">${esc(c.name)} <span class="food-group-count">${items.length}</span></h3>
              <div class="food-group-actions">
                <button class="btn outline btn-sm" type="button" data-rename-cat="${c.id}">Rename</button>
                <button class="btn outline btn-sm" type="button" data-delete-cat="${c.id}">Delete</button>
                <button class="btn outline btn-sm" type="button" data-add-food="${c.id}">+ Add dish</button>
              </div>
            </div>
            ${items.length
              ? `<div class="pkg-list">${items.map(foodCardMarkup).join('')}</div>`
              : `<p class="muted tiny">${term ? 'No dishes match your search.' : 'No dishes in this category yet.'}</p>`}
          </section>`;
      }).join('');
  }

  // Category management: add, rename (dishes stay attached), delete only when empty.
  async function addCategory() {
    const name = (prompt('New category name') || '').trim();
    if (!name) return;

    if (cats.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      notify('That category already exists.', true);
      return;
    }

    const { error } = await supabase.from('food_categories').insert({ name });
    if (error) { notify(error.message, true); return; }

    notify(`Category “${name}” added.`);
    if (!await loadCategories()) return;
    renderFood();
  }

  async function renameCategory(id) {
    const category = cats.find(c => c.id === id);
    if (!category) return;

    const name = (prompt('Rename category', category.name) || '').trim();
    if (!name || name === category.name) return;

    if (cats.some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
      notify('Another category already uses that name.', true);
      return;
    }

    const { error } = await supabase.from('food_categories').update({ name }).eq('id', id);
    if (error) { notify(error.message, true); return; }

    notify('Category renamed.');
    if (!await loadCategories()) return;
    await loadFood();
  }

  async function deleteCategory(id) {
    const category = cats.find(c => c.id === id);
    if (!category) return;

    const count = foodRows.filter(item => item.category_id === id).length;
    if (count > 0) {
      notify(`“${category.name}” still has ${count} ${count === 1 ? 'dish' : 'dishes'}. Move or delete those dishes first.`, true);
      return;
    }

    if (!confirm(`Delete the category “${category.name}”?`)) return;

    const { error } = await supabase.from('food_categories').delete().eq('id', id);
    if (error) { notify(error.message, true); return; }

    if (foodCat === id) foodCat = 'all';
    notify('Category deleted.');
    if (!await loadCategories()) return;
    renderFood();
  }

  // Load the list on page open instead of leaving the skeleton in place.
  await loadFood();

  // Open the drawer for a new dish, pre-set to the chosen category.
  document.querySelector('#foodAdd')?.addEventListener('click', () => {
    openFood(null, foodCat !== 'all' ? foodCat : orderedCats()[0]?.id);
  });

  document.querySelector('#foodCats')?.addEventListener('click', e => {
    if (e.target.closest('[data-add-cat]')) { addCategory(); return; }

    const chip = e.target.closest('[data-food-cat]');
    if (!chip) return;
    foodCat = chip.dataset.foodCat;
    renderFood();
  });

  document.querySelector('#foodlist')?.addEventListener('click', e => {
    const add = e.target.closest('[data-add-food]');
    if (add) { openFood(null, add.dataset.addFood); return; }

    const rename = e.target.closest('[data-rename-cat]');
    if (rename) { renameCategory(rename.dataset.renameCat); return; }

    const remove = e.target.closest('[data-delete-cat]');
    if (remove) { deleteCategory(remove.dataset.deleteCat); return; }

    const edit = e.target.closest('[data-edit-food]');
    if (edit) {
      const item = foodRows.find(row => row.id === edit.dataset.editFood);
      if (item) openFood(item);
    }
  });

  // The text filter runs on the already-loaded rows, no extra query.
  document.querySelector('#foodSearch')?.addEventListener('input', renderFood);

  foodDrawer.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) foodDrawer.close();
  });

  // Save the drawer form (insert or update), then close and refresh the groups.
  foodDrawer.addEventListener('submit', async e => {
    if (!e.target.matches('.food-edit-form')) return;

    e.preventDefault();

    const form = e.target;
    const id = form.dataset.id;
    const values = Object.fromEntries(new FormData(form));

    values.name = values.name.trim();
    values.extra_price = Number(values.extra_price);
    values.is_available = form.elements.is_available.checked;
    if (!values.image_url) values.image_url = null;

    const { error } = id
      ? await supabase.from('food_items').update(values).eq('id', id)
      : await supabase.from('food_items').insert(values);

    if (error) {
      notify(error.message, true);
      return;
    }

    notify(id ? 'Food item updated successfully.' : 'Food item added successfully.');
    foodDrawer.close();

    await loadFood();
  });

  // Delete (soft if dependents, hard otherwise)
  document.querySelector('#foodlist')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-delete-food]');
    if (!btn) return;
    const id = btn.dataset.deleteFood;
    if (!confirm('Delete this food item? If it is used by packages or bookings it will be deactivated instead.')) return;
    const [{ count: pkgCount }, { count: bookingCount }] = await Promise.all([
      supabase.from('package_food_items').select('food_item_id', { count: 'exact', head: true }).eq('food_item_id', id),
      supabase.from('booking_food_items').select('food_item_id', { count: 'exact', head: true }).eq('food_item_id', id)
    ]);
    if ((pkgCount || 0) > 0 || (bookingCount || 0) > 0) {
      const { error } = await supabase.from('food_items').update({ is_available: false, updated_at: new Date().toISOString() }).eq('id', id);
      notify(error ? error.message : 'Food item deactivated (in use).', !!error);
    } else {
      const { error } = await supabase.from('food_items').delete().eq('id', id);
      if (error) {
        const { error: e2 } = await supabase.from('food_items').update({ is_available: false, updated_at: new Date().toISOString() }).eq('id', id);
        notify(e2 ? e2.message : 'Food item deactivated (could not hard-delete).', !!e2);
      } else {
        notify('Food item deleted.');
      }
    }
    await loadFood();
  });

}

async function adminPayments(){
  if(!await requireAdmin())return;
  adminShell(`<div class="dashboard-heading payments-head"><div><p class="eyebrow">JMFoodies · Finance</p><h1>Payments</h1><p class="muted">Record deposits, partial payments, and final customer collections.</p></div><a class="button" href="/admin/expenses">Manage expenses</a></div>
    <section class="panel"><h2>Record a payment</h2><div class="payment-balance" id="paymentBalance" hidden><div><span>Total</span><strong data-balance="total">—</strong></div><div><span>Paid so far</span><strong data-balance="paid">—</strong></div><div><span>Remaining balance</span><strong data-balance="remaining">—</strong></div></div><form id="paymentForm" class="formgrid">
      <div class="pb-field">
        <span class="pb-field-label" id="paymentBookingLabel">Booking</span>
        <div class="pb" id="paymentBookingPicker">
          <button type="button" class="cs-trigger" id="paymentBookingTrigger" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="paymentBookingLabel"><span class="cs-value pb-value is-empty">Select booking</span><span class="cs-caret" aria-hidden="true">▾</span></button>
          <div class="pb-panel" id="paymentBookingPanel" hidden>
            <input class="pb-search" id="paymentBookingSearch" type="search" placeholder="Filter by code, customer, or amount" autocomplete="off" aria-label="Search bookings">
            <div class="pb-list" id="paymentBookingList" role="listbox" aria-labelledby="paymentBookingLabel"></div>
            <p class="pb-empty" id="paymentBookingEmpty" hidden>No matching bookings.</p>
          </div>
          <input type="hidden" name="booking_id" id="paymentBooking">
        </div>
      </div>
      <label>Amount (₱)<input name="amount" type="number" min="0.01" step="0.01" required></label>
      <label>Payment date<button type="button" class="uc-dp-trigger" id="paymentDateTrigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button><input type="hidden" name="payment_date" id="paymentDate" required></label>
      <label>Payment method<select name="payment_method" required><option value="Cash">Cash</option><option value="GCash">GCash</option><option value="Maya">Maya</option><option value="Bank transfer">Bank transfer</option><option value="Other">Other</option></select></label>
      <label>Reference number (optional)<input name="reference_number" maxlength="120"></label>
      <label>Notes (optional)<input name="notes" maxlength="500"></label>
      <button class="btn" type="submit">Save payment</button>
    </form><p id="paymentMessage" class="muted" aria-live="polite"></p></section>
    <section class="panel"><div class="sectionhead"><h2>Payment history</h2><span class="muted">Latest recorded transactions</span></div><div class="payment-tools"><label class="payment-search">Search<input id="paymentSearch" type="search" placeholder="Booking, customer, or reference" autocomplete="off"></label><div class="payment-chips" id="paymentSourceChips" role="group" aria-label="Filter payments by source"></div></div><div id="paymentRows">Loading…</div></section>`);
  const today=new Date(); const todayKey=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const [bq,pq]=await Promise.all([supabase.from('bookings').select('id,booking_reference,full_name,event_name,estimated_total,status').order('created_at',{ascending:false}),supabase.from('payments').select('id,booking_id,amount,payment_date,payment_method,reference_number,notes,bookings(booking_reference,full_name,event_name)').order('payment_date',{ascending:false}).order('created_at',{ascending:false}).limit(200)]);
  const msg=document.querySelector('#paymentMessage');
  if(bq.error||pq.error){msg.textContent=`Unable to load finance data. ${bq.error?.message||pq.error?.message} Make sure the financial SQL migration has been applied.`;return;}
  const bookingOptions=(bq.data||[]).filter(b=>!['cancelled','rejected'].includes(b.status));
  const payDateTrigger=document.querySelector('#paymentDateTrigger'),payDateInput=document.querySelector('#paymentDate'),payDateValue=payDateTrigger.querySelector('.uc-dp-value');
  const setPayDate=iso=>{payDateInput.value=iso||'';payDateValue.textContent=iso?formatHuman(iso):'Choose a date';payDateValue.classList.toggle('is-empty',!iso);};
  mountDatePicker(payDateTrigger,{min:'2000-01-01',view:todayKey,onChange:setPayDate}).setValue(todayKey);
  const paymentRows=pq.data||[];
  const paidFor=id=>paymentRows.filter(p=>p.booking_id===id).reduce((n,p)=>n+Number(p.amount||0),0);
  // Payments are only inserted when money is received, so a row without an
  // explicit status is Paid. Pending/Failed stay ready for future data.
  const payStatus=p=>{const s=String(p.status||'').toLowerCase();return s==='pending'||s==='failed'?s:'paid';};
  const paySource=p=>{const s=String(p.source||'').toLowerCase();if(s==='manual'||s==='online')return s;return ['GCash','Maya','Bank transfer'].includes(p.payment_method)?'online':'manual';};
  const payStatusLabel={paid:'Paid',pending:'Pending',failed:'Failed'};
  // Duplicate reference numbers (re-used demo rows) get a numeric suffix so
  // every entry shows a distinct reference.
  const referenceLabels=new Map();
  {const groups=new Map();paymentRows.forEach(p=>{const raw=String(p.reference_number||'').trim();if(!raw){referenceLabels.set(p.id,'—');return;}groups.set(raw,[...(groups.get(raw)||[]),p.id]);});groups.forEach((ids,raw)=>ids.forEach((id,i)=>referenceLabels.set(id,ids.length>1?`${raw} · ${i+1}`:raw)));}
  let paySourceFilter='all',paySearch='';
  const historyEl=document.querySelector('#paymentRows'),searchEl=document.querySelector('#paymentSearch'),sourceChipsEl=document.querySelector('#paymentSourceChips');
  const renderChips=()=>{sourceChipsEl.innerHTML=[['all','All sources'],['manual','Manual'],['online','Online']].map(([key,text])=>`<button type="button" class="pay-chip" data-paysource="${key}" aria-pressed="${paySourceFilter===key}">${text}</button>`).join('');};
  function renderHistory(){const term=paySearch.trim().toLowerCase();const shown=paymentRows.filter(p=>{if(paySourceFilter!=='all'&&paySource(p)!==paySourceFilter)return false;if(!term)return true;return [p.bookings?.booking_reference,p.bookings?.full_name,p.reference_number,p.payment_method].some(v=>String(v||'').toLowerCase().includes(term));});historyEl.innerHTML=shown.length?`<div class="tablewrap"><table><thead><tr><th>Date</th><th>Booking</th><th>Customer</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Source</th></tr></thead><tbody>${shown.map(p=>{const st=payStatus(p),src=paySource(p);return `<tr><td>${esc(p.payment_date)}</td><td>${esc(p.bookings?.booking_reference||'—')}</td><td>${esc(p.bookings?.full_name||'—')}</td><td>${money(p.amount)}</td><td>${esc(p.payment_method)}</td><td>${esc(referenceLabels.get(p.id)||'—')}</td><td><span class="pay-badge pay-badge--${st}">${payStatusLabel[st]}</span></td><td><span class="pay-src pay-src--${src}">${src==='online'?'Online':'Manual'}</span></td></tr>`;}).join('')}</tbody></table></div>`:(paymentRows.length?'<p class="muted">No payments match these filters.</p>':'<p class="muted">No payments recorded yet.</p>');}
  renderChips();renderHistory();
  searchEl.addEventListener('input',()=>{paySearch=searchEl.value;renderHistory();});
  sourceChipsEl.addEventListener('click',e=>{const b=e.target.closest('[data-paysource]');if(!b)return;paySourceFilter=b.dataset.paysource;renderChips();renderHistory();});
  const balanceEl=document.querySelector('#paymentBalance');
  const picker=document.querySelector('#paymentBookingPicker'),pickerTrigger=document.querySelector('#paymentBookingTrigger'),pickerPanel=document.querySelector('#paymentBookingPanel'),pickerSearch=document.querySelector('#paymentBookingSearch'),pickerList=document.querySelector('#paymentBookingList'),pickerEmpty=document.querySelector('#paymentBookingEmpty'),pickerValue=pickerTrigger.querySelector('.pb-value'),bookingInput=document.querySelector('#paymentBooking');
  let selectedBooking=null;
  const bookingLabel=b=>`${b.booking_reference} · ${b.full_name} · ${money(b.estimated_total)}`;
  function renderBalance(){const booking=selectedBooking;if(!booking){balanceEl.hidden=true;return;}const total=Number(booking.estimated_total||0),paid=paidFor(booking.id),remaining=Math.max(0,total-paid);balanceEl.hidden=false;balanceEl.querySelector('[data-balance="total"]').textContent=money(total);balanceEl.querySelector('[data-balance="paid"]').textContent=money(paid);balanceEl.querySelector('[data-balance="remaining"]').textContent=money(remaining);}
  const closePicker=()=>{pickerPanel.hidden=true;picker.dataset.open='false';pickerTrigger.setAttribute('aria-expanded','false');};
  const matchesBooking=(b,term)=>!term||[b.booking_reference,b.full_name,String(b.estimated_total||''),money(b.estimated_total)].some(v=>String(v||'').toLowerCase().includes(term));
  const paintPicker=term=>{const shown=bookingOptions.filter(b=>matchesBooking(b,term));pickerList.innerHTML=shown.map(b=>`<button type="button" class="pb-option" role="option" data-id="${b.id}" aria-selected="${selectedBooking?.id===b.id}"><span class="pb-option-main"><b>${esc(b.booking_reference)}</b><span>${esc(b.full_name)}</span></span><span class="pb-option-amount">${money(b.estimated_total)}</span></button>`).join('');pickerEmpty.hidden=shown.length>0;};
  const chooseBooking=b=>{if(!b)return;closePicker();selectedBooking=b;bookingInput.value=b.id;pickerValue.textContent=bookingLabel(b);pickerValue.classList.remove('is-empty');pickerTrigger.setAttribute('title',bookingLabel(b));renderBalance();pickerTrigger.focus();};
  const openPicker=()=>{pickerPanel.hidden=false;picker.dataset.open='true';pickerTrigger.setAttribute('aria-expanded','true');pickerSearch.value='';paintPicker('');pickerSearch.focus();};
  pickerTrigger.addEventListener('click',()=>pickerPanel.hidden?openPicker():closePicker());
  pickerSearch.addEventListener('input',()=>paintPicker(pickerSearch.value.trim().toLowerCase()));
  pickerSearch.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const first=pickerList.querySelector('.pb-option');if(first)chooseBooking(bookingOptions.find(b=>b.id===first.dataset.id));}else if(e.key==='Escape'){e.preventDefault();closePicker();pickerTrigger.focus();}});
  pickerList.addEventListener('click',e=>{const option=e.target.closest('.pb-option');if(!option)return;e.preventDefault();e.stopPropagation();const b=bookingOptions.find(x=>x.id===option.dataset.id);if(b)chooseBooking(b);});
  document.querySelector('.shellmain')?.addEventListener('click',e=>{if(!picker.contains(e.target)&&!pickerPanel.hidden)closePicker();});
  document.querySelector('#paymentForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);const booking=bookingOptions.find(b=>b.id===f.get('booking_id'));const amount=Number(f.get('amount'));if(!booking||!Number.isFinite(amount)||amount<=0){msg.textContent='Select a booking and enter a valid positive amount.';return;}const paid=paymentRows.filter(p=>p.booking_id===booking.id).reduce((n,p)=>n+Number(p.amount),0);if(amount>Number(booking.estimated_total)-paid+0.005){msg.textContent='Payment exceeds the remaining booking balance. Check the amount first.';return;}const user=await getUser();const row={booking_id:booking.id,amount,payment_date:f.get('payment_date'),payment_method:f.get('payment_method'),reference_number:f.get('reference_number')||null,notes:f.get('notes')||null,recorded_by:user?.id||null};const {error}=await supabase.from('payments').insert(row);if(error){msg.textContent=error.message;return;}await adminPayments();notify('Payment recorded.');});
}

async function adminExpenses(){
  if(!await requireAdmin())return;
  const categoryList=['Food and ingredients','Labor and staffing','Transportation and delivery','Equipment','Utilities','Other operations'];
  const methodList=['Cash','GCash','Maya','Bank transfer','Other'];
  const categoryOptions=selected=>categoryList.map(c=>`<option ${c===selected?'selected':''}>${c}</option>`).join('');
  const methodOptions=selected=>methodList.map(m=>`<option value="${m}" ${m===selected?'selected':''}>${m}</option>`).join('');

  adminShell(`<div class="dashboard-heading"><div><p class="eyebrow">JMFoodies · Finance</p><h1>Expenses</h1><p class="muted">Record food, staffing, delivery, equipment, and other operating costs.</p></div><a class="button" href="/admin/payments">Manage payments</a></div>
    <section class="panel"><h2>Record an expense</h2><form id="expenseForm" class="formgrid">
      <label>Expense date<button type="button" class="uc-dp-trigger" id="expenseDateTrigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button><input type="hidden" name="expense_date" id="expenseDate" required></label>
      <label>Category<select name="category" required>${categoryOptions()}</select></label>
      <label>Description<input name="description" maxlength="180" required></label>
      <label>Amount (₱)<input name="amount" type="number" min="0.01" step="0.01" required></label>
      <label>Vendor / payee (optional)<input name="vendor" maxlength="160"></label>
      <label>Payment method<select name="payment_method">${methodOptions('Cash')}</select></label>
      <label>Notes (optional)<input name="notes" maxlength="500"></label>
      <button class="btn" type="submit">Save expense</button>
    </form><p id="expenseMessage" class="muted" aria-live="polite"></p></section>
    <section class="panel"><div class="sectionhead"><h2>Expense history</h2><span class="muted" id="expenseSummary"></span></div>
      <div class="payment-tools"><label class="payment-search">Search<input id="expenseSearch" type="search" placeholder="Description, vendor, or notes" autocomplete="off"></label><div class="payment-chips" id="expenseCats" role="group" aria-label="Filter expenses by category"></div></div>
      <div id="expenseRows">Loading…</div></section>
    <dialog class="booking-drawer pkg-drawer" id="expenseDrawer" aria-labelledby="expenseDrawerTitle"></dialog>`);

  const today=new Date();
  const todayKey=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

  // Shared calendar UI, same as the other admin forms.
  const dateInput=document.querySelector('#expenseDate');
  const dateTrigger=document.querySelector('#expenseDateTrigger');
  const dateValue=dateTrigger.querySelector('.uc-dp-value');
  const datePicker=mountDatePicker(dateTrigger,{min:'2000-01-01',view:todayKey,onChange:iso=>{dateInput.value=iso||'';dateValue.textContent=iso?formatHuman(iso):'Choose a date';dateValue.classList.toggle('is-empty',!iso);}});
  datePicker.setValue(todayKey);

  const rowsEl=document.querySelector('#expenseRows');
  const catsEl=document.querySelector('#expenseCats');
  const summaryEl=document.querySelector('#expenseSummary');
  const msg=document.querySelector('#expenseMessage');
  const drawer=document.querySelector('#expenseDrawer');
  const moneyNum=value=>Number(value||0);
  let rows=[];
  let term='';
  let categoryFilter='all';

  async function load(){
    const {data,error}=await supabase.from('expenses').select('*').order('expense_date',{ascending:false}).order('created_at',{ascending:false}).limit(200);
    if(error){rowsEl.textContent=error.message+' — apply database/08_financial_management.sql first.';return;}
    rows=data||[];
    render();
  }

  function render(){
    const shown=rows.filter(x=>{
      if(categoryFilter!=='all'&&x.category!==categoryFilter)return false;
      if(!term)return true;
      return [x.description,x.vendor,x.notes].some(value=>String(value||'').toLowerCase().includes(term));
    });

    catsEl.innerHTML=`<button type="button" class="pay-chip" data-exp-cat="all" aria-pressed="${categoryFilter==='all'}">All categories</button>`+
      categoryList.map(c=>`<button type="button" class="pay-chip" data-exp-cat="${esc(c)}" aria-pressed="${categoryFilter===c}">${esc(c)}</button>`).join('');
    summaryEl.textContent=shown.length?`${shown.length} ${shown.length===1?'entry':'entries'} · ${money(shown.reduce((n,x)=>n+moneyNum(x.amount),0))}`:'';

    rowsEl.innerHTML=shown.length?`<div class="tablewrap"><table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Amount</th><th>Method</th><th>Actions</th></tr></thead><tbody>${shown.map(x=>`<tr><td>${esc(x.expense_date)}</td><td>${esc(x.category)}</td><td>${esc(x.description)}</td><td>${esc(x.vendor||'—')}</td><td>${money(x.amount)}</td><td>${esc(x.payment_method||'—')}</td><td><div class="table-actions"><button class="btn outline btn-sm" type="button" data-edit-expense="${esc(x.id)}" aria-haspopup="dialog">Edit</button><button class="btn outline btn-sm" type="button" data-delete-expense="${esc(x.id)}" aria-label="Delete ${esc(x.description)}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>`:(rows.length?'<p class="muted">No expenses match these filters.</p>':'<p class="muted">No expenses recorded yet.</p>');
  }

  function expenseDrawerMarkup(x){
    return `<div class="drawer-head"><div class="drawer-ident"><p class="drawer-ref">Editing expense</p><h2 id="expenseDrawerTitle">${esc(x.description)}</h2></div><button class="drawer-close" type="button" data-close aria-label="Close expense editor">${icon('close')}</button></div>
      <div class="drawer-body"><form class="expense-edit-form" id="expenseEditForm" data-id="${esc(x.id)}"><div class="formgrid">
        <label>Expense date<button type="button" class="uc-dp-trigger" id="expenseEditDateTrigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value ${x.expense_date?'':'is-empty'}">${x.expense_date?formatHuman(x.expense_date):'Choose a date'}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button><input type="hidden" name="expense_date" value="${esc(x.expense_date||'')}" required></label>
        <label>Category<select name="category" required>${categoryOptions(x.category)}</select></label>
        <label class="wide">Description<input name="description" value="${esc(x.description)}" maxlength="180" required></label>
        <label>Amount (₱)<input name="amount" type="number" min="0.01" step="0.01" value="${x.amount}" required></label>
        <label>Vendor / payee (optional)<input name="vendor" value="${esc(x.vendor||'')}" maxlength="160"></label>
        <label>Payment method<select name="payment_method">${methodOptions(x.payment_method||'Cash')}</select></label>
        <label class="wide">Notes (optional)<input name="notes" value="${esc(x.notes||'')}" maxlength="500"></label>
      </div><div class="drawer-actions"><button class="btn" type="submit">Save changes</button><button class="btn outline" type="button" data-close>Cancel</button></div></form></div>`;
  }

  function openExpense(x){
    drawer.innerHTML=expenseDrawerMarkup(x);
    drawer.showModal();
    enhanceSelects(drawer); fixSelectA11y(drawer);
    const trigger=drawer.querySelector('#expenseEditDateTrigger');
    const hidden=drawer.querySelector('[name="expense_date"]');
    const valueEl=trigger.querySelector('.uc-dp-value');
    mountDatePicker(trigger,{min:'2000-01-01',view:x.expense_date||todayKey,onChange:iso=>{hidden.value=iso||'';valueEl.textContent=iso?formatHuman(iso):'Choose a date';valueEl.classList.toggle('is-empty',!iso);}}).setValue(x.expense_date||'');
    drawer.querySelector('input[name="description"]')?.focus();
  }

  document.querySelector('#expenseSearch')?.addEventListener('input',e=>{term=e.target.value.trim().toLowerCase();render();});
  catsEl.addEventListener('click',e=>{const chip=e.target.closest('[data-exp-cat]');if(!chip)return;categoryFilter=chip.dataset.expCat;render();});

  rowsEl.addEventListener('click',async e=>{
    const edit=e.target.closest('[data-edit-expense]');
    if(edit){const row=rows.find(x=>x.id===edit.dataset.editExpense);if(row)openExpense(row);return;}

    const del=e.target.closest('[data-delete-expense]');
    if(!del)return;
    const row=rows.find(x=>x.id===del.dataset.deleteExpense);
    if(!row)return;
    if(!confirm(`Delete the expense “${row.description}” (${money(row.amount)})?`))return;
    const {error}=await supabase.from('expenses').delete().eq('id',row.id);
    if(error){notify(error.message,true);return;}
    notify('Expense deleted.');
    await load();
  });

  drawer.addEventListener('click',e=>{if(e.target.closest('[data-close]'))drawer.close();});
  drawer.addEventListener('submit',async e=>{
    if(!e.target.matches('.expense-edit-form'))return;
    e.preventDefault();
    const form=e.target;
    const values=Object.fromEntries(new FormData(form));
    const amount=Number(values.amount);
    if(!Number.isFinite(amount)||amount<=0){notify('Enter a valid positive amount.',true);return;}
    const update={expense_date:values.expense_date||todayKey,category:values.category,description:values.description.trim(),amount,vendor:values.vendor||null,payment_method:values.payment_method,notes:values.notes||null};
    const {error}=await supabase.from('expenses').update(update).eq('id',form.dataset.id);
    if(error){notify(error.message,true);return;}
    notify('Expense updated.');
    drawer.close();
    await load();
  });

  document.querySelector('#expenseForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const f=new FormData(e.target);
    const amount=Number(f.get('amount'));
    const description=String(f.get('description')||'').trim();
    if(!Number.isFinite(amount)||amount<=0){msg.textContent='Enter a valid positive amount.';return;}
    if(!description){msg.textContent='Enter a description.';return;}
    const user=await getUser();
    const row={expense_date:f.get('expense_date'),category:f.get('category'),description,amount,vendor:f.get('vendor')||null,payment_method:f.get('payment_method'),notes:f.get('notes')||null,recorded_by:user?.id||null};
    const {error}=await supabase.from('expenses').insert(row);
    if(error){msg.textContent=error.message;return;}
    msg.textContent='Expense saved.';
    e.target.reset();
    datePicker.setValue(todayKey);
    await load();
  });

  load();
}

async function adminReports() {
  if (!await requireAdmin()) return;
  adminShell(`<div class="dashboard-heading"><div><p class="eyebrow">JMFoodies · Finance</p><h1>Financial Reports</h1><p class="muted">Review sales, collections, expenses, profitability, and customer balances.</p></div></div>
    <section class="panel">
      <div class="report-filters">
        <label class="field-label">From<button class="uc-dp-trigger" type="button" id="from-trigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button></label>
        <label class="field-label">To<button class="uc-dp-trigger" type="button" id="to-trigger" aria-haspopup="dialog" aria-expanded="false"><span class="uc-dp-value is-empty">Choose a date</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg></button></label>
      </div>
      <div class="report-presets" role="group" aria-label="Date range presets">
        <button class="pay-chip" type="button" data-preset="month" aria-pressed="false">This Month</button>
        <button class="pay-chip" type="button" data-preset="30" aria-pressed="false">Last 30 Days</button>
        <button class="pay-chip" type="button" data-preset="all" aria-pressed="false">All Time</button>
        <button class="pay-chip" type="button" data-preset="clear" aria-pressed="false">Clear</button>
      </div>
      <div class="report-actionbar">
        <p class="report-period" id="reportPeriod">Showing: All dates</p>
        <div class="report-actions"><button id="run" class="btn">Generate report</button><button id="csv" class="btn outline">Export CSV</button></div>
      </div>
      <input type="hidden" id="from"><input type="hidden" id="to">
    </section>
    <nav class="finance-report-tabs" aria-label="Financial report sections">
      <button type="button" class="active" data-report="summary">Financial Summary</button>
      <button type="button" data-report="sales">Sales & Revenue</button>
      <button type="button" data-report="payments">Payments</button>
      <button type="button" data-report="expenses">Expenses</button>
      <button type="button" data-report="profit">Profit & Loss</button>
      <button type="button" data-report="receivables">Accounts Receivable</button>
      <button type="button" data-report="bookings">Booking Register</button>
    </nav>
    <section class="panel" id="report" aria-live="polite">${skeleton('table')}</section>`);

  function updatePeriod() {
    const from = document.querySelector('#from').value;
    const to = document.querySelector('#to').value;
    const label = document.querySelector('#reportPeriod');
    if (!label) return;
    label.textContent = from && to ? `Showing: ${formatHuman(from)} – ${formatHuman(to)}`
      : from ? `Showing: from ${formatHuman(from)}`
      : to ? `Showing: through ${formatHuman(to)}`
      : 'Showing: All dates';
  }

  const clearPresetState = () => document.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false'));

  const bind = (triggerId, hiddenId) => {
    const trigger = document.querySelector(triggerId);
    const hidden = document.querySelector(hiddenId);
    const valueEl = trigger.querySelector('.uc-dp-value');
    return mountDatePicker(trigger, { min: '2000-01-01', view: new Date().toISOString().slice(0, 10), onChange: iso => {
      hidden.value = iso;
      valueEl.textContent = iso ? formatHuman(iso) : 'Choose a date';
      valueEl.classList.toggle('is-empty', !iso);
      clearPresetState();
      updatePeriod();
    }});
  };
  const fromPicker = bind('#from-trigger', '#from');
  const toPicker = bind('#to-trigger', '#to');

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const isoDay = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoDay(d); };
  const monthStart = () => { const d = new Date(); return isoDay(new Date(d.getFullYear(), d.getMonth(), 1)); };

  // Presets fill the same From/To fields, so Generate and Export use the range.
  const applyRange = (from, to, preset) => {
    clearPresetState();
    fromPicker.setValue(from);
    toPicker.setValue(to);
    if (preset) preset.setAttribute('aria-pressed', 'true');
    updatePeriod();
    renderReport();
  };
  document.querySelectorAll('[data-preset]').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.dataset.preset;
    if (key === 'month') applyRange(monthStart(), todayKey, btn);
    else if (key === '30') applyRange(daysAgo(29), todayKey, btn);
    else applyRange('', '', btn);
  }));

  const countLabel = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const humanStatus = value => {
    const text = String(value || '').trim();
    if (!text) return '—';
    const words = text.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  };
  let reportTerm = '';
  let reportSearch = '';
  let reportStatus = 'all';

  const moneyNum = value => Number(value || 0);
  const fmt = value => money(moneyNum(value));
  const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);
  const sum = (list, key) => list.reduce((n, row) => n + moneyNum(row[key]), 0);
  const eligible = b => !['cancelled','rejected'].includes(b.status);
  const completed = b => b.status === 'completed';
  const statusLabel = (b, paid) => paid <= 0 ? 'Unpaid' : paid + 0.005 < moneyNum(b.estimated_total) ? 'Partially paid' : 'Paid';
  let activeReport = 'summary';
  let exportRows = [];
  let exportName = 'jmfoodies-financial-summary.csv';
  let source = { bookings: [], payments: [], expenses: [] };

  const numericColumn = c => c.numeric
    || ['amount', 'estimated_total', 'paid_amount', 'balance'].includes(c.key)
    || /(revenue|amount|balance|paid|total)/i.test(c.label);
  function tableHtml(rows, columns) {
    if (!rows.length) return '<p class="muted">No records found for the selected period.</p>';
    return `<div class="tablewrap"><table><thead><tr>${columns.map(c=>`<th${numericColumn(c)?' class="num"':''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${columns.map(c=>`<td${numericColumn(c)?' class="num"':''}>${c.render ? c.render(row) : esc(row[c.key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const matchesSearch = values => !reportSearch
    || values.some(value => String(value || '').toLowerCase().includes(reportSearch));
  function reportTools({ placeholder, options, count, total }) {
    return `<div class="report-tools">
      <label class="payment-search">Search<input type="search" data-report-search value="${esc(reportTerm)}" placeholder="${esc(placeholder)}" autocomplete="off" aria-label="${esc(placeholder)}"></label>
      <label class="report-filter">Filter<select data-report-status>${options.map(o=>`<option value="${esc(o.value)}" ${reportStatus===o.value?'selected':''}>${esc(o.label)}</option>`).join('')}</select></label>
      <span class="report-tools-count">${count} of ${total}</span>
    </div>`;
  }
  function metricCards(items) {
    return `<div class="finance-metric-grid">${items.map(item=>`<article class="finance-metric"><span>${esc(item.label)}</span><strong>${esc(item.value)}</strong><small>${esc(item.note || '')}</small></article>`).join('')}</div>`;
  }
  function csvDownload(rows, columns) {
    const csv = [columns.map(c=>JSON.stringify(c.label)).join(','), ...rows.map(row=>columns.map(c=>JSON.stringify(row[c.key] ?? '')).join(','))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = exportName; a.click(); URL.revokeObjectURL(a.href);
  }
  const bookingPaidMap = () => {
    const map = new Map();
    source.payments.forEach(p => map.set(p.booking_id, (map.get(p.booking_id) || 0) + moneyNum(p.amount)));
    return map;
  };

  async function fetchData() {
    const [bq, pq, eq] = await Promise.all([
      supabase.from('bookings').select('id,booking_reference,full_name,event_name,event_date,guest_count,status,estimated_total,package_id,packages(name)').order('event_date'),
      supabase.from('payments').select('id,booking_id,amount,payment_date,payment_method,reference_number,notes,bookings(booking_reference,full_name,event_name)').order('payment_date',{ascending:false}).order('created_at',{ascending:false}),
      supabase.from('expenses').select('id,expense_date,category,description,amount,vendor,payment_method,notes').order('expense_date',{ascending:false})
    ]);
    const failed = [bq,pq,eq].find(r=>r.error);
    if (failed) throw new Error(failed.error.message);
    source = { bookings: bq.data || [], payments: pq.data || [], expenses: eq.data || [] };
  }

  function renderReport() {
    const from = document.querySelector('#from').value;
    const to = document.querySelector('#to').value;
    if (from && to && from > to) {
      document.querySelector('#report').innerHTML = '<p class="error">The From date must be earlier than or equal to the To date.</p>';
      return;
    }
    const bookings = source.bookings.filter(b => inRange(b.event_date, from, to));
    const payments = source.payments.filter(p => inRange(p.payment_date, from, to));
    const expenses = source.expenses.filter(x => inRange(x.expense_date, from, to));
    const paidMap = bookingPaidMap();
    const eligibleBookings = bookings.filter(eligible);
    const receivableRows = eligibleBookings.map(b => {
      const paid = paidMap.get(b.id) || 0;
      const balance = Math.max(0, moneyNum(b.estimated_total) - paid);
      return { ...b, paid_amount: paid, balance, collection_status: statusLabel(b, paid), overdue: b.event_date < todayKey && balance > 0 };
    }).filter(b => b.balance > 0);
    const completedBookings = bookings.filter(completed);
    const revenue = sum(completedBookings, 'estimated_total');
    const totalPayments = sum(payments, 'amount');
    const totalExpenses = sum(expenses, 'amount');
    const foodCosts = expenses.filter(x => x.category === 'Food and ingredients');
    const cogs = sum(foodCosts, 'amount');
    const operating = expenses.filter(x => x.category !== 'Food and ingredients');
    const operatingTotal = sum(operating, 'amount');
    const net = revenue - cogs - operatingTotal;

    let html = '';
    if (activeReport === 'summary') {
      const allOutstanding = source.bookings.filter(eligible).reduce((n,b)=>n+Math.max(0,moneyNum(b.estimated_total)-(paidMap.get(b.id)||0)),0);
      html = `<h2>Financial Summary</h2><p class="muted">Period-based summary. Revenue uses completed events; payments and expenses use their transaction dates. Outstanding receivables show all eligible bookings.</p>${metricCards([
        {label:'Completed event revenue',value:fmt(revenue),note:countLabel(completedBookings.length,'completed event','completed events')},
        {label:'Payments received',value:fmt(totalPayments),note:`${countLabel(payments.length,'payment transaction','payment transactions')} in period`},
        {label:'Total expenses',value:fmt(totalExpenses),note:`${countLabel(expenses.length,'expense record','expense records')} in period`},
        {label:'Outstanding receivables',value:fmt(allOutstanding),note:'All eligible bookings, all dates'},
        {label:'Estimated net income',value:fmt(net),note:'Completed event value less recorded expenses'}
      ])}<p class="finance-note"><strong>Accounting note:</strong> Revenue is based on the booking's estimated total for completed events. Food and ingredients are treated as cost of goods sold; all other expense categories are treated as operating expenses. This is an estimate until actual event costs and final invoices are recorded.</p>`;
      exportRows = [{ completed_event_revenue: revenue, payments_received: totalPayments, expenses: totalExpenses, outstanding_receivables: allOutstanding, estimated_net_income: net }];
      exportName = 'jmfoodies-financial-summary.csv';
    } else if (activeReport === 'sales') {
      const byPackage = new Map();
      completedBookings.forEach(b=>{const name=b.packages?.name||'Unassigned package';byPackage.set(name,(byPackage.get(name)||0)+moneyNum(b.estimated_total));});
      const packageRows = [...byPackage].map(([package_name,amount])=>({package_name,amount})).sort((a,b)=>b.amount-a.amount);
      const groupBy = (keyFn) => {const map=new Map();completedBookings.forEach(b=>{const key=keyFn(b.event_date);map.set(key,(map.get(key)||0)+moneyNum(b.estimated_total));});return [...map].sort((a,b)=>a[0].localeCompare(b[0])).map(([period,amount])=>({period,amount}));};
      const daily = groupBy(d=>d);
      const monthly = groupBy(d=>d.slice(0,7));
      const yearly = groupBy(d=>d.slice(0,4));
      html = `<h2>Sales and Revenue</h2>${metricCards([{label:'Completed event revenue',value:fmt(revenue),note:'Completed events only'},{label:'Completed events',value:String(completedBookings.length),note:'Within selected event-date range'},{label:'All booking value',value:fmt(sum(bookings.filter(eligible),'estimated_total')),note:'Excludes cancelled and rejected bookings'}])}<h3>Revenue by package</h3>${tableHtml(packageRows,[{key:'package_name',label:'Package'},{key:'amount',label:'Completed revenue',render:r=>fmt(r.amount)}])}<h3>Daily sales</h3>${tableHtml(daily,[{key:'period',label:'Event date'},{key:'amount',label:'Revenue',render:r=>fmt(r.amount)}])}<h3>Monthly sales</h3>${tableHtml(monthly,[{key:'period',label:'Month'},{key:'amount',label:'Revenue',render:r=>fmt(r.amount)}])}<h3>Yearly sales</h3>${tableHtml(yearly,[{key:'period',label:'Year'},{key:'amount',label:'Revenue',render:r=>fmt(r.amount)}])}<h3>Completed events</h3>${tableHtml(completedBookings,[{key:'booking_reference',label:'Booking reference'},{key:'full_name',label:'Customer'},{key:'event_name',label:'Event'},{key:'event_date',label:'Event date'},{key:'packages',label:'Package',render:r=>esc(r.packages?.name||'—')},{key:'estimated_total',label:'Revenue',render:r=>fmt(r.estimated_total)}])}`;
      exportRows = completedBookings.map(b=>({booking_reference:b.booking_reference,customer:b.full_name,event_name:b.event_name,event_date:b.event_date,package:b.packages?.name||'',revenue:b.estimated_total}));
      exportName = 'jmfoodies-sales-revenue.csv';
    } else if (activeReport === 'payments') {
      const paymentStatusRows = eligibleBookings.map(b=>{const paid=paidMap.get(b.id)||0;return {...b,paid_amount:paid,balance:Math.max(0,moneyNum(b.estimated_total)-paid),collection_status:statusLabel(b,paid)};});
      // Number repeated references so two rows never look like the same transaction.
      const referenceCounts = new Map();
      payments.forEach(p => { if (p.reference_number) referenceCounts.set(p.reference_number, (referenceCounts.get(p.reference_number) || 0) + 1); });
      const referenceSeen = new Map();
      const referenceLabel = p => {
        const ref = p.reference_number;
        if (!ref) return '—';
        if (referenceCounts.get(ref) === 1) return ref;
        const n = (referenceSeen.get(ref) || 0) + 1;
        referenceSeen.set(ref, n);
        return `${ref} · ${n}`;
      };
      html = `<h2>Payment Report</h2>${metricCards([{label:'Payments received',value:fmt(totalPayments),note:'Transactions by payment date'},{label:'Unpaid bookings',value:String(paymentStatusRows.filter(r=>r.paid_amount<=0).length),note:'No payment recorded'},{label:'Partially paid bookings',value:String(paymentStatusRows.filter(r=>r.paid_amount>0&&r.balance>0).length),note:'Some payment received'},{label:'Outstanding balances',value:fmt(paymentStatusRows.reduce((n,r)=>n+r.balance,0)),note:'Eligible bookings in selected event-date range'}])}<h3>Payment history</h3>${tableHtml(payments,[{key:'payment_date',label:'Date'},{key:'bookings',label:'Booking',render:r=>esc(r.bookings?.booking_reference||'—')},{key:'bookings',label:'Customer',render:r=>esc(r.bookings?.full_name||'—')},{key:'amount',label:'Amount',render:r=>fmt(r.amount)},{key:'payment_method',label:'Method'},{key:'reference_number',label:'Reference',render:r=>esc(referenceLabel(r))}])}<h3>Booking collection status</h3>${tableHtml(paymentStatusRows,[{key:'booking_reference',label:'Booking'},{key:'full_name',label:'Customer'},{key:'estimated_total',label:'Booking total',render:r=>fmt(r.estimated_total)},{key:'paid_amount',label:'Paid',render:r=>fmt(r.paid_amount)},{key:'balance',label:'Balance',render:r=>fmt(r.balance)},{key:'collection_status',label:'Collection status'}])}`;
      exportRows = payments.map(p=>({payment_date:p.payment_date,booking_reference:p.bookings?.booking_reference||'',customer:p.bookings?.full_name||'',amount:p.amount,payment_method:p.payment_method,reference_number:p.reference_number||''}));
      exportName = 'jmfoodies-payment-report.csv';
    } else if (activeReport === 'expenses') {
      const categories = new Map(); expenses.forEach(x=>categories.set(x.category,(categories.get(x.category)||0)+moneyNum(x.amount)));
      const categoryRows=[...categories].map(([category,amount])=>({category,amount})).sort((a,b)=>b.amount-a.amount);
      html = `<h2>Expense Report</h2>${metricCards([{label:'Total expenses',value:fmt(totalExpenses),note:countLabel(expenses.length,'recorded expense','recorded expenses')},{label:'Food and ingredients',value:fmt(cogs),note:'Cost of goods sold category'},{label:'Other operating expenses',value:fmt(operatingTotal),note:'Labor, delivery, equipment, utilities, other'}])}<h3>Expenses by category</h3>${tableHtml(categoryRows,[{key:'category',label:'Category'},{key:'amount',label:'Total',render:r=>fmt(r.amount)}])}<h3>Expense transactions</h3>${tableHtml(expenses,[{key:'expense_date',label:'Date'},{key:'category',label:'Category'},{key:'description',label:'Description'},{key:'vendor',label:'Vendor',render:r=>esc(r.vendor||'—')},{key:'amount',label:'Amount',render:r=>fmt(r.amount)},{key:'payment_method',label:'Method'}])}`;
      exportRows = expenses.map(x=>({expense_date:x.expense_date,category:x.category,description:x.description,vendor:x.vendor||'',amount:x.amount,payment_method:x.payment_method||''}));
      exportName = 'jmfoodies-expense-report.csv';
    } else if (activeReport === 'profit') {
      const profitRows=[{line_item:'Revenue from completed events',amount:revenue},{line_item:'Cost of goods sold — food and ingredients',amount:-cogs},{line_item:'Operating expenses',amount:-operatingTotal},{line_item:'Estimated net profit / (loss)',amount:net}];
      html = `<h2>Profit and Loss</h2><p class="muted">Revenue is based on completed events in the selected period. Expenses are grouped by recorded expense date.</p>${metricCards([{label:'Revenue',value:fmt(revenue),note:'Completed event estimated totals'},{label:'Cost of goods sold',value:fmt(cogs),note:'Food and ingredients'},{label:'Operating expenses',value:fmt(operatingTotal),note:'All other expense categories'},{label:'Estimated net profit / (loss)',value:fmt(net),note:net>=0?'Positive result':'Negative result'}])}${tableHtml(profitRows,[{key:'line_item',label:'Profit and loss item'},{key:'amount',label:'Amount',render:r=>fmt(r.amount)}])}<p class="finance-note">This is a management estimate, not a formal accrual-basis income statement. The system does not yet track per-event ingredient usage, inventory consumption, or unpaid supplier bills.</p>`;
      exportRows = profitRows;
      exportName = 'jmfoodies-profit-loss.csv';
    } else if (activeReport === 'receivables') {
      const overdue = receivableRows.filter(r=>r.overdue);
      const receivableShown = receivableRows.filter(r =>
        matchesSearch([r.booking_reference, r.full_name, r.event_name])
        && (reportStatus === 'all' || (reportStatus === 'overdue' ? r.overdue : !r.overdue))
      );
      html = `<h2>Accounts Receivable</h2>${metricCards([{label:'Outstanding receivables',value:fmt(receivableRows.reduce((n,r)=>n+r.balance,0)),note:'Unpaid balances'},{label:'Unpaid invoices / bookings',value:String(receivableRows.filter(r=>r.paid_amount<=0).length),note:'No payments received'},{label:'Partially paid',value:String(receivableRows.filter(r=>r.paid_amount>0).length),note:'Remaining balance due'},{label:'Overdue balances',value:fmt(overdue.reduce((n,r)=>n+r.balance,0)),note:countLabel(overdue.length,'event','events')+' with past event dates'}])}<h3>Customer outstanding balances</h3>${reportTools({placeholder:'Booking, customer, or event',options:[{value:'all',label:'All balances'},{value:'overdue',label:'Overdue only'},{value:'current',label:'Not overdue'}],count:receivableShown.length,total:receivableRows.length})}${tableHtml(receivableShown,[{key:'booking_reference',label:'Booking'},{key:'full_name',label:'Customer'},{key:'event_name',label:'Event'},{key:'event_date',label:'Event date'},{key:'estimated_total',label:'Total',render:r=>fmt(r.estimated_total)},{key:'paid_amount',label:'Paid',render:r=>fmt(r.paid_amount)},{key:'balance',label:'Balance',render:r=>fmt(r.balance)},{key:'collection_status',label:'Status'},{key:'overdue',label:'Overdue',render:r=>r.overdue?'Yes':'No'}])}<p class="finance-note">Overdue is inferred when the event date has passed and a balance remains. The database does not currently store invoice due dates, so this is an event-date-based indicator.</p>`;
      exportRows = receivableRows.map(r=>({booking_reference:r.booking_reference,customer:r.full_name,event_name:r.event_name,event_date:r.event_date,booking_total:r.estimated_total,paid:r.paid_amount,balance:r.balance,collection_status:r.collection_status,overdue:r.overdue?'Yes':'No'}));
      exportName = 'jmfoodies-accounts-receivable.csv';
    } else {
      const statuses = [...new Set(bookings.map(b => b.status).filter(Boolean))].sort();
      const bookingShown = bookings.filter(b =>
        matchesSearch([b.booking_reference, b.full_name, b.event_name])
        && (reportStatus === 'all' || b.status === reportStatus)
      );
      html = `<h2>Booking Register</h2><p class="muted">All booking values are estimates. Cancelled and rejected bookings are shown for reference but excluded from sales calculations.</p><h3>${countLabel(bookings.length,'booking','bookings')} · ${fmt(sum(bookings,'estimated_total'))} total estimated value</h3>${reportTools({placeholder:'Booking, customer, or event',options:[{value:'all',label:'All statuses'},...statuses.map(s=>({value:s,label:humanStatus(s)}))],count:bookingShown.length,total:bookings.length})}${tableHtml(bookingShown,[{key:'booking_reference',label:'Booking reference'},{key:'full_name',label:'Customer'},{key:'event_name',label:'Event'},{key:'event_date',label:'Event date'},{key:'guest_count',label:'Guests'},{key:'status',label:'Status',render:r=>esc(humanStatus(r.status))},{key:'estimated_total',label:'Estimated total',render:r=>fmt(r.estimated_total)}])}`;
      exportRows = bookings.map(b=>({booking_reference:b.booking_reference,customer:b.full_name,event_name:b.event_name,event_date:b.event_date,guest_count:b.guest_count,status:b.status,estimated_total:b.estimated_total}));
      exportName = 'jmfoodies-booking-register.csv';
    }
    const reportEl = document.querySelector('#report');
    reportEl.innerHTML = html;
    enhanceSelects(reportEl); fixSelectA11y(reportEl);
  }

  document.querySelectorAll('[data-report]').forEach(btn => btn.addEventListener('click', () => {
    activeReport = btn.dataset.report;
    reportTerm = '';
    reportSearch = '';
    reportStatus = 'all';
    document.querySelectorAll('[data-report]').forEach(b=>b.classList.toggle('active',b===btn));
    renderReport();
  }));

  // Search and status controls only exist on receivable and booking tables.
  document.querySelector('#report').addEventListener('input', e => {
    const input = e.target.closest('[data-report-search]');
    if (!input) return;
    reportTerm = input.value;
    reportSearch = reportTerm.trim().toLowerCase();
    const caret = input.selectionStart;
    renderReport();
    const next = document.querySelector('[data-report-search]');
    if (next) { next.focus(); next.setSelectionRange(caret, caret); }
  });
  document.querySelector('#report').addEventListener('change', e => {
    const select = e.target.closest('[data-report-status]');
    if (!select) return;
    reportStatus = select.value;
    renderReport();
  });

  document.querySelector('#run').addEventListener('click', renderReport);
  document.querySelector('#csv').addEventListener('click', () => {
    if (!exportRows.length) { notify('There are no rows to export for this report.', true); return; }
    const cols = Object.keys(exportRows[0]).map(key=>({key,label:key.replace(/_/g,' ')}));
    csvDownload(exportRows, cols);
  });
  try { await fetchData(); renderReport(); }
  catch (error) { document.querySelector('#report').innerHTML = `<p class="error">Unable to load financial reports: ${esc(error.message)}</p><p class="muted">Check that the payments and expenses tables exist and that the admin account has permission to read them.</p>`; }
}
async function adminSettings(){
  if(!await requireAdmin())return;

  adminShell(`
    <div class="dashboard-heading">
      <div>
        <p class="eyebrow">JMFoodies · Admin</p>
        <h1>Business settings</h1>
        <p class="muted">Booking rules and the contact details customers see on confirmations.</p>
      </div>
    </div>

    <form id="settingsform" class="settings-form">
      <section class="panel settings-section">
        <div class="settings-head">
          <h2>Booking &amp; Capacity Rules</h2>
          <p class="muted">Checked whenever a customer submits a new booking request.</p>
        </div>
        <div class="formgrid settings-rules">
          <label>Maximum bookings per day
            <input type="number" name="max_bookings_per_day" min="1" max="50" step="1" inputmode="numeric" required>
            <small class="field-hint">Events allowed on one date before it is full.</small>
          </label>
          <label>Minimum notice (days)
            <input type="number" name="minimum_notice_days" min="1" max="365" step="1" inputmode="numeric" required>
            <small class="field-hint">Earliest lead time before an event date.</small>
          </label>
          <label>Cancellation window (hours)
            <input type="number" name="cancellation_window_hours" min="0" max="720" step="1" inputmode="numeric" required>
            <small class="field-hint">How close to the event date a cancellation is accepted.</small>
          </label>
        </div>
      </section>

      <section class="panel settings-section">
        <div class="settings-head">
          <h2>Business Contact Details</h2>
          <p class="muted">Customers see these on booking confirmations and contact pages.</p>
        </div>
        <div class="formgrid">
          <label>Contact phone
            <input type="tel" name="contact_phone" placeholder="+63 917 000 0000" autocomplete="tel">
          </label>
          <label>Contact email
            <input type="email" name="contact_email" placeholder="hello@jmfoodies.com" autocomplete="email">
          </label>
          <label class="wide">Contact address
            <textarea name="contact_address" rows="2" placeholder="Street, city, province"></textarea>
          </label>
        </div>
      </section>

      <div class="settings-actions">
        <button class="btn" type="submit">Save settings</button>
        <p id="settingsmsg" class="settings-msg" aria-live="polite"></p>
      </div>
    </form>`);

  const keys=['max_bookings_per_day','minimum_notice_days','cancellation_window_hours','contact_phone','contact_email','contact_address'];
  const defaults={max_bookings_per_day:2,minimum_notice_days:3,cancellation_window_hours:24,contact_phone:'',contact_email:'',contact_address:''};
  const {data}=await supabase.from('business_settings').select('value').eq('key','app_settings').maybeSingle();
  const cur=Object.assign({},defaults,data?.value||{});
  keys.forEach(k=>{const el=document.querySelector(`[name="${k}"]`);if(el)el.value=cur[k]??defaults[k];});

  document.querySelector('#settingsform').addEventListener('submit',async e=>{
    e.preventDefault();
    const form=e.target;
    const f=new FormData(form);
    const value={};
    keys.forEach(k=>{const v=String(f.get(k)??'').trim();value[k]=/^\d+$/.test(v)?Number(v):v;});

    const inRange=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    const problem=!inRange(value.max_bookings_per_day,1,50)?'bookings per day (1–50)'
      :!inRange(value.minimum_notice_days,1,365)?'minimum notice (1–365 days)'
      :!inRange(value.cancellation_window_hours,0,720)?'cancellation window (0–720 hours)'
      :'';

    const msg=document.querySelector('#settingsmsg');
    if(problem){
      msg.textContent=`Enter a whole number for ${problem}.`;
      msg.className='settings-msg is-error';
      return;
    }

    const btn=form.querySelector('[type="submit"]');
    const label=btn.textContent;
    btn.disabled=true;
    btn.textContent='Saving…';
    msg.textContent='';
    msg.className='settings-msg';

    const {error}=await supabase.from('business_settings').upsert({key:'app_settings',value,updated_at:new Date().toISOString()},{onConflict:'key'});

    btn.disabled=false;
    btn.textContent=label;
    msg.textContent=error?error.message:'Settings saved. Booking rules and contact details are up to date.';
    msg.className=`settings-msg ${error?'is-error':'is-ok'}`;
  });
}async function adminAvailability() {
  if (!await requireAdmin()) return;

  adminShell(`
    <div class="dashboard-heading">
      <div>
        <p class="eyebrow">JMFoodies · Admin</p>
        <h1>Availability &amp; blocked dates</h1>
        <p class="muted">Block a whole day or a time window so the booking system stops accepting events for it.</p>
      </div>
    </div>

    <div class="avail-grid">
      <section class="panel avail-card">
        <div class="avail-head">
          <h2>Block a date</h2>
          <p class="muted">Leave the times empty to block the whole day.</p>
        </div>
        <form id="availform" class="avail-form">
          <div class="avail-field">
            <span class="field-label" id="availDateLabel">Date</span>
            <button type="button" class="uc-dp-trigger" id="availDateTrigger" aria-expanded="false" aria-labelledby="availDateLabel">
              <span class="uc-dp-value is-empty">Choose a date</span>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/></svg>
            </button>
            <input type="hidden" name="event_date" id="availDate">
          </div>

          <div class="avail-times">
            <div class="avail-field">
              <span class="field-label" id="startLabel">Start <span class="opt">optional</span></span>
              <button type="button" class="uc-dp-trigger" id="startTrigger" aria-expanded="false" aria-labelledby="startLabel">
                <span class="uc-dp-value is-empty">Any time</span>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              </button>
              <input type="hidden" name="start_time" id="startTime">
            </div>
            <div class="avail-field">
              <span class="field-label" id="endLabel">End <span class="opt">optional</span></span>
              <button type="button" class="uc-dp-trigger" id="endTrigger" aria-expanded="false" aria-labelledby="endLabel">
                <span class="uc-dp-value is-empty">Any time</span>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              </button>
              <input type="hidden" name="end_time" id="endTime">
            </div>
          </div>

          <label>Note <span class="opt">optional</span><input type="text" name="note" placeholder="Fully booked, holiday" maxlength="120"></label>

          <label class="checkline">
            <input type="checkbox" name="is_blocked" checked>
            <span>Blocked<small>Refuse bookings for this date or window</small></span>
          </label>

          <p class="avail-error" id="availError" role="alert" hidden></p>
          <button class="btn" type="submit">Add block</button>
        </form>
      </section>

      <section class="panel avail-card">
        <div class="avail-head">
          <h2>Blocked dates</h2>
          <p class="muted">Dates and times the booking system currently refuses.</p>
        </div>
        <div id="availrows">${skeleton('table')}</div>
      </section>
    </div>
  `);

  const pad = n => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const timeLabel = row => {
    const start = formatTime(row.start_time);
    const end = formatTime(row.end_time);
    if (!start && !end) return 'All day';
    if (start && end) return `${start} – ${end}`;
    return start ? `From ${start}` : `Until ${end}`;
  };

  const dateTrigger = document.querySelector('#availDateTrigger');
  const dateInput = document.querySelector('#availDate');
  const dateValue = dateTrigger.querySelector('.uc-dp-value');
  const setDate = iso => {
    dateInput.value = iso || '';
    dateValue.textContent = iso ? formatHuman(iso) : 'Choose a date';
    dateValue.classList.toggle('is-empty', !iso);
  };
  const datePicker = mountDatePicker(dateTrigger, { min: todayISO(), onChange: setDate });

  const errBox = document.querySelector('#availError');
  const showError = message => { errBox.textContent = message || ''; errBox.hidden = !message; };

  const bindTimeField = (triggerSelector, inputSelector, label) => {
    const trigger = document.querySelector(triggerSelector);
    const input = document.querySelector(inputSelector);
    const value = trigger.querySelector('.uc-dp-value');
    return mountTimePicker(trigger, {
      label,
      onChange: iso => {
        input.value = iso;
        value.textContent = iso ? formatTime(iso) : 'Any time';
        value.classList.toggle('is-empty', !iso);
        showError('');
      }
    });
  };
  const startPicker = bindTimeField('#startTrigger', '#startTime', 'Start time');
  const endPicker = bindTimeField('#endTrigger', '#endTime', 'End time');

  async function load() {
    const box = document.querySelector('#availrows');
    const { data, error } = await supabase.from('availability').select('*').order('event_date').order('start_time');
    if (error) { box.innerHTML = `<p class="error-text">${esc(error.message)}</p>`; return; }
    if (!data?.length) { box.innerHTML = '<p class="muted avail-empty">No blocked dates yet.</p>'; return; }
    box.innerHTML = `<div class="tablewrap avail-table"><table aria-label="Blocked dates">
      <thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Note</th><th scope="col" class="avail-col-actions">Actions</th></tr></thead>
      <tbody>${data.map(row => `<tr${row.is_blocked ? '' : ' class="is-inert"'}>
        <td class="avail-date">${esc(formatHuman(row.event_date) || row.event_date)}${row.is_blocked ? '' : '<span class="tag">Not blocking</span>'}</td>
        <td class="avail-time">${esc(timeLabel(row))}</td>
        <td class="avail-note${row.note ? '' : ' is-empty'}">${esc(row.note || '—')}</td>
        <td class="avail-actions"><button class="btn outline btn-sm" type="button" data-del="${esc(row.id)}">Remove</button></td>
      </tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('[data-del]').forEach(button => button.addEventListener('click', async () => {
      const { error: deleteError } = await supabase.from('availability').delete().eq('id', button.dataset.del);
      notify(deleteError?.message || 'Block removed.', Boolean(deleteError));
      if (!deleteError) load();
    }));
  }

  document.querySelector('#availform').addEventListener('submit', async event => {
    event.preventDefault();
    if (!dateInput.value) { showError('Choose a date to block.'); dateTrigger.focus(); return; }
    const form = new FormData(event.target);
    const start = form.get('start_time') || null;
    const end = form.get('end_time') || null;
    if (start && end && end <= start) { showError('End time must be after the start time.'); return; }
    showError('');
    const submit = event.target.querySelector('button[type="submit"]');
    submit.disabled = true;
    const { error } = await supabase.from('availability').insert({
      event_date: form.get('event_date'),
      start_time: start,
      end_time: end,
      note: String(form.get('note') || '').trim() || null,
      is_blocked: form.get('is_blocked') === 'on'
    });
    submit.disabled = false;
    if (error) { showError(error.message); return; }
    notify('Block added.');
    event.target.reset();
    datePicker.setValue('');
    startPicker.setValue('');
    endPicker.setValue('');
    event.target.querySelector('[name="is_blocked"]').checked = true;
    load();
  });

  load();
}

async function doRender(){
  path = location.pathname;
  isAdminPage = path.includes('/admin/');
  page = path.split('/').pop().replace(/\.html$/, '') || 'index';

  const titleMap = { index:'Home', packages:'Packages', booking:'Book an event', 'track-booking':'Track booking', account:'My account', 'my-bookings':'My bookings', notifications:'Notifications', login:'Sign in', register:'Create account', dashboard:'Dashboard', bookings:'Bookings', packages:'Packages', 'food-management':'Food menu', reports:'Reports', payments:'Payments', expenses:'Expenses', settings:'Settings', availability:'Availability', 'cancellation-requests':'Cancellation requests' };
  document.title = `JMFoodies | ${titleMap[page] || (page.charAt(0).toUpperCase()+page.slice(1).replace(/-/g,' '))}`;

  if(isAdminPage){
    await ({
      dashboard: adminDashboard,
      bookings: adminBookings,
      packages: adminPackages,
      'food-management': adminFood,
      reports: adminReports,
      payments: adminPayments,
      expenses: adminExpenses,
      settings: adminSettings,
      availability: adminAvailability,
      'cancellation-requests': adminCancellationRequests
    }[page] || adminDashboard)();
    return;
  }

  await ({
    index:home,
    '':home,
    packages:packagesPage,
    booking:bookingPage,
    'track-booking':trackPage,
    account:accountPage,
    'my-bookings':myBookingsPage,
    notifications:notificationsPage,
    login:()=>authPage(false),
    register:()=>authPage(true)
  }[page]||home)();
}

function renderRoute(){
  const run = () => {
    renderQueue = renderQueue.then(doRender).catch(err => console.error('Route render failed:', err));
    return renderQueue;
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(document.startViewTransition && !reduceMotion) document.startViewTransition(run);
  else run();
}

function navigate(url){
  if(url === location.pathname + location.search + location.hash) return;
  history.pushState({}, '', url);
  window.scrollTo(0, 0);
  renderRoute();
}

document.addEventListener('click', e => {
  if(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if(!link || link.target === '_blank' || link.hasAttribute('download') || link.dataset.noSpa === 'true') return;
  const url = new URL(link.getAttribute('href'), location.href);
  if(url.origin !== location.origin) return;
  if(url.hash && url.pathname === location.pathname && url.search === location.search) return;
  e.preventDefault();
  navigate(url.pathname + url.search + url.hash);
});

document.addEventListener('keydown', e => {
  if(e.key !== 'Escape') return;
  document.querySelector('#sidebar')?.classList.remove('open');
  document.querySelector('#sidebarToggle')?.setAttribute('aria-expanded', 'false');
  const scrim = document.querySelector('#sidebarScrim');
  if(scrim) scrim.hidden = true;
});

window.addEventListener('popstate', () => { window.scrollTo(0, 0); renderRoute(); });

renderRoute();
