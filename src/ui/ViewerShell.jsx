import { useEffect, useRef, useState } from 'react';
import { VIEWS, JUDGE_VIEWS } from '../scene/CameraRig.jsx';
import { TUNNEL_PARTS } from '../scene/TunnelScenery.jsx';
import { AVATARS, VIEWER_TUNNEL_AVATARS } from '../scene/avatars.js';
import { HALLS, LIGHT_MAX, LIGHT_MIN } from '../scene/sky.js';
import { NARROWEST } from '../anim/reference.js';
import { Crossings } from './TrackTab.jsx';
import { ViewerIcon as Icon } from './ViewerIcon.jsx';
import { NotesPanel } from './NotesPanel.jsx';
import { ReelsPanel } from './ReelsPanel.jsx';
import { DrawInfo, DrawPins, DrawRail, DrawSteps } from './DrawTools.jsx';
import { SideLights } from './SideLights.jsx';
import { lang, t } from '../i18n.js';
import { otherLanguageQuery } from './deepLink.js';
import blackFace from './faces/tunnel-black.jpg';
import redFace from './faces/tunnel-red.jpg';
import mannequinFace from './faces/mannequin.jpg';

/**
 * Publiczny player (makieta 25.12, https://claude.ai/artifact/KneYfaDKuUs9Lgmq2YjEJY): scena na całe
 * okno, na niej pasek ikon — na telefonie na dole, na większych ekranach z prawej. Ikona otwiera jeden niski rząd
 * opcji swojego tematu, a wybór go nie zamyka, więc widz porównuje, patrząc na flyera. Wiatru tu nie ma —
 * ustawia go admin (`PlayerSettings`).
 *
 * `library` = Lab na telefonie (właściciel 28.12): ta sama nakładka zamiast listwy i panelu playera. Pasek ma
 * wtedy „Bibliotekę” (arkusz `ControlPanel`), „Śledź”, „Przekrój”, „Chmury” i tempo, a nie ma „Umów zajęcia” i języka.
 */
const TUNNEL = { kind: 'tunnel', hall: 'lobby' };
/** Sale wokół komory w rzędzie „Sceneria”; Przekrój ma własny przycisk, bo to objaśnienie, a nie miejsce lotu. */
const ROOMS = Object.entries(HALLS).filter(([key]) => key !== 'section');
// Przekrój nie jest scenerią widza, tylko osobnym widokiem „Jak działa tunel” (właściciel 28.10, wariant A).
const SECTION = { kind: 'tunnel', hall: 'section' };
const SPEEDS = [1, 0.5, 0.25];
const FACES = { 'tunnel-black': blackFace, 'tunnel-red': redFace, mannequin: mannequinFace };

// Ocena w przeglądzie (`src/data/review.js`): pełna nazwa dla czytnika i krótka na przycisku.
const REVIEW_NOW = { todo: 'do przejrzenia', fix: 'do poprawy', approved: 'zatwierdzone', public: 'na stronie' };
const REVIEW_PILL = { todo: 'Oceń', fix: 'Do poprawy', approved: '✓', public: 'Na stronie' };

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const Face = ({ avatar }) => <img className="viewer__face" src={FACES[avatar]} alt="" />;

/** Suwak i czas w refach, nie w stanie — jak `TrackTimeline`: 60 Hz re-renderu szkoda. */
function Scrub({ player, start, duration, pins = null }) {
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
      <div className="viewer__track">
        {pins}
        <input
          ref={range}
          className="viewer__scrub"
          type="range"
          min={0}
          max={duration}
          step={0.01}
          defaultValue={0}
          aria-label={t('Czas')}
          onPointerDown={() => (dragging.current = true)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          onChange={(e) => player.seek(start + Number(e.target.value))}
        />
      </div>
      <span className="viewer__time">
        <span ref={time}>0:00</span> / {mmss(duration)}
      </span>
    </>
  );
}

const metres = (v) => `${v.toFixed(1).replace('.', ',')} m`;
const seconds = (v) => `${v.toFixed(1).replace('.', ',')} s`;

