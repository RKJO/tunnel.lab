import { useEffect, useRef, useState } from 'react';
import { AnimationSection } from './AnimationSection.jsx';
import { groupWarnings, segmentsOf, stepAt } from './sequenceMode.js';

const seconds = (x) => x.toFixed(1).replace('.', ',');

/**
 * „krok k/n · t s / T s" w nagłówku paska (P1). Czas siedzi w refie playera —
 * odczyt 10× na sekundę wystarcza oku, a nie przerenderowuje paska co klatkę.
 */
export function SequenceSummary({ baked, player }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(player.time.current), 100);
    return () => clearInterval(id);
    // `player` to nowy obiekt w każdym renderze — przy przeciąganiu pierścienia interwał
    // startowałby od nowa i nigdy nie tykał. Ref czasu jest stały.
  }, [player.time]);
  const n = baked?.starts.length ?? 0;
  if (!n) return <span className="trackbar__summary">brak kroków</span>;
  return (
    <span className="trackbar__summary">
      krok {stepAt(baked.starts, now) + 1}/{n} · {seconds(now)} s / {seconds(baked.duration)} s
    </span>
  );
}

/** Oś całości z podziałem na kroki (P1): klik = zaznacz krok, suwak = przewiń całość. */
function SequenceTimeline({ baked, steps, sel, figureOf, player, onSelect }) {
  const head = useRef(null);
  const scrub = useRef(null);
  const total = baked.duration || 1;

  useEffect(() => {
    let id;
    const tick = () => {
      const t = player.time.current;
      if (head.current) head.current.style.left = `${Math.min(100, (t / total) * 100)}%`;
      if (scrub.current && document.activeElement !== scrub.current) scrub.current.value = t;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [player.time, total]);

  const segs = segmentsOf(baked.starts, steps, baked.duration);
  const warned = new Set(groupWarnings(baked.warnings).filter((r) => !r.info).map((r) => r.step));

  return (
    <div className="seqline-wrap">
      <div className="seqline" role="group" aria-label="Kroki na osi czasu">
        {segs.map((s, k) => {
          const fig = figureOf(steps[k].figure);
          const code = fig ? fig.code || fig.label : '?';
          const width = ((s.to - s.from) / total) * 100;
          const cls = [
            'seqline__seg',
            k === sel && 'seqline__seg--on',
            steps[k].mirror && 'seqline__seg--mirror',
            warned.has(k) && 'seqline__seg--warn',
          ].filter(Boolean).join(' ');
          return (
            <button
              key={k}
              type="button"
              className={cls}
              style={{ width: `${width}%` }}
              title={`Krok ${k + 1}: ${code}`}
              aria-label={`Krok ${k + 1}: ${code}`}
              onClick={() => onSelect(k)}
            >
              {width > 4 ? `${code}${steps[k].mirror ? ' ⇋' : ''}` : ''}
            </button>
          );
        })}
        <span ref={head} className="seqline__head" aria-hidden="true" />
      </div>
      <input
        ref={scrub}
        type="range"
        className="seqline__scrub"
        min="0"
        max={baked.duration}
        step="0.05"
        defaultValue="0"
        aria-label="Czas całej Sekwencji"
        onChange={(e) => player.seek(parseFloat(e.target.value))}
      />
    </div>
  );
}

/**
 * Pola zaznaczonego kroku (spec, ustalenie 13; M1). Pola liczbowe są
 * niekontrolowane z `key` = wartość: pisanie „-" nie jest zamieniane w 0 w pół
 * słowa, a obrót z pierścienia i tak podmienia pole (nowy `key`).
 */
function StepFields({ step }) {
  const { index, total, st, figure, rotatable, center } = step;
  const num = (e) => parseFloat(e.target.value) || 0;
  return (
    <div className="stepfields">
      <p className="stepfields__title">
        <span className="stepfields__num">
          {index + 1}/{total}
        </span>{' '}
        <strong>{figure ? figure.code || figure.label : `? ${st.figure}`}</strong>
        {figure?.code ? ` ${figure.label}` : ''}
        <span className="stepfields__meta">
          {st.mirror ? ' · w lustrze' : ''}
          {st.lead > 0 ? ` · dolot ${seconds(st.lead)} s` : ''}
        </span>
      </p>
      <div className="stepfields__row">
        {!st.local && (
          <div className="stepfields__grp">
            <button
              type="button"
              className={`btn btn--sm ${st.mirror ? 'btn--on' : ''}`}
              aria-pressed={st.mirror}
              onClick={step.onMirror}
            >
              ⇋ Lustro
            </button>
            <button
              type="button"
              className={`btn btn--sm ${st.pinned ? 'btn--on' : ''}`}
              aria-pressed={st.pinned}
              onClick={step.onPin}
              title="Przypięty krok leci tam, gdzie go nagrano — bez doklejania i bez obrotu"
            >
              📍 Jak nagrany
            </button>
          </div>
        )}
        <div className="stepfields__grp">
          <label className="stepfields__lbl" htmlFor="step-rotate">
            Obrót (°)
          </label>
          <input
            key={`r${index}|${st.rotate}`}
            id="step-rotate"
            type="number"
            step="5"
            min="-180"
            max="180"
            className="input input--num"
            defaultValue={st.rotate}
            disabled={!rotatable}
            title="+ = przeciwnie do ruchu wskazówek zegara, widok z góry"
            onBlur={(e) => step.onRotate(num(e))}
            onKeyDown={(e) => e.key === 'Enter' && step.onRotate(num(e))}
          />
          <button
            type="button"
            className="btn btn--sm"
            disabled={!rotatable || center === null}
            title={
              center === null
                ? 'Tor wraca na start albo startuje przy osi — nie ma kierunku do wycelowania'
                : 'Kierunek start→koniec lidera w oś komory'
            }
            onClick={step.onThroughCenter}
          >
            Przez środek
          </button>
          <button type="button" className="btn btn--sm" disabled={!rotatable} onClick={step.onFlip} title="+180°">
            Odwróć
          </button>
        </div>
        <div className="stepfields__grp">
          <label className="stepfields__lbl" htmlFor="step-lead">
            Dolot (s)
          </label>
          <input
            key={`l${index}|${st.lead}`}
            id="step-lead"
            type="number"
            step="0.1"
            min="0"
            className="input input--num"
            defaultValue={st.lead}
            title="Krok startuje o tyle później; player płynnie dolatuje, luka nie jest wtedy ostrzeżeniem"
            onBlur={(e) => step.onLead(num(e))}
            onKeyDown={(e) => e.key === 'Enter' && step.onLead(num(e))}
          />
        </div>
        <div className="stepfields__grp">
          <button
            type="button"
            className="btn btn--sm"
            disabled={!step.canOpen}
            onClick={step.onOpen}
            title={step.canOpen ? 'Wejdź w Tory tego kroku' : 'Brak Figury albo inna liczba flyerów'}
          >
            ✎ Otwórz
          </button>
          <button type="button" className="btn btn--icon" aria-label="Krok wyżej" title="Krok wyżej" disabled={index === 0} onClick={step.onUp}>
            ↑
          </button>
          <button
            type="button"
            className="btn btn--icon"
            aria-label="Krok niżej"
            title="Krok niżej"
            disabled={index === total - 1}
            onClick={step.onDown}
          >
            ↓
          </button>
          <button type="button" className="btn btn--icon" aria-label="Usuń krok" title="Usuń krok" onClick={step.onRemove}>
            ×
          </button>
        </div>
      </div>
      {rotatable ? (
        <p className="panel__note">
          Obrót: + = przeciwnie do ruchu wskazówek zegara, widok z góry — albo przeciągnij pierścień na starcie kroku
          w scenie.
        </p>
      ) : (
        !st.local && st.pinned && (
          <p className="panel__note">Przypięty krok (📍) leci tam, gdzie go nagrano — bez doklejania i bez obrotu.</p>
        )
      )}
      {st.local && (
        <div className="localbox">
          <p className="localbox__txt">
            ✎ zmieniony tutaj — krok gra własną kopię Toru, tak jak leci w komorze. Tor w bibliotece bez zmian; jego
            późniejsze poprawki tu nie trafią.
          </p>
          <div className="stepfields__grp">
            <button type="button" className="btn btn--sm" onClick={step.onPin}>
              {st.pinned ? 'Odepnij' : 'Przypnij'}
            </button>
            <button type="button" className="btn btn--sm" onClick={step.onRevert}>
              Przywróć oryginał
            </button>
            <button type="button" className="btn btn--sm" onClick={step.onSaveLocal} disabled={step.savingLocal}>
              Zapisz jako nowy Tor
            </button>
            {step.repeats > 0 && (
              <button type="button" className="btn btn--sm" onClick={step.onApplyRepeats}>
                Zastosuj do powtórzeń ({step.repeats})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Pasek w widoku Sekwencji (P1, M1): pola kroku, historia, oś całości, odtwarzanie. */
export function SequenceBar({ baked, steps, sel, figureOf, step, player, onSelect, onUndo, onRedo, canUndo, canRedo }) {
  if (!baked || steps.length === 0) {
    return <p className="panel__note">Pusta Sekwencja — dodaj Figurę z biblioteki w panelu („+”).</p>;
  }
  return (
    <div className="seqbar">
      {step && <StepFields step={step} />}
      <div className="trackbar__history seqbar__history">
        <button type="button" className="btn btn--sm" onClick={onUndo} disabled={!canUndo} title="Cofnij ostatnią zmianę (Ctrl+Z)">
          &larr; Cofnij
        </button>
        <button type="button" className="btn btn--sm" onClick={onRedo} disabled={!canRedo} title="Ponów cofniętą zmianę (Ctrl+Shift+Z)">
          Ponów &rarr;
        </button>
      </div>
      <SequenceTimeline baked={baked} steps={steps} sel={sel} figureOf={figureOf} player={player} onSelect={onSelect} />
      <AnimationSection start={0} player={player} />
    </div>
  );
}
