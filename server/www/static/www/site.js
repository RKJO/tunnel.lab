// Strona Made4 — zachowanie z makiety v3c: hero z trzech filmów, menu, wejście sekcji, karuzela 3D, zgłoszenie.
// `?v=` moves with booking.js: a cached old file would not have the English exports.
import { OFFERS, OFFERS_EN, dayFormat, dayFormatEn, inquiryBody, likesLabel, noon, slotLabel, waLink, waMessage } from './booking.js?v=en1';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lang = document.documentElement.lang;
const tr = (pl, en) => (lang === 'en' ? en : pl);

/* ---------- nawigacja, menu, przyklejone „Umów zajęcia” ---------- */
const nav = $('#nav'), sticky = $('#sticky'), menu = $('#menu');
menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { menu.open = false; }));
addEventListener('scroll', () => nav.classList.toggle('is-solid', scrollY > 40), { passive: true });
nav.classList.toggle('is-solid', scrollY > 40);

/* ---------- hero: trzy filmy po kolei; na komputerze kursor wybiera film ---------- */
const hero = $('#hero');
if (hero) {
  const media = $('#media'), ctrl = $('#ctrl'), ctrlLbl = $('#ctrl-lbl');
  const panes = [...media.children], vids = panes.map((p) => p.querySelector('video'));
  const fills = [...hero.querySelectorAll('.bar i')];
  // Ten sam warunek co w site.css: jedno okno, filmy jeden po drugim; poza nim trzy kolumny.
  const narrowQ = matchMedia('(max-width: 819px), (max-aspect-ratio: 4/5)');
  let cur = 0, hovered = -1, seen = false, raf = 0, hoverTimer = 0;

  const on = () => ctrl.getAttribute('aria-pressed') === 'true';
  const setPlaying = (yes) => {
    ctrl.setAttribute('aria-pressed', String(yes));
    ctrl.setAttribute('aria-label', yes ? tr('Zatrzymaj filmy', 'Pause videos') : tr('Odtwórz filmy', 'Play videos'));
    ctrlLbl.textContent = yes ? tr('Pauza', 'Pause') : tr('Odtwórz', 'Play');
  };
  const load = (v) => { if (!v.src) v.src = v.dataset.src; };  // film pobiera się dopiero, gdy jest potrzebny
  const run = () => {
    const v = vids[cur];
    if (!on() || !seen || document.hidden) { v.pause(); return; }
    load(v);
    // Odmowa (np. iPhone w trybie oszczędzania baterii): stan pauzy, plakaty i „Odtwórz”. AbortError to nasza pauza.
    v.play().catch((e) => e.name === 'AbortError' || setPlaying(false));
  };
  const sync = () => fills.forEach((f, i) => {
    const v = vids[i];
    f.style.setProperty('--f', i === cur && v.duration ? (v.currentTime / v.duration).toFixed(4) : 0);
  });
  // Pasek chodzi, dopóki gra bieżący film; po pauzie, końcu filmu albo odmowie play() pętla gaśnie sama.
  const loop = () => { sync(); raf = vids[cur].paused ? 0 : requestAnimationFrame(loop); };
  // Przejście na film i: poprzedni stoi na ostatniej klatce, aż nowy go przykryje (CSS), potem wraca na pierwszą = plakat.
  const start = (i) => {
    const prev = cur;
    cur = i;
    panes.forEach((p, k) => p.classList.toggle('is-on', k === i));
    if (prev !== i) {
      vids[prev].pause();
      setTimeout(() => { if (cur !== prev) vids[prev].currentTime = 0; }, 500);
    }
    vids[i].currentTime = 0;
    sync();
    run();
  };

  vids.forEach((v, i) => {
    // Koniec filmu: następny w kolejce, a film pod kursorem gra od nowa.
    v.addEventListener('ended', () => { if (i === cur) start(hovered === i ? i : (i + 1) % vids.length); });
    // Następny dociąga się w połowie bieżącego, żeby ruszył bez czekania.
    v.addEventListener('timeupdate', () => { if (i === cur && v.currentTime > v.duration / 2) load(vids[(i + 1) % vids.length]); });
    v.addEventListener('play', () => { if (!raf) loop(); });
  });
  panes.forEach((p, i) => {
    // Kolumny: kursor zatrzymany na 250 ms nad kolumną puszcza jej film (dotyk tego nie zna, więc tylko mysz).
    p.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || narrowQ.matches || !on()) return;
      hovered = i;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => { if (cur !== i && on()) start(i); }, 250);
    });
    p.addEventListener('pointerleave', () => { clearTimeout(hoverTimer); hovered = -1; });
    // Klawiatura: fokus na podpisie kolumny działa jak kursor.
    p.addEventListener('focusin', () => { if (narrowQ.matches || !on()) return; hovered = i; if (cur !== i) start(i); });
    p.addEventListener('focusout', () => { hovered = -1; });
    // Kliknięcie lub stuknięcie w kolumnę (poza podpisem) puszcza jej film, także po pauzie.
    p.addEventListener('click', (e) => {
      if (e.target.closest('a') || narrowQ.matches) return;
      setPlaying(true);
      if (cur !== i) start(i); else run();
    });
  });
  ctrl.addEventListener('click', () => { setPlaying(!on()); run(); });
  if (still) setPlaying(false);  // przy „mniej ruchu” filmy czekają na kliknięcie

  new IntersectionObserver(([e]) => {
    sticky.classList.toggle('is-on', !e.isIntersecting);
    seen = e.isIntersecting;
    run();
  }, { threshold: 0.05 }).observe(hero);
  document.addEventListener('visibilitychange', run);  // karta w tle: pauza, bez przeskoku kolejki
  const zoom = () => {
    if (still) return;
    const r = hero.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
    media.style.transform = k ? `translate3d(0, ${(k * 12).toFixed(1)}%, 0) scale(${(1 + k * 0.08).toFixed(4)})` : '';
  };
  addEventListener('scroll', zoom, { passive: true });
  zoom();
} else {
  sticky?.classList.add('is-on');  // podstrony nie mają hero — przycisk od razu na telefonie; strony vouchera nie mają paska
}