/** ID rekordu: dotknięcie kopiuje je razem z nazwą w adresie i szerokością linii, gotowe do wklejenia w rozmowie. */
function RecordId({ id, slug, width }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const text = [id, slug, width && `linia ${Math.round(width * 100)}%`].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      className="viewer__pill"
      aria-label={`Kopiuj ID ${id}`}
      onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}
    >
      {copied ? 'Skopiowane' : id}
    </button>
  );
}

/** Szerokość wzorcowej linii Snake'a (`reference.js`): lot, przy szybie, najciaśniej bez busta albo suwakiem. */
function LineTray({ flight, reference, onReference, onLeave }) {
  const at = reference ?? flight;
  return (
    <div className="viewer__line" role="group" aria-label="Szerokość linii">
      <div className="viewer__presets">
        <button type="button" aria-pressed={!reference} onClick={() => reference && onLeave()}>
          Lot
        </button>
        <button type="button" aria-pressed={reference?.width === 1} onClick={() => onReference(1)}>
          Przy szybie
        </button>
        <button type="button" onClick={() => onReference(null)}>
          Ciasno, bez busta
        </button>
      </div>
      <label className="viewer__light">
        <input
          type="range"
          min={NARROWEST * 100}
          max={100}
          step={1}
          value={Math.round((reference?.width ?? 1) * 100)}
          aria-label="Szerokość linii"
          onChange={(e) => onReference(Number(e.target.value) / 100)}
        />
        <output>{reference ? `${Math.round(reference.width * 100)}%` : '–'}</output>
      </label>
      <p role="status">
        {metres(at.way)}, {seconds(at.seconds)}
        {reference && ` · lot: ${metres(reference.flight.way)}, ${seconds(reference.flight.seconds)}`}
      </p>
      {reference && <Crossings {...reference.tight} />}
    </div>
  );
}

