import { useState } from 'react';
import { TUNABLE, TUNABLE_GROUPS, readAngle, sidesDiffer, poseToSource } from '../poses/tunable.js';

/**
 * Strojenie pozy na żywo.
 *
 * Kąty w plikach pozycji to wartości startowe. Poprawne ustawienie zna
 * instruktor — więc niech je ustawi na modelu, a nie dyktuje liczby.
 * "Kopiuj wartości" zwraca gotowy fragment do wklejenia w poses/<kategoria>/,
 * czyli strojenie kończy się w kodzie, nie w ulotnym stanie przeglądarki.
 *
 * 27 kontrolek to dużo jak na jeden ekran, stąd grupy zwijane i blokada
 * symetrii — z nią widać jeden suwak na parę kończyn zamiast dwóch.
 */
export function PoseTuner({
  pose,
  changed,
  tunedKeyNumber,
  keyCount,
  symmetric,
  onSymmetryToggle,
  onAlignSides,
  onChange,
  onReset,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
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


  return (
    <div className="panel__section">
      {/*
        Nie przycisk, tylko informacja: suwaki zawsze układają klatkę, na której
        stoisz. Bez tej linii nie byłoby widać, że ruch dotyczy jednego miejsca
        toru, a nie całej figury.
      */}
      <p className="panel__label panel__label--sub">
        Układasz klatkę {tunedKeyNumber} z {keyCount}
        {changed > 0 ? ` · ${changesLabel(changed)}` : ''}
      </p>

      {/*
        Cofanie obok licznika zmian, bo to jego odwrotność. Całe przeciągnięcie
        uchwytu w scenie jest JEDNYM krokiem — inaczej trzeba by trzymać Ctrl+Z
        przez pół minuty, żeby wrócić przed gest.
      */}
      <div className="panel__row">
        <button
          type="button"
          className="btn btn--sm"
          onClick={onUndo}
          disabled={!canUndo}
          title="Cofnij ostatnią zmianę (Ctrl+Z)"
        >
          &larr; Cofnij
        </button>
        <button
          type="button"
          className="btn btn--sm"
          onClick={onRedo}
          disabled={!canRedo}
          title="Ponów cofniętą zmianę (Ctrl+Shift+Z)"
        >
          Ponów &rarr;
        </button>
      </div>

      <button
        type="button"
        className={`btn ${symmetric ? 'btn--on' : ''}`}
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

      {/*
        Wszystkie grupy startują zwinięte: 27 suwaków naraz to ściana, przez
        którą trzeba przewijać, żeby dojść do czegokolwiek innego w panelu.
      */}
      {TUNABLE_GROUPS.map((group) => (
        <details key={group.label} className="group">
          <summary className="group__head">{group.label}</summary>

          <div className="tuner">
            {group.controls.map((control) =>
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
              )
            )}
          </div>
        </details>
      ))}

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={copy}>
          {copied === 'ok' ? 'Skopiowane' : copied === 'fail' ? 'Nie skopiowano — w konsoli' : 'Kopiuj wartości'}
        </button>
        <button type="button" className="btn btn--sm" onClick={onReset} disabled={changed === 0}>
          Reset
        </button>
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