/* ---------- zobacz w 3D: karuzela na natywnym przewijaniu, strzałki i kropki tylko dopinają sterowanie ---------- */
const track = $('#track');
if (track) {
  const cards = [...track.children], dots = $('#dots');
  const [prev, next] = document.querySelectorAll('.round');
  const step = () => cards[1].offsetLeft - cards[0].offsetLeft;  // karta + odstęp
  const at = () => Math.round(track.scrollLeft / step());
  const to = (i) => track.scrollTo({ left: i * step(), behavior: still ? 'auto' : 'smooth' });
  const buttons = cards.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', tr(`Karta ${i + 1} z ${cards.length}`, `Card ${i + 1} of ${cards.length}`));
    b.addEventListener('click', () => to(i));
    return b;
  });
  dots.append(...buttons);
  // Na końcu przewijania ostatnia karta nie dochodzi do lewej krawędzi, więc kropkę wyznacza koniec, nie `at()`.
  const sync = () => {
    // Wszystkie karty mieszczą się na ekranie: strzałki nie mają czego przewijać.
    prev.hidden = next.hidden = track.scrollWidth <= track.clientWidth + 2;
    const atEnd = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
    const cur = atEnd ? cards.length - 1 : at();
    const atStart = track.scrollLeft <= 2, had = document.activeElement;
    prev.disabled = atStart;
    next.disabled = atEnd;
    // Wyłączony przycisk gubi fokus klawiatury, więc oddaj go drugiej strzałce.
    if (had === next && atEnd) prev.focus();
    else if (had === prev && atStart) next.focus();
    buttons.forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  };
  prev.addEventListener('click', () => to(at() - 1));
  next.addEventListener('click', () => to(at() + 1));
  track.addEventListener('scroll', sync, { passive: true });
  addEventListener('resize', sync);
  sync();
}

