// Strona Made4 — zachowanie z makiety v3c: hero z montażu, menu, wejście sekcji, plakat 3D, zgłoszenie.
import { OFFERS, dayFormat, inquiryBody, noon, slotLabel, waLink, waMessage } from './booking.js';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- nawigacja, menu, przyklejone „Umów zajęcia” ---------- */
const nav = $('#nav'), sticky = $('#sticky'), menu = $('#menu');
menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { menu.open = false; }));
addEventListener('scroll', () => nav.classList.toggle('is-solid', scrollY > 40), { passive: true });
nav.classList.toggle('is-solid', scrollY > 40);

/* ---------- hero: montaż z prawdziwych nagrań, rozdziały z podpisem ---------- */
const hero = $('#hero');
if (hero) {
  const video = $('#vid'), media = $('#media');
  const ctrl = $('#ctrl'), ctrlLbl = $('#ctrl-lbl'), bar = $('#bar'), chip = $('#chap');
  const narrowQ = matchMedia('(max-width: 819px), (max-aspect-ratio: 4/5)');
  const base = video.dataset.base;
  const CH = [[0, 'Szkolenie'], [3, 'Z dzieckiem'], [6, 'Coaching w tunelu'], [9, 'Wysoko w tunelu'], [12, 'Przed lotem'], [14.5, 'Zawody FS']];
  const LEN = 22;
  const fills = CH.map(([at], i) => {
    const end = i + 1 < CH.length ? CH[i + 1][0] : LEN;
    const seg = document.createElement('span'); seg.style.setProperty('--w', end - at);
    const f = document.createElement('i'); seg.append(f); bar.append(seg);
    return { at, end, f };
  });
  let mode = '', shown = -1, raf = 0;

  // Osobny kadr na komputer i telefon; przy obrocie ekranu ten sam moment filmu.
  const pick = () => {
    const m = narrowQ.matches ? 'mobile' : 'desktop';
    if (m === mode) return;
    mode = m;
    const t = video.currentTime || 0;
    video.poster = `${base}img/poster_${m}.jpg`;
    video.src = `${base}video/hero_${m}.mp4`;
    video.preload = 'auto';
    video.addEventListener('loadedmetadata', () => { try { video.currentTime = t % (video.duration || LEN); } catch { /* bez przewinięcia */ } }, { once: true });
    if (ctrl.getAttribute('aria-pressed') === 'true') video.play().catch(() => setPlaying(false));
  };
  const sync = () => {
    const t = video.currentTime || 0;
    let cur = 0;
    CH.forEach(([at], i) => { if (t >= at) cur = i; });
    if (cur !== shown) {
      shown = cur;
      if (still) chip.textContent = CH[cur][1];
      else { chip.classList.add('is-swap'); setTimeout(() => { chip.textContent = CH[cur][1]; chip.classList.remove('is-swap'); }, 180); }
    }
    for (const s of fills) s.f.style.setProperty('--f', Math.min(1, Math.max(0, (t - s.at) / (s.end - s.at))).toFixed(4));
  };
  const loop = () => { sync(); raf = requestAnimationFrame(loop); };
  const setPlaying = (on) => {
    ctrl.setAttribute('aria-pressed', String(on));
    ctrl.setAttribute('aria-label', on ? 'Zatrzymaj wideo' : 'Odtwórz wideo');
    ctrlLbl.textContent = on ? 'Pauza' : 'Odtwórz';
  };
  ctrl.addEventListener('click', () => {
    if (video.paused) video.play().then(() => setPlaying(true)).catch(() => {});
    else { video.pause(); setPlaying(false); }
  });
  video.addEventListener('play', () => { if (!raf) loop(); });
  video.addEventListener('pause', () => { cancelAnimationFrame(raf); raf = 0; sync(); });
  if (still) setPlaying(false);  // przy „mniej ruchu” wideo czeka na kliknięcie
  pick();
  narrowQ.addEventListener('change', pick);

  new IntersectionObserver(([e]) => {
    sticky.classList.toggle('is-on', !e.isIntersecting);
    if (ctrl.getAttribute('aria-pressed') !== 'true') return;
    if (e.isIntersecting) video.play().catch(() => {}); else video.pause();
  }, { threshold: 0.05 }).observe(hero);
  const zoom = () => {
    if (still) return;
    const r = hero.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
    media.style.transform = k ? `translate3d(0, ${(k * 12).toFixed(1)}%, 0) scale(${(1 + k * 0.08).toFixed(4)})` : '';
  };
  addEventListener('scroll', zoom, { passive: true });
  zoom(); sync();
} else {
  sticky.classList.add('is-on');  // podstrony nie mają hero — przycisk od razu na telefonie
}

