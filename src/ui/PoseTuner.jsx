import { useRef, useState } from 'react';
import { PARTS } from '../scene/handles.js';
import {
  BODY_PART,
  TUNABLE,
  TUNABLE_GROUPS,
  readAngle,
  sidesDiffer,
  poseToSource,
} from '../poses/tunable.js';
import { turnBody } from '../scene/rig.js';
import { SYNERGIES, ARCH_VARIANT, ARCH_VARIANTS, archSynergy, synergyValue, setSynergy } from '../poses/synergies.js';
import { read, write } from '../data/store.js';

/**
 * Strojenie pozy na żywo.
 *
 * Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna
 * instruktor — więc niech je ustawi na modelu, a nie dyktuje liczby.
 * "Kopiuj wartości" zwraca gotowy fragment do wklejenia w poses/<kategoria>/,
 * czyli strojenie kończy się w kodzie, nie w ulotnym stanie przeglądarki.
 *
 * Suwaki, nie pola 2D (właściciel 2026-10-26 po próbie w studiu: „praca z suwakami była lepsza”,
 * pola nieintuicyjne). 27 kontrolek to dużo jak na jeden ekran, stąd partie otwierane po jednej
 * i blokada symetrii: z nią widać jeden suwak na parę kończyn zamiast dwóch. Z planu „nowe
 * sterowanie ciałem” zostały: suwaki całego tułowia (łuk / skręt / skłon rozkładane na miednicę
 * i kręgi, `synergies.js`), przełącznik rozkładu łuku A/B/C do wyboru na modelu i pasma normy pod
 * suwakami (`norm`/`athl` z `tunable.js`: szare = norma, bursztyn = wysportowany flyer, reszta =
 * poza zakresem; nic nie jest obcinane).
 *
 * Linii „Układasz waypoint N z M" tu nie ma, choć suwaki układają właśnie ten
 * waypoint: to prawda przez cały czas, w każdej zakładce, więc stoi przy osi
 * czasu w `PlayerBar`, a nie w jednej z nich (właściciel).
 *
 * Cofania tu NIE ma, choć licznik zmian jest: cofanie dotyczy całej edycji —
 * toru i waypointu tak samo jak ciała — więc siedzi w nagłówku paska
 * `EditColumn`, dostępne z każdej zakładki (właściciel).
 *
 * Otwarta partia jest stanem `App`, nie tutejszym: scena pokazuje czerwone uchwyty tylko dla niej
 * (`PoseHandles`), więc musi ją znać. `null` = wszystkie zwinięte.
 */

const ARCH_KEY = 'tunnel.archVariant';
const loadArch = () => (ARCH_VARIANTS[read(ARCH_KEY)] ? read(ARCH_KEY) : ARCH_VARIANT);