/* ---------- Czarny przy bibliotece: wchodzi raz, potem co kilka sekund pokazuje karty i macha ----------
   Film ma kolor w górnej połowie i maskę w dolnej (przezroczystość działa też w Safari), skleja je kanwa WebGL.
   Bez WebGL, przy „mniej ruchu” albo gdy telefon nie pozwoli odtworzyć: sam stojący Czarny z obrazka. */
const flyer = $('#flyer');
if (flyer && track) {
  const d = flyer.dataset, W = +d.w, H = +d.h, BODY = +d.body, [FX, FY] = d.feet.split(',').map(Number);
  const section = flyer.closest('section'), lib = $('.card--lib'), head = $('#threed-h');
  const phone = matchMedia('(max-width: 720px)');
  // Stopy tuż pod prawą krawędzią czerwonej karty, wzrost 0,9 karty (makieta 2026-10-27); telefon: obok nagłówka.
  const place = () => {
    const s = section.getBoundingClientRect();
    let fx, fy, body;
    if (phone.matches) {
      fx = s.width - 72; fy = head.getBoundingClientRect().bottom - s.top - 8; body = 140;  // buty i cień nad opisem
      flyer.style.opacity = '';
    } else {
      const c = lib.getBoundingClientRect();
      body = c.height * 0.915;
      // na laptopie karta kończy się przy krawędzi ekranu: wtedy staje bardziej przed nią, cały w kadrze
      fx = Math.min(c.right - s.left + c.height * 0.055, s.width - body * 0.24); fy = c.bottom - s.top + c.height * 0.09;
      flyer.style.opacity = c.left >= s.left - 1 && c.right <= s.right + 1 ? '' : '0';  // karta za krawędzią karuzeli
    }
    const k = body / BODY;
    flyer.style.width = `${W * k}px`; flyer.style.height = `${H * k}px`;
    flyer.style.transform = `translate(${fx - FX * k}px, ${fy - FY * k}px)`;
  };
  const poster = () => { flyer.replaceChildren(Object.assign(new Image(W, H), { src: d.poster, alt: '', loading: 'lazy' })); flyer.hidden = false; };
  track.addEventListener('scroll', place, { passive: true });
  new ResizeObserver(place).observe(section);  // też gdy dojdą fonty i nagłówek zmieni wysokość

  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const gl = !still && canvas.getContext('webgl');
  if (!gl) poster();
  else {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main() { v = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, 'precision mediump float; uniform sampler2D t; varying vec2 v; void main() { float a = texture2D(t, vec2(v.x, .5 + v.y * .5)).r; gl_FragColor = vec4(min(texture2D(t, vec2(v.x, v.y * .5)).rgb, vec3(a)), a); }'));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
    flyer.append(canvas, video);
    const draw = () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    let raf = 0, loops = 0;
    const frame = () => { draw(); raf = video.paused || video.ended ? 0 : requestAnimationFrame(frame); };
    video.addEventListener('playing', () => { flyer.hidden = false; if (!raf) frame(); });
    // Po trzech pętlach zostaje stojący Czarny (ostatnia klatka) — ruch nie trwa bez końca.
    video.addEventListener('ended', () => { draw(); if (++loops < 3) { video.currentTime = +d.loop; video.play().catch(() => {}); } });
    // Filmu nie da się pokazać: koniec ruchu jak po trzech pętlach (odłączonego filmu nic już nie odtwarza)
    // i stojący Czarny z obrazka.
    const stop = () => { loops = 3; video.pause(); poster(); };
    // Odmowa odtworzenia, np. iPhone w trybie oszczędzania baterii. AbortError to tylko nasza pauza, gdy ktoś przewinie
    // dalej, zanim film się wczyta — film zagra przy powrocie.
    const play = () => video.play().catch((e) => e.name === 'AbortError' || stop());
    video.addEventListener('error', stop);  // film się nie wczytał
    canvas.addEventListener('webglcontextlost', stop);  // np. telefon po uśpieniu: pusta kanwa zostałaby do przeładowania
    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) { video.pause(); return; }
      if (!video.src) video.src = d.src;  // film ładuje się dopiero przy sekcji
      if (loops < 3) play();
    }, { threshold: 0.3 }).observe(section);
  }
}