/* ---------- zobacz w 3D: nazwa podmienia kadr z playera ---------- */
const img = $('#pose-img'), kind = $('#pose-kind'), link = $('#pose-link');
if (img) {
  const poses = [...document.querySelectorAll('.pose')];
  // Na telefonie nazwy są już nad ekranem, gdy widać kadr, więc podpis mówi, który to rekord.
  const touch = !matchMedia('(hover: hover)').matches;
  const frame = (a) => { img.src = a.dataset.img; link.href = a.href; kind.textContent = touch ? a.textContent : a.dataset.kind; };
  if (touch) kind.textContent = $('.pose.is-on').textContent;
  const show = (a) => {
    if (a.classList.contains('is-on')) return;
    poses.forEach((p) => p.classList.toggle('is-on', p === a));
    if (!a.dataset.img) return;  // bez okładki zostaje poprzedni kadr z podpisem i linkiem
    if (still) { frame(a); return; }
    img.classList.add('is-swap');
    setTimeout(() => { frame(a); img.classList.remove('is-swap'); }, 200);
  };
  poses.forEach((a) => { a.addEventListener('pointerenter', () => show(a)); a.addEventListener('focus', () => show(a)); });

  // Telefon nie ma najechania: póki kadr jest na ekranie, nazwy z okładką zmieniają się same (decyzja 14).
  const auto = poses.filter((a) => a.dataset.img);
  if (!still && auto.length > 1 && touch) {
    let timer = 0;
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (!e.isIntersecting) return;
      auto.forEach((a) => { new Image().src = a.dataset.img; });  // bez mignięcia przy pierwszym obrocie
      timer = setInterval(() => show(auto[(auto.indexOf($('.pose.is-on')) + 1) % auto.length]), 2600);
    }, { threshold: 0.4 }).observe(img);
  }
}

/* ---------- wejście części sekcji: nagłówek, tekst, obraz po kolei ---------- */
const rise = [...document.querySelectorAll('.rise')];
rise.forEach((el) => { const sib = [...el.parentElement.children].filter((c) => c.classList.contains('rise')); el.style.setProperty('--i', sib.indexOf(el)); });
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
rise.forEach((el) => io.observe(el));

/* ---------- zgłoszenie: wolne terminy FlySpot, oferta z kafla, wiadomość WhatsApp ---------- */
const form = $('#form');
if (form) {
  const days = $('#days'), slots = $('#slots'), picked = $('#picked');
  const params = new URLSearchParams(location.search);
  const state = { slot: null, offer: OFFERS[params.get('oferta')] ? params.get('oferta') : '' };

  // Tekst przez DOM, nie innerHTML: nazwa wydarzenia przychodzi z cudzego API.
  const button = (main, small, onClick, smallFirst = false) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    const parts = [document.createTextNode(main)];
    if (small) { const el = document.createElement('small'); el.textContent = small; parts[smallFirst ? 'unshift' : 'push'](el); }
    b.append(...parts);
    b.addEventListener('click', onClick);
    return b;
  };
  const press = (box, btn) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  const renderPicked = () => {
    const items = [state.offer && ['Oferta', OFFERS[state.offer]], ['Termin', state.slot ? state.slot.label : 'dowolny']];
    picked.replaceChildren(...items.filter(Boolean).map(([name, value]) => {
      const span = document.createElement('span'), b = document.createElement('b');
      b.textContent = value;
      span.append(`${name}: `, b);
      return span;
    }));
  };
  const get = async (url) => {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.json();
  };
  // FlySpot nie odpowiada albo zmienił format: kalendarz znika, zostaje wpisany termin.
  const fallback = () => {
    days.hidden = true; slots.hidden = true;
    $('#cal-err').hidden = false; $('#pref').hidden = false;
    state.slot = null; renderPicked();
  };

  const showSlots = async (date) => {
    slots.replaceChildren();
    try {
      const list = await get(`/api/availability/slots/?date=${date}`);
      if (!list.length) {
        const p = document.createElement('p');
        p.className = 'slots__empty'; p.textContent = 'Brak wolnych godzin tego dnia.';
        slots.append(p);
        return;
      }
      for (const s of list) {
        const badge = s.event || (s.almostFull ? 'ostatnie miejsca' : '');
        const b = button(s.from, badge, () => {
          press(slots, b);
          state.slot = { date, from: s.from, label: slotLabel(date, s.from) };
          renderPicked();
        });
        slots.append(b);
      }
    } catch { fallback(); }
  };

  const loadDays = async () => {
    try {
      // Okno 14 dni liczy serwer (D9).
      for (const d of await get('/api/availability/days/')) {
        const [weekday, rest] = dayFormat.format(noon(d.date)).split(', ');
        const b = button(rest.split(' ')[0], weekday, () => { press(days, b); showSlots(d.date); }, true);
        b.disabled = !d.available;
        b.setAttribute('aria-label', `${weekday} ${rest}`);
        days.append(b);
      }
    } catch { fallback(); }
  };

  document.querySelectorAll('[data-oferta]').forEach((a) => a.addEventListener('click', () => { state.offer = a.dataset.oferta; renderPicked(); }));
  renderPicked();
  loadDays();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const err = $('#err');
    if (!f.name.trim() || !f.phone.trim()) {
      err.textContent = 'Podaj imię i telefon, żebym mógł oddzwonić albo odpisać.';
      err.hidden = false;
      (f.name.trim() ? $('#f-phone') : $('#f-name')).focus();
      return;
    }
    err.hidden = true;
    const slot = state.slot ? state.slot.label : f.preferred?.trim();
    const text = waMessage({ ...f, offer: state.offer, slot });
    $('#preview-text').textContent = text;
    $('#wa').href = waLink(text);
    $('#preview').hidden = false;
    // Zapis w tle: WhatsApp jest kanałem głównym, błąd zapisu niczego tu nie blokuje.
    // Ten sam formularz kliknięty drugi raz nie robi drugiego zgłoszenia.
    const body = JSON.stringify(inquiryBody({ ...f, offer: state.offer }, state.slot, location.search, document.referrer));
    if (body === state.sent) return;
    state.sent = body;
    fetch('/api/inquiries/', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true })
      .catch(() => {});
  });
}
