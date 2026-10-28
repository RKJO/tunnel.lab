import { useEffect, useRef, useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { TUNNEL_PARTS } from '../scene/TunnelScenery.jsx';
import { AVATARS, VIEWER_TUNNEL_AVATARS } from '../scene/avatars.js';

/**
 * Publiczny player z tematem (makieta 25.10, https://claude.ai/artifact/QtmyzbzYmDdQV5JthkxreW):
 * zamiast listwy studia, osi waypointów i biblioteki. Na telefonie wszystko leży na scenie — na
 * górze powrót, nazwa i „Umów”, na dole jeden pasek; lista tematu i „Widok” wyskakują nad nim.
 * Od 721 px te same sekcje stoją w panelu (CSS `.app--viewer`): w poziomie po prawej, w pionie
 * pod sceną. Wiatru tu nie ma — ustawia go admin (`PlayerSettings`).
 */
const SCENERY = [
  { key: 'wood', label: 'Tunel', patch: { kind: 'tunnel', hall: 'wood' } },
  { key: 'sky', label: 'Niebo', patch: { kind: 'sky' } },
];
// Przekrój nie jest scenerią widza, tylko osobnym widokiem „Jak działa tunel” (właściciel 28.10, wariant A).
const SECTION = { kind: 'tunnel', hall: 'section' };

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Seg({ label, options, value, onPick }) {
  return (
    <div className="viewer__row">
      <span>{label}</span>
      <div className="viewer__seg" role="group" aria-label={label}>
        {options.map(([key, text]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Suwak i czas w refach, nie w stanie — jak `TrackTimeline`: 60 Hz re-renderu szkoda. */
function Scrub({ player, start, duration }) {
  const range = useRef();
  const time = useRef();
  // Tylko w trakcie przeciągania suwak nie idzie za odtwarzaniem — fokus zostaje na nim i po puszczeniu.
  const dragging = useRef(false);
  useEffect(() => {
    let id;
    const tick = () => {
      const t = Math.min(Math.max(player.time.current - start, 0), duration);
      if (range.current && !dragging.current) range.current.value = t;
      if (time.current) time.current.textContent = mmss(t);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player, start, duration]);
  return (
    <>
      <input
        ref={range}
        className="viewer__scrub"
        type="range"
        min={0}
        max={duration}
        step={0.01}
        defaultValue={0}
        aria-label="Czas"
        onPointerDown={() => (dragging.current = true)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onChange={(e) => player.seek(start + Number(e.target.value))}
      />
      <span className="viewer__time">
        <span ref={time}>0:00</span> / {mmss(duration)}
      </span>
    </>
  );
}

export function ViewerShell({
  title,
  subtitle,
  backUrl,
  bookingUrl,
  items,
  player,
  start = 0,
  duration = 0,
  view,
  onViewChange,
  scenery,
  onSceneryChange,
  showShell,
  onShellToggle,
  showCompetition,
  onCompetitionToggle,
  showPath,
  onPathToggle,
  avatar,
  onAvatarChange,
  tunnelPart = 0,
  onTunnelPartPick,
}) {
  // Telefon: naraz otwarta najwyżej jedna z dwóch sekcji. Od 721 px CSS pokazuje obie zawsze.
  const [open, setOpen] = useState(null);
  const toggle = (what) => setOpen((o) => (o === what ? null : what));
  const sky = scenery.kind === 'sky';
  const explain = !sky && scenery.hall === 'section';
  const leave = () => onSceneryChange(SCENERY[0].patch);
  const index = items.findIndex((i) => i.active);
  const views = Object.entries(VIEWS).map(([k, v]) => [k, v.label]);
  const judgeViews = Object.entries(JUDGE_VIEWS).map(([k, v]) => [k, v.label]);
  // Szyba i Linie są przy komorze, więc nie w Niebie; Tor tylko przy Torze — sama Pozycja nie ma linii lotu.
  const layers = [
    !sky && ['Szyba', showShell, onShellToggle],
    !sky && ['Linie', showCompetition, onCompetitionToggle],
    duration > 0 && ['Tor', showPath, onPathToggle],
  ].filter(Boolean);

  useEffect(() => {
    if (!open) return undefined;
    const onEsc = (e) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open]);

  const back = (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
  // Nagłówek strony dla czytnika ekranu; CSS pokazuje naraz tylko jedną z dwóch kopii (pasek albo panel).
  const head = (
    <div className="viewer__title">
      <h1>{explain ? 'Jak działa tunel' : title}</h1>
      <span>{explain ? 'Przekrój · obieg powietrza' : subtitle}</span>
    </div>
  );

  return (
    <>
      <header className="viewer__top">
        {explain ? (
          <button type="button" className="viewer__icon" onClick={leave} aria-label="Wróć do lotu">
            <span>{back}</span>
          </button>
        ) : (
          <a className="viewer__icon" href={backUrl} aria-label="Wróć do biblioteki">
            <span>{back}</span>
          </a>
        )}
        {head}
        <a className="viewer__book" href={bookingUrl}>
          Umów<span className="viewer__long">{'\u00a0'}zajęcia</span>
        </a>
      </header>

      {/* Sama Pozycja (bez osi czasu): pasek kurczy się do przycisków; na tablecie znika, bo panel ma wszystko. */}
      <div className={duration > 0 ? 'viewer__dock' : 'viewer__dock viewer__dock--short'}>
        {duration > 0 && (
          <>
            <button type="button" className="viewer__icon viewer__icon--light" onClick={player.toggle} aria-label={player.playing ? 'Pauza' : 'Odtwórz'}>
              {/* SVG, nie glif: „▶” iOS potrafi narysować jako kolorowe emoji. */}
              <span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d={player.playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4v16l13-8z'} />
                </svg>
              </span>
            </button>
            <Scrub player={player} start={start} duration={duration} />
          </>
        )}
        <span className="viewer__gap" />
        {explain ? (
          <button type="button" className="viewer__pill" aria-expanded={open === 'topic'} aria-controls="viewer-topic" onClick={() => toggle('topic')}>
            Obieg <small>{tunnelPart + 1}/{TUNNEL_PARTS.length}</small>
          </button>
        ) : (
          items.length > 1 && (
            <button type="button" className="viewer__pill" aria-expanded={open === 'topic'} aria-controls="viewer-topic" onClick={() => toggle('topic')}>
              Tory <small>{index + 1}/{items.length}</small>
            </button>
          )
        )}
        {!explain && (
          <button
            type="button"
            className="viewer__icon viewer__toggle"
            aria-expanded={open === 'view'}
            aria-controls="viewer-view"
            aria-label="Widok: kamera, sceneria, warstwy, awatar"
            onClick={() => toggle('view')}
          >
            <span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
            </span>
          </button>
        )}
      </div>

      <aside className="viewer__panel" data-open={open ?? ''}>
        <div className="viewer__panelhead">
          {explain ? (
            <button type="button" className="viewer__back" onClick={leave}>
              {back}Wróć do lotu
            </button>
          ) : (
            <a className="viewer__back" href={backUrl}>
              {back}Biblioteka
            </a>
          )}
          {head}
          <a className="viewer__book" href={bookingUrl}>
            Umów zajęcia
          </a>
        </div>
        {explain && (
          <section id="viewer-topic" className="viewer__topic" aria-label="Obieg powietrza">
            <p className="viewer__h">Obieg powietrza</p>
            {TUNNEL_PARTS.map(({ name, text }, i) => (
              <button
                key={name}
                type="button"
                className="viewer__item viewer__item--part"
                aria-current={i === tunnelPart || undefined}
                onClick={() => onTunnelPartPick(i)}
              >
                <span className="viewer__num">{i + 1}</span>
                <span>
                  {name}
                  <small>{text}</small>
                </span>
              </button>
            ))}
          </section>
        )}
        {!explain && items.length > 1 && (
          <section id="viewer-topic" className="viewer__topic" aria-label="Pozycja i jej tory">
            <p className="viewer__h">Pozycja i jej tory</p>
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="viewer__item"
                aria-current={item.active || undefined}
                onClick={() => {
                  item.onPick();
                  setOpen(null);
                }}
              >
                <span className="viewer__dot" />
                {item.name}
                {item.note && <small> {item.note}</small>}
              </button>
            ))}
          </section>
        )}
        {!explain && (
          <section id="viewer-view" className="viewer__view" aria-label="Widok">
            <p className="viewer__h">Widok</p>
            {/* Tematami (właściciel 28.10): kamera z ujęciami sędziów, sceneria z warstwami, awatar.
                Sędziowie są przy komorze — w Niebie jej nie ma, a awatar jest tam zawsze Skydiver. */}
            <div className="viewer__group">
              <Seg label="Kamera" options={views} value={view} onPick={onViewChange} />
              {!sky && <Seg label="Sędzia" options={judgeViews} value={view} onPick={onViewChange} />}
            </div>
            <div className="viewer__group">
              <Seg
                label="Sceneria"
                options={SCENERY.map((s) => [s.key, s.label])}
                value={sky ? 'sky' : 'wood'}
                onPick={(key) => onSceneryChange(SCENERY.find((s) => s.key === key).patch)}
              />
              {layers.length > 0 && (
                <div className="viewer__row">
                  <span>Warstwy</span>
                  {/* Przełączniki, nie wybór jednego z wielu: kropka przy każdym mówi, czy warstwa jest włączona. */}
                  <div className="viewer__seg viewer__seg--multi" role="group" aria-label="Warstwy">
                    {layers.map(([label, on, onToggle]) => (
                      <button key={label} type="button" aria-pressed={on} onClick={onToggle}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {!sky && (
              <div className="viewer__group">
                <Seg
                  label="Awatar"
                  options={VIEWER_TUNNEL_AVATARS.map((key) => [key, AVATARS[key].label])}
                  value={avatar}
                  onPick={onAvatarChange}
                />
              </div>
            )}
            <div className="viewer__group">
              <button
                type="button"
                className="viewer__item viewer__explain"
                onClick={() => {
                  // Ujęcia sędziów nie obejmują przekroju — „Swobodna” pokazuje cały tunel.
                  if (JUDGE_VIEWS[view]) onViewChange('free');
                  onSceneryChange(SECTION);
                  setOpen(null);
                }}
              >
                Jak działa tunel <small>przekrój z opisem</small>
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </section>
        )}
      </aside>
    </>
  );
}
