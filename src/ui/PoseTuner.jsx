import { useState } from 'react';
import { PARTS } from '../scene/handles.js';
import { BODY_PART, TUNABLE, TUNABLE_GROUPS, readAngle, sidesDiffer, poseToSource } from '../poses/tunable.js';

/**
 * Strojenie pozy na żywo.
 *
 * Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna
 * instruktor — więc niech je ustawi na modelu, a nie dyktuje liczby.
 * "Kopiuj wartości" zwraca gotowy fragment do wklejenia w poses/<kategoria>/,
 * czyli strojenie kończy się w kodzie, nie w ulotnym stanie przeglądarki.
 *
 * 27 kontrolek to dużo jak na jeden ekran, stąd grupy zwijane — otwierane po
 * jednej — i blokada symetrii: z nią widać jeden suwak na parę kończyn
 * zamiast dwóch.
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
 *
 * `children` (suwaki wiatru) są ostatnią kolumną siatki suwaków — wiatr jest globalny, ale
 * działa na ciało, więc stoi obok partii, nie w osobnym wierszu niskiego paska.
 */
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
  onReset,
  children,
}) {
  const [copied, setCopied] = useState(false);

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
    control.sided && !symmetric ? (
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

        W pasku pod sceną partie stoją RZĘDEM (układ 2026-10-13), a suwaki otwartej — pod nimi w
        kolumnach. Start bez otwartej partii: 27 suwaków naraz to ściana. Przycisk z `aria-expanded`
        zostaje: te same klasy i ten sam znacznik ▸/▾ co `<details>`.

        Stopka („Kopiuj wartości", „Reset", przełącznik stron) siedzi w tym samym rzędzie po prawej —
        stoi w miejscu bez względu na to, ile suwaków ma otwarta partia (właściciel), i nie zabiera
        osobnego wiersza niskiemu paskowi.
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
            <span className="panel__note">kolor i litera suwaka, łuk ze strzałką pokazuje stronę dodatnią</span>
          </label>
        )}
        {!PARTS.includes(openGroup) && openGroup !== BODY_PART && (
          <p className="panel__note tuner__hint">
            Rozwiń Tors, Głowę i ramiona albo Biodra i nogi, żeby złapać ich punkty w scenie.
          </p>
        )}
        {columns.map(([name, controls]) => (
          <div key={name} className="tuner__col">
            <h4 className="tuner__colname">{name}</h4>
            {controls.map(rowOf)}
          </div>
        ))}
        {children}
      </div>
    </div>
  );
}

const SIDE_LABEL = { left: 'lewa', right: 'prawa' };

export function Row({ pose, control, side, onChange, split = false }) {
  // Wspólny suwak kończyny pokazuje lewą: od niej liczy się zmiana dla obu
  // stron. Baza pod spodem bywa zasłonięta przez wartości stron.
  const value = readAngle(pose, control, side ?? (control.sided ? 'left' : null));
  const set = (v) => onChange(control, side, clamp(v, control));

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
          {side ? SIDE_LABEL[side] : control.label}
          {split ? <em className="tuner__warn"> strony różne</em> : null}
        </span>
        <input
          type="number"
          className="tuner__num"
          value={round(value)}
          min={control.min}
          max={control.max}
          step={0.1}
          aria-label={`${name} — wartość`}
          onChange={(e) => set(clamp(parseFloat(e.target.value) || 0, control))}
          onKeyDown={onKeyDown}
        />
      </span>
      <input
        type="range"
        min={control.min}
        max={control.max}
        step={1}
        value={value}
        aria-label={`${name} — suwak`}
        onChange={(e) => set(parseFloat(e.target.value))}
      />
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
