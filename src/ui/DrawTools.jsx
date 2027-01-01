import { useState } from 'react';
import { sayTime } from '../data/notes.js';
import { PARTS } from '../scene/drawing.js';
import { COLORS } from './useDrawing.js';
import { ViewerIcon as Icon } from './ViewerIcon.jsx';

/** Podpis zaznaczonej strzałki. Zapis po wyjściu z pola, nie po każdej literze. */
function Label({ item, onRename }) {
  const [text, setText] = useState(item.label);
  return (
    <input
      value={text}
      maxLength={40}
      aria-label="Podpis"
      placeholder={item.part ? `Podpis (${PARTS[item.part]?.label})` : 'Podpis'}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== item.label && onRename(text.trim())}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
    />
  );
}

/** Nad osią czasu: podpowiedź, kolory, zaznaczony element albo rysunek tej klatki i powrót do jego kadru. */
export function DrawInfo({ draw, before = null }) {
  const { here, item } = draw;
  return (
    <>
      {draw.moved && (
        <button type="button" className="draw__back" onClick={draw.back}>
          Wróć do ujęcia
        </button>
      )}
      {draw.message && (draw.on || draw.drawings.length === 0) && (
        <p className="draw__hint" role="status">
          {draw.message}
        </p>
      )}
      {draw.on && draw.tray && (
        <div className="draw__bar draw__colors" role="group" aria-label="Kolor">
          {Object.entries(COLORS).map(([name, value]) => (
            <button key={name} type="button" aria-label={name} aria-pressed={value === (item?.color ?? draw.color)} onClick={() => draw.pickColor(value)}>
              <i style={{ background: value }} />
            </button>
          ))}
        </div>
      )}
      {(before || (draw.on && here)) && (
        <div className="draw__row">
          {before}
          {draw.on && here && (
            <div className="draw__bar" role="group" aria-label="Rysunek na tej klatce">
              {item && item.type !== 'pen' ? (
                <Label key={`${here.t} ${draw.sel}`} item={item} onRename={draw.rename} />
              ) : (
                <p>{item ? 'Zaznaczona linia' : here.kept ? 'Zachowany. Dotknij, żeby poprawić' : 'Zniknie po wyjściu z lotu'}</p>
              )}
              {!here.kept && (
                <button type="button" className="draw__keep" onClick={draw.keep}>
                  Zachowaj
                </button>
              )}
              {item ? (
                <button type="button" onClick={draw.remove}>
                  Usuń
                </button>
              ) : (
                <button type="button" onClick={draw.clear}>
                  Wyczyść
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

const TOOLS = { arrow: 'Strzałka', turn: 'Obrót', pen: 'Pisak' };

export function DrawRail({ draw }) {
  return (
    <nav className="viewer__rail" aria-label="Rysowanie">
      {Object.entries(TOOLS).map(([key, label]) => (
        <div key={key}>
          <button type="button" aria-pressed={draw.tool === key} onClick={() => draw.pickTool(key)}>
            <Icon name={key} />
            <span>{label}</span>
          </button>
        </div>
      ))}
      <div>
        <button type="button" aria-expanded={draw.tray} onClick={draw.toggleTray}>
          <i className="draw__dot" style={{ background: draw.item?.color ?? draw.color }} />
          <span>Kolor</span>
        </button>
      </div>
      <div>
        <button type="button" disabled={!draw.canUndo} onClick={draw.undo}>
          <Icon name="undo" />
          <span>Cofnij</span>
        </button>
      </div>
      <div>
        <button type="button" onClick={draw.close}>
          <Icon name="check" />
          <span>Gotowe</span>
        </button>
      </div>
    </nav>
  );
}

/** Numery klatek z rysunkami: na telefonie stoją nad suwakiem w swoim miejscu, w Laboratorium w rzędzie. */
export function DrawPins({ draw }) {
  if (!draw.timed || !draw.shown || !draw.drawings.length) return null;
  return (
    <div className="draw__pins" role="group" aria-label="Klatki z rysunkami">
      {draw.drawings.map((d, i) => (
        <button
          key={d.t}
          type="button"
          style={{ '--at': draw.place(d) }}
          data-kept={d.kept || undefined}
          aria-label={`Rysunek ${i + 1}, ${sayTime(d.t)}${d.kept ? '' : ', niezachowany'}`}
          aria-current={d === draw.here || undefined}
          onClick={() => draw.show(d)}
        >
          <i>{i + 1}</i>
        </button>
      ))}
    </div>
  );
}

/** Kroki o klatkę filmu. */
export function DrawSteps({ draw }) {
  return [
    ['back', -1, 'Klatka w tył'],
    ['next', 1, 'Klatka w przód'],
  ].map(([icon, by, label]) => (
    <button key={icon} type="button" className="draw__step" aria-label={label} onClick={() => draw.nudge(by)}>
      <Icon name={icon} size={20} />
    </button>
  ));
}

/** Laboratorium: te same narzędzia na dole sceny. Oś czasu jest pod nią. */
export function DrawDock({ draw }) {
  return (
    <div className="drawtools draw__dock">
      <DrawInfo
        draw={draw}
        before={
          draw.on && draw.timed && (
            <div className="draw__bar draw__frames">
              <DrawSteps draw={draw} />
              <DrawPins draw={draw} />
            </div>
          )
        }
      />
      {draw.on && <DrawRail draw={draw} />}
    </div>
  );
}