export function PoseTuner({
  pose,
  changed,
  symmetric,
  openGroup,
  onOpenGroupChange,
  axes,
  onAxesToggle,
  onSymmetryToggle,
  onAlignSides,
  onChange,
  onTune,
  onReset,
}) {
  const [copied, setCopied] = useState(false);
  // Wariant rozkładu łuku zostaje między odświeżeniami: właściciel ma z nim polatać kilka dni, zanim wybierze.
  const [archVariant, setArchVariant] = useState(loadArch);
  const pickArch = (v) => {
    setArchVariant(v);
    write(ARCH_KEY, v); // zablokowany localStorage: wybór działa do odświeżenia strony
  };

  // Ruchy całego tułowia idą przez `onTune(fn, key)`: jeden suwak rusza kilka kątów naraz i ma być jednym
  // krokiem cofnięcia. Pojedyncze kręgi zostają w kolumnach obok do korekty.
  // Wariant łuku w kluczu: gest przed i po przełączeniu A/B/C to dwa kroki cofnięcia, nie jeden.
  const synergyRow = (syn) => (
    <Row
      key={syn.id}
      pose={pose}
      control={syn}
      side={null}
      label={syn.label.replace(/^[^:]*:\s*/, '')}
      value={synergyValue(pose, syn)}
      onSet={(v) => onTune((t, tPose) => setSynergy(tPose, t, syn, v), `syn:${syn.id}|${archVariant}`)}
    />
  );
  const torso = [archSynergy(archVariant), SYNERGIES['torso.twist'], SYNERGIES['torso.sideBend']];

  const copy = async () => {
    const text = poseToSource(pose);
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      // Clipboard bywa zablokowany (brak HTTPS, odmowa uprawnień) — wtedy
      // konsola jest wyjściem, ale napis nie może udawać, że się udało.
      console.log(text);
      setCopied('fail');
    }
    setTimeout(() => setCopied(false), 1600);
  };

  // Jedna kontrolka: wspólny suwak albo para lewa/prawa, gdy strony są rozdzielone.
  const rowOf = (control) =>
    control.axis ? (
      <BodyRow key={control.path} pose={pose} control={control} onChange={onChange} onTune={onTune} />
    ) : control.sided && !symmetric ? (
      <div key={control.path} className="tuner__pair">
        <span className="tuner__pairname">{control.label}</span>
        <Row pose={pose} control={control} side="left" onChange={onChange} />
        <Row pose={pose} control={control} side="right" onChange={onChange} />
      </div>
    ) : (
      <Row
        key={control.path}
        pose={pose}
        control={control}
        side={null}
        onChange={onChange}
        split={control.sided && sidesDiffer(pose, control)}
      />
    );

  // Otwarta partia w kolumnach: nazwa kolumny z `tunable.js` (`col`), a bez niej nazwa partii („Ciało").
  const open = TUNABLE_GROUPS.find((group) => group.label === openGroup);
  const columns = [];
  for (const control of open?.controls ?? []) {
    const name = control.col ?? open.label;
    (columns.find(([n]) => n === name) ?? columns[columns.push([name, []]) - 1])[1].push(control);
  }

  return (
    <div className="panel__section pose-tuner">
      {/*
        Partie WYMIENIAJĄ się, nie otwierają naraz (właściciel): otwarcie „Ciała" zamyka „Tors",
        klik w otwartą zwija ją z powrotem. Stąd jeden stan zamiast czterech niezależnych `<details>` —
        przeglądarka nie umie pilnować wyłączności bez `name`.

        Partie stoją RZĘDEM (układ 2026-10-13), a suwaki otwartej — pod nimi w kolumnach; w kolumnie edycji
        (440 px, 2026-10-26) mieszczą się dwie kolumny suwaków, reszta zawija się niżej. Start bez otwartej
        partii: 27 suwaków naraz to ściana. Przycisk z `aria-expanded` zostaje: te same klasy i ten sam
        znacznik ▸/▾ co `<details>`.

        Stopka („Kopiuj wartości", „Reset", przełącznik stron) siedzi w tym samym rzędzie po prawej —
        stoi w miejscu bez względu na to, ile suwaków ma otwarta partia (właściciel).
      */}
      <div className="pose-tuner__rail">
        <div className="group-heads" role="group" aria-label="Partie ciała">
          {TUNABLE_GROUPS.map((group) => (
            <button
              key={group.label}
              type="button"
              className={`group__head ${openGroup === group.label ? 'group__head--on' : ''}`}
              aria-expanded={openGroup === group.label}
              onClick={() => onOpenGroupChange(openGroup === group.label ? null : group.label)}
            >
              {group.label}
            </button>
          ))}
        </div>

        <div className="pose-tuner__foot">
          <button type="button" className="btn btn--sm" onClick={copy}>
            {copied === 'ok' ? 'Skopiowane' : copied === 'fail' ? 'Nie skopiowano — w konsoli' : 'Kopiuj wartości'}
          </button>
          <button type="button" className="btn btn--sm" onClick={onReset} disabled={changed === 0}>
            Reset
          </button>
          <div className="tuner__sides">
            <button
              type="button"
              className={`btn btn--sm ${symmetric ? 'btn--on' : ''}`}
              onClick={onSymmetryToggle}
              title={
                symmetric
                  ? 'Rozdziel strony, żeby ustawić turn albo side slide'
                  : 'Obie strony ruszą się razem, każda zachowa swoje ułożenie'
              }
            >
              {symmetric ? 'Obie strony razem' : 'Lewa i prawa osobno'}
            </button>

            {/* Tylko gdy jest co wyrównywać — przełącznik stron już tego nie robi. */}
            {TUNABLE.some((control) => sidesDiffer(pose, control)) && (
              <button
                type="button"
                className="btn btn--sm"
                onClick={onAlignSides}
                title="Prawa strona przyjmuje kąty lewej"
              >
                Wyrównaj strony
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="tuner tuner--cols">
        {/* Uchwyty w scenie stoją tylko dla rozwiniętej partii (patrz `PARTS`); „Ciało" i zwinięte ich nie mają. */}
        {openGroup === BODY_PART && (
          <label className="tuner__hint tuner__check">
            <input type="checkbox" checked={axes} onChange={(e) => onAxesToggle(e.target.checked)} />
            Osie w scenie
            <span className="panel__note">
              osie stoją w tunelu; suwak obraca ciało wokół swojej osi i po puszczeniu wraca na 0, liczba to kąt
              pozycji
            </span>
          </label>
        )}
        {!PARTS.includes(openGroup) && openGroup !== BODY_PART && (
          <p className="panel__note tuner__hint">
            Rozwiń Tors, Głowę i ramiona albo Biodra i nogi, żeby złapać ich punkty w scenie.
          </p>
        )}
        {openGroup === 'Tors' && (
          <div className="tuner__col">
            <h4 className="tuner__colname">Cały tułów</h4>
            {torso.map(synergyRow)}
            {/* Rozkład łuku na miednicę i kręgi — do wyboru okiem instruktora na modelu; potem na stałe w `ARCH_VARIANT`. */}
            {/* Jeden rząd: sama litera, pełna nazwa w dymku — kolumna ma być nie wyższa niż kolumny kręgów obok. */}
            <div className="mixes" role="group" aria-label="Rozkład łuku">
              <span>Rozkład łuku na kręgi:</span>
              {Object.entries(ARCH_VARIANTS).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={`btn btn--sm ${archVariant === v ? 'btn--on' : ''}`}
                  aria-pressed={archVariant === v}
                  aria-label={label}
                  title={label}
                  onClick={() => pickArch(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}
        {columns.map(([name, controls]) => (
          <div key={name} className="tuner__col">
            <h4 className="tuner__colname">{name}</h4>
            {controls.map(rowOf)}
          </div>
        ))}
      </div>

      {open && (
        <div className="pose-tuner__more">
          <span className="pose-tuner__legend">
            <i className="swatch swatch--norm" /> norma (ogół ludzi)
          </span>
          <span className="pose-tuner__legend">
            <i className="swatch swatch--athl" /> ponad normą — wysportowany flyer
          </span>
          <span className="pose-tuner__legend">
            <i className="swatch swatch--out" /> poza zakresem — da się, ale ostrzega
          </span>
        </div>
      )}
    </div>
  );
}

const SIDE_LABEL = { left: 'lewa', right: 'prawa' };

/* Pasma normy: procent zakresu suwaka. Suwak bez `norm`/`athl` (orientacja ciała, kręgi osobno) zostaje goły. */
const pct = (v, a, b) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
const within = (v, r) => r && v >= r[0] && v <= r[1];
/** Klasa koloru liczby: pusta w normie (albo bez pasm), inaczej ponad normą / poza zakresem. */
const zoneClass = (value, { norm, athl }) => {
  if (!norm && !athl) return '';
  if (within(value, norm)) return '';
  return within(value, athl) ? 'tuner__num--athl' : 'tuner__num--out';
};

/** Pasma pod torem suwaka: tor przezroczysty, pod nim „poza zakresem”, na nim wysportowani i norma. */
function Track({ control, children }) {
  if (!control.norm && !control.athl) return children;
  const style = (range) =>
    range ? { left: `${pct(range[0], control.min, control.max)}%`, width: `${pct(range[1], control.min, control.max) - pct(range[0], control.min, control.max)}%` } : null;
  const athl = style(control.athl);
  const norm = style(control.norm);
  return (
    <span className="tuner__track">
      {athl && <i className="tuner__band tuner__band--athl" style={athl} />}
      {norm && <i className="tuner__band tuner__band--norm" style={norm} />}
      {children}
    </span>
  );
}

/**
 * Suwak „Ciała": obraca ciało wokół osi TUNELU o tyle, o ile się go przeciągnie, i po puszczeniu wraca na 0
 * (właściciel 2026-10-26: osie stoją, ciało obraca się względem tunelu). Trzech kątów nie da się trzymać na
 * suwakach tak, żeby każdy obracał wokół stałej osi, więc suwak podaje przyrost (`turnBody`), a pole liczbowe
 * dalej pokazuje i przyjmuje kąt pozycji. Do nadpisań trafiają tylko kąty, które obrót zmienił — licznik zmian
 * liczy kąty, a obrót wokół X rusza samo pochylenie.
 */
function BodyRow({ pose, control, onChange, onTune }) {
  const [drag, setDrag] = useState(0);
  const last = useRef(0);
  const turnTo = (v) => {
    const by = v - last.current;
    last.current = v;
    setDrag(v);
    if (!by) return;
    onTune((t, tPose) => {
      const next = turnBody(tPose.body, control.axis, by);
      const body = { ...t.body };
      for (const k of ['pitch', 'yaw', 'roll']) if (next[k] !== tPose.body[k]) body[k] = next[k];
      return { ...t, body };
    }, `body-turn:${control.axis}`);
  };
  const end = () => {
    last.current = 0;
    setDrag(0);
  };
  // Koniec gestu także przy `pointercancel` (dotyk oddany przewijaniu) — inaczej suwak zostałby poza zerem.
  const start = () => {
    const gesture = new AbortController();
    const stop = () => {
      gesture.abort();
      end();
    };
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, stop, { signal: gesture.signal });
  };
  return <Row pose={pose} control={control} side={null} onChange={onChange} slide={{ value: drag, set: turnTo, start, end }} />;
}

/**
 * Jeden suwak z polem liczbowym. Ruch całego tułowia (synergia) podaje własną wartość (`value`: rzut kątów na
 * synergię), krótki napis (`label`) i zapis (`onSet`) — wygląd i klawiatura te same co przy pojedynczym kącie.
 * `slide` rozdziela suwak od pola: suwak ma własną wartość i zapis, `start` i `end` znaczą gest (`BodyRow`).
 */
export function Row({ pose, control, side, onChange, split = false, value: given, onSet, label, slide }) {
  // Wspólny suwak kończyny pokazuje lewą: od niej liczy się zmiana dla obu
  // stron. Baza pod spodem bywa zasłonięta przez wartości stron.
  const value = given ?? readAngle(pose, control, side ?? (control.sided ? 'left' : null));
  const set = (v) => (onSet ? onSet(clamp(v, control)) : onChange(control, side, clamp(v, control)));

  // Strzałki na polu liczbowym: 1 st., z Altem 0,1 st. Suwak sam z siebie
  // chodzi po 1 st., więc precyzja idzie przez pole.
  const onKeyDown = (e) => {
    const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    set(round(value + dir * (e.altKey ? 0.1 : 1)));
  };

  // Suwak i pole liczbowe dzielą jeden `<label>` — czytnik ekranu słyszał dwa
  // razy tę samą nazwę. Każde dostaje własną, z rolą.
  const name = side ? `${control.label}, ${SIDE_LABEL[side]}` : control.label;

  return (
    <label className="tuner__row" title={control.hint ?? ''}>
      <span className="tuner__name">
        <span>
          {control.color && <i className="tuner__axis" style={{ background: control.color }} />}
          {label ?? (side ? SIDE_LABEL[side] : control.label)}
          {split ? <em className="tuner__warn"> strony różne</em> : null}
        </span>
        <input
          type="number"
          className={`tuner__num ${zoneClass(value, control)}`}
          value={round(value)}
          min={control.min}
          max={control.max}
          step={0.1}
          aria-label={`${name} — wartość`}
          onChange={(e) => set(clamp(parseFloat(e.target.value) || 0, control))}
          onKeyDown={onKeyDown}
        />
      </span>
      <Track control={control}>
        <input
          type="range"
          min={control.min}
          max={control.max}
          step={1}
          value={slide ? slide.value : value}
          aria-label={`${name} — suwak`}
          onChange={(e) => (slide ? slide.set : set)(parseFloat(e.target.value))}
          onPointerDown={slide?.start}
          onKeyUp={slide?.end}
          onBlur={slide?.end}
        />
      </Track>
    </label>
  );
}

const clamp = (v, { min, max }) => Math.min(max, Math.max(min, v));
const round = (v) => Math.round(v * 10) / 10;

/** „1 zmiana", „2 zmiany", „5 zmian" — po polsku, bo licznik jest na wierzchu. */
export function changesLabel(n) {
  const last = n % 10;
  const teen = n % 100 >= 12 && n % 100 <= 14;
  if (n === 1) return '1 zmiana';
  if (!teen && last >= 2 && last <= 4) return `${n} zmiany`;
  return `${n} zmian`;
}