export function ViewerShell({
  title,
  subtitle,
  backUrl,
  bookingUrl,
  loginUrl = null,
  library = null,
  startUrl = null,
  missing = false,
  whole = false,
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
  showAir,
  onAirToggle,
  showCompetition,
  onCompetitionToggle,
  showPath,
  onPathToggle,
  direction,
  onDirectionToggle,
  avatar,
  onAvatarChange,
  tunnelPart,
  onTunnelPartPick,
}) {
  const [open, setOpen] = useState(null);
  const [hint, setHint] = useState(true);
  const showLibrary = library?.onOpenChange;
  const review = library?.review;
  // Rysowanie na klatce (`useDrawing`): tylko w bibliotece instruktora.
  const draw = library?.draw;
  const drawing = Boolean(draw?.on);
  // Naraz otwarte jest jedno: rząd opcji albo Biblioteka.
  const toggle = (what) => {
    showLibrary?.(false);
    setOpen((o) => (o === what ? null : what));
  };
  const sky = scenery.kind === 'sky';
  const explain = !sky && scenery.hall === 'section';
  const index = items.findIndex((i) => i.active);

  // Pierwsze dotknięcie gasi podpowiedź; dotknięcie sceny i Escape zamykają otwarty rząd i Bibliotekę.
  useEffect(() => {
    const close = () => {
      setOpen(null);
      showLibrary?.(false);
    };
    const onDown = (e) => {
      setHint(false);
      if (e.target instanceof HTMLCanvasElement) close();
    };
    const onEsc = (e) => e.key === 'Escape' && !document.querySelector('dialog[open]') && close();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [showLibrary]);

  const explainTunnel = () => {
    setOpen(null);
    // Przekrój nie ma osi czasu — Tor staje, żeby nie grał bez przycisku pauzy.
    if (player.playing) player.toggle();
    onTunnelPartPick(0);
    onSceneryChange(SECTION);
  };
  const option = (key, icon, label, on, onClick, multi = false) => (
    <button key={key} type="button" className={multi ? 'viewer__multi' : undefined} aria-pressed={on} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
  const cameras = (set) =>
    Object.entries(set).map(([key, { label }]) => option(key, <Icon name={key} />, label, view === key, () => onViewChange(key)));
  // Szyba i Linie są przy komorze, więc nie w Niebie; Tor tylko przy Torze — sama Pozycja nie ma linii lotu.
  const layers = [
    !sky && option('glass', <Icon name="glass" />, t('Szyba'), showShell, onShellToggle, true),
    !sky && option('lines', <Icon name="lines" />, t('Linie'), showCompetition, onCompetitionToggle, true),
    !sky && option('air', <Icon name="air" />, t('Strugi'), showAir, onAirToggle, true),
    duration > 0 && option('path', <Icon name="path" />, t('Tor'), showPath, onPathToggle, true),
    !sky && duration > 0 && option('direction', <Icon name="direction" />, t('Kierunek'), direction, onDirectionToggle, true),
    draw?.drawings.length > 0 && option('drawings', <Icon name="fix" />, 'Rysunki', draw.shown, draw.toggleShown, true),
    library && option('follow', <Icon name="follow" />, 'Śledź', library.follow, library.onFollowToggle, true),
  ].filter(Boolean);
  // Sędziowie są przy komorze — w Niebie jej nie ma, a awatar jest tam zawsze Skydiver.
  const topics = [
    { label: t('Kamera'), icon: <Icon name="camera" />, options: <>{cameras(VIEWS)}{!sky && <hr />}{!sky && cameras(JUDGE_VIEWS)}</> },
    {
      label: t('Sceneria'),
      icon: <Icon name="scenery" />,
      options: [
        ...ROOMS.map(([key, label]) =>
          option(key, <Icon name={key} />, label, !sky && scenery.hall === key, () => onSceneryChange({ kind: 'tunnel', hall: key }))
        ),
        library && !sky && option('section', <Icon name="wind" />, 'Przekrój', false, explainTunnel),
        <hr key="between" />,
        option('sky', <Icon name="sky" />, t('Niebo'), sky, () => onSceneryChange({ kind: 'sky' })),
        sky && option('plane', <Icon name="plane" />, t('Samolot'), scenery.plane, () => onSceneryChange({ plane: !scenery.plane }), true),
        library && sky && option('clouds', <Icon name="sky" />, 'Chmury', scenery.clouds, () => onSceneryChange({ clouds: !scenery.clouds }), true),
      ],
    },
    layers.length > 0 && { label: t('Warstwy'), icon: <Icon name="layers" />, options: layers },
    !sky && {
      label: t('Awatar'),
      icon: <Face avatar={avatar} />,
      options: VIEWER_TUNNEL_AVATARS.map((key) =>
        option(key, <Face avatar={key} />, AVATARS[key].label, avatar === key, () => onAvatarChange(key))
      ),
    },
    // Moc światła komory jak w studiu (`scenery.light`), żeby doświetlić flyera. Niebo ma własne słońce.
    !sky && {
      label: t('Światło'),
      icon: <Icon name="light" />,
      options: (
        <div className="viewer__lights">
        <label className="viewer__light">
          <input
            type="range"
            min={Math.round(LIGHT_MIN * 100)}
            max={Math.round(LIGHT_MAX * 100)}
            step={5}
            value={Math.round(scenery.light * 100)}
            aria-label={t('Moc światła')}
            onChange={(e) => onSceneryChange({ light: Number(e.target.value) / 100 })}
          />
          <output>{Math.round(scenery.light * 100)}%</output>
        </label>
        {scenery.hall === 'studio' && <SideLights sides={scenery.sides} onChange={onSceneryChange} />}
        </div>
      ),
    },
  ].filter(Boolean);

  const step = (by) => onTunnelPartPick((tunnelPart + by + TUNNEL_PARTS.length) % TUNNEL_PARTS.length);

  return (
    <>
      <header className="viewer__top">
        {explain ? (
          <button type="button" className="viewer__icon" onClick={() => onSceneryChange(TUNNEL)} aria-label={t('Wróć do lotu')}>
            <Icon name="back" size={20} />
          </button>
        ) : library ? (
          startUrl && (
            <a className="viewer__icon" href={startUrl} aria-label="Wróć do ekranu startowego">
              <Icon name="back" size={20} />
            </a>
          )
        ) : (
          <a className="viewer__icon" href={backUrl} aria-label={t('Wróć do biblioteki')}>
            <Icon name="back" size={20} />
          </a>
        )}
        <div className="viewer__title">
          <h1>{explain ? t('Jak działa tunel') : title}</h1>
          <span>{explain ? t('Obieg powietrza') : subtitle}</span>
        </div>
        {!explain && library?.id && <RecordId id={library.id} slug={library.slug} width={library.line?.reference?.width} />}
        {!explain && review && (
          <button
            type="button"
            className={`viewer__pill viewer__review viewer__review--${review.state}`}
            aria-label={`Ocena: ${REVIEW_NOW[review.state]}`}
            aria-expanded={['review', 'notes', 'reels'].includes(open)}
            onClick={() => toggle('review')}
          >
            {REVIEW_PILL[review.state]}
          </button>
        )}
        {/* Przeładowanie zamiast stanu: napisy ze sceny powstają przy starcie modułów. */}
        {!library && <a
          className="viewer__icon viewer__lang"
          href={otherLanguageQuery(window.location.search)}
          hrefLang={lang === 'en' ? 'pl' : 'en'}
          lang={lang === 'en' ? 'pl' : 'en'}
          aria-label={lang === 'en' ? 'Polska wersja' : 'English version'}
        >
          {lang === 'en' ? 'PL' : 'EN'}
        </a>}
        {!library && <a className="viewer__book" href={bookingUrl}>
          {t('Umów')}<span className="viewer__long">{'\u00a0'}{t('zajęcia')}</span>
        </a>}
      </header>

      {explain ? (
        <section className="viewer__part" aria-label={t('Obieg powietrza')}>
          <div aria-live="polite">
            <h2>
              {tunnelPart + 1}. {TUNNEL_PARTS[tunnelPart].name}
            </h2>
            <p>{TUNNEL_PARTS[tunnelPart].text}</p>
          </div>
          <div className="viewer__steps">
            <span>
              {tunnelPart + 1} {t('z')} {TUNNEL_PARTS.length}
            </span>
            <button type="button" className="viewer__icon" onClick={() => step(-1)} aria-label={t('Poprzednia część')}>
              <Icon name="back" size={20} />
            </button>
            <button type="button" className="viewer__icon" onClick={() => step(1)} aria-label={t('Następna część')}>
              <Icon name="next" size={20} />
            </button>
          </div>
        </section>
      ) : (
        <div className="viewer__stack">
          {draw && (
            <div className="drawtools draw__info">
              <DrawInfo draw={draw} />
              {!drawing && !open && (
                <button
                  type="button"
                  className="draw__open"
                  onClick={() => {
                    showLibrary(false);
                    draw.open();
                  }}
                >
                  <Icon name="fix" size={20} />
                  Rysuj
                </button>
              )}
            </div>
          )}
          {hint && !drawing && library?.note && open !== 'review' && (
            <p className="viewer__hint" role="status">{library.note}</p>
          )}
          {open === 'review' && review && (
            <div className="viewer__verdict" role="group" aria-label="Ocena">
              {review.onApprove && option('ok', <Icon name="check" />, 'Zatwierdź', review.approved, review.onApprove)}
              {option('fix', <Icon name="fix" />, 'Do poprawy', review.needsFix, () => {
                review.onFix();
                setOpen('notes');
              })}
              {review.onPhoto && (
                <button type="button" onClick={review.onPhoto}>
                  <Icon name="photo" />
                  Zdjęcie
                </button>
              )}
              {review.onReels && (
                <button
                  type="button"
                  onClick={() => {
                    review.onReels();
                    setOpen('reels');
                  }}
                >
                  <Icon name="reel" />
                  Rolka
                </button>
              )}
              {review.onPublish && option('public', <Icon name="globe" />, 'Na stronie', review.published, review.onPublish)}
            </div>
          )}
          {open === 'reels' && review && (
            <div className="viewer__notes">
              <ReelsPanel {...review.reels} />
            </div>
          )}
          {open === 'notes' && review?.notes && (
            <div className="viewer__notes">
              <NotesPanel {...review.notes} />
            </div>
          )}
          {hint && !open && (missing || !library) && (
            <p className="viewer__hint" role={missing ? 'status' : undefined}>
              {!missing && <Icon name="hand" size={18} />}
              {missing ? t('Tego lotu już tu nie ma. Zobacz inne w Bibliotece.') : t('Przeciągnij, żeby obrócić')}
            </p>
          )}
          {(duration > 0 || (!library && items.length > 1)) && (
            <div className="viewer__clock">
              {duration > 0 && (
                <>
                  <button type="button" className="viewer__icon viewer__play" onClick={player.toggle} aria-label={player.playing ? t('Pauza') : t('Odtwórz')}>
                    <Icon name={player.playing ? 'pause' : 'play'} size={18} />
                  </button>
                  {drawing && <DrawSteps draw={draw} />}
                  <Scrub player={player} start={start} duration={duration} pins={draw && <DrawPins draw={draw} />} />
                  {!drawing && library?.line && (
                    <button type="button" className="viewer__tracks" aria-expanded={open === 'line'} onClick={() => toggle('line')}>
                      Linia
                    </button>
                  )}
                  {library && !drawing && (
                    <button
                      type="button"
                      className="viewer__tracks"
                      aria-label={`Tempo ${player.speed}×`}
                      onClick={() => player.setSpeed(SPEEDS[(SPEEDS.indexOf(player.speed) + 1) % SPEEDS.length])}
                    >
                      {String(player.speed).replace('.', ',')}×
                    </button>
                  )}
                </>
              )}
              {!library && items.length > 1 && (
                <button type="button" className="viewer__tracks" aria-expanded={open === 'tracks'} onClick={() => toggle('tracks')}>
                  {whole ? t('Biblioteka') : t('Tory')} <small>{whole ? items.length : `${index + 1}/${items.length}`}</small>
                </button>
              )}
              {open === 'line' && library?.line && <LineTray {...library.line} />}
              {open === 'tracks' && (
                <section className="viewer__list" aria-label={whole ? t('Biblioteka') : t('Pozycja i jej tory')}>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={item.active || undefined}
                      onClick={() => {
                        item.onPick();
                        setOpen(null);
                      }}
                    >
                      {item.name}
                      {item.note && <small> {item.note}</small>}
                    </button>
                  ))}
                  {loginUrl && <a href={loginUrl}>{t('Zaloguj się')}</a>}
                </section>
              )}
            </div>
          )}
          {drawing ? (
            <DrawRail draw={draw} />
          ) : (
            <nav className="viewer__rail" aria-label={t('Widok')}>
              {library && (
                <div>
                  <button
                    type="button"
                    aria-expanded={library.open}
                    aria-controls="panel"
                    onClick={() => {
                      setOpen(null);
                      showLibrary(!library.open);
                    }}
                  >
                    <Icon name="library" />
                    <span>{t('Biblioteka')}</span>
                  </button>
                </div>
              )}
              {topics.map(({ label, icon, options }) => (
                <div key={label}>
                  <button type="button" aria-expanded={open === label} onClick={() => toggle(label)}>
                    {icon}
                    <span>{label}</span>
                  </button>
                  {open === label && (
                    <div className="viewer__tray" role="group" aria-label={label}>
                      {options}
                    </div>
                  )}
                </div>
              ))}
              {!library && (
                <div>
                  <button type="button" onClick={explainTunnel}>
                    <Icon name="wind" />
                    <span>{t('Jak działa')}</span>
                  </button>
                </div>
              )}
            </nav>
          )}
        </div>
      )}
    </>
  );
}