/* ---------- polubienia kart: licznik na serwerze, „co polubiłem” tylko w tej przeglądarce ---------- */
const LIKES = 'm4-likes';
// Pamięć przeglądarki bywa zablokowana (tryb prywatny): wtedy polubienia działają do końca wizyty.
const stored = () => { try { return new Set(JSON.parse(localStorage.getItem(LIKES)) ?? []); } catch { return null; } };
const mine = stored() ?? new Set();
// Zapis czyta pamięć od nowa: druga karta przeglądarki mogła w tym czasie polubić coś innego.
const remember = (id, on) => {
  const all = stored() ?? new Set();
  for (const set of [mine, all]) { if (on) set.add(id); else set.delete(id); }
  try { localStorage.setItem(LIKES, JSON.stringify([...all])); } catch { /* bez pamięci też działa */ }
};
document.querySelectorAll('[data-like]').forEach((btn) => {
  const id = btn.dataset.like, num = btn.querySelector('span');
  let count = Number(btn.dataset.count), busy = false;
  const paint = () => {
    btn.setAttribute('aria-pressed', String(mine.has(id)));
    btn.setAttribute('aria-label', `${tr('Lubię to', 'Like')}, ${likesLabel(count, lang)}`);
    num.textContent = count ? count.toLocaleString(tr('pl-PL', 'en-GB')) : '';
  };
  const set = (on) => { remember(id, on); count = Math.max(0, count + (on ? 1 : -1)); paint(); };
  btn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const on = !mine.has(id);
    set(on);  // od razu, bez czekania na serwer; odmowa albo brak sieci cofa
    const res = await fetch('/api/likes/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target: id, liked: on }) }).catch(() => null);
    if (res?.ok) {
      // Serwer już policzył: nieczytelna odpowiedź zostawia licznik z kliknięcia.
      const data = await res.json().catch(() => null);
      if (data) { count = data.count; paint(); }
    } else set(!on);
    busy = false;
  });
  paint(); btn.hidden = false;
});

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
    const offers = lang === 'en' ? OFFERS_EN : OFFERS;
    const items = [state.offer && [tr('Oferta', 'Session'), offers[state.offer]], [tr('Termin', 'Time'), state.slot ? state.slot.label : tr('dowolny', 'any')]];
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
        p.className = 'slots__empty'; p.textContent = tr('Brak wolnych godzin tego dnia.', 'No free hours that day.');
        slots.append(p);
        return;
      }
      for (const s of list) {
        const badge = s.event || (s.almostFull ? tr('ostatnie miejsca', 'last places') : '');
        const b = button(s.from, badge, () => {
          press(slots, b);
          state.slot = { date, from: s.from, label: slotLabel(date, s.from, lang) };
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
        // en-GB may or may not put a comma after the weekday, depending on the browser.
        const [weekday, rest] = lang === 'en'
          ? dayFormatEn.format(noon(d.date)).replace(',', '').split(/ (.*)/)
          : dayFormat.format(noon(d.date)).split(', ');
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
      err.textContent = tr('Podaj imię i telefon, żebym mógł oddzwonić albo odpisać.', 'Add your name and phone number so that I can call or write back.');
      err.hidden = false;
      (f.name.trim() ? $('#f-phone') : $('#f-name')).focus();
      return;
    }
    err.hidden = true;
    const slot = state.slot ? state.slot.label : f.preferred?.trim();
    const text = waMessage({ ...f, offer: state.offer, slot, lang });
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
