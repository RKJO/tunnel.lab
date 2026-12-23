import { useState } from 'react';
import { defaultKind, kindLabel } from '../data/poseKinds.js';
import { exportPoseSource } from '../poses/store.js';
import { changesLabel } from './PoseTuner.jsx';
import { SaveActions } from './SaveActions.jsx';

/**
 * Karta Pozycji na górze kroku „Pozycja ciała" kolumny edycji (pasek v2, J3): pozycja zaznaczonego
 * waypointu, ile kątów w niej ruszono, kategoria i zapis. Który waypoint jest edytowany, mówi
 * nagłówek kolumny. `hotkey`: tu celuje Ctrl+S (J7).
 *
 * Zapis (A1–A4, `SaveActions`): „Aktualizuj „X”” tylko dla własnej Pozycji z bazy, pole nazwy
 * z „Zapisz nową” zawsze. Kategoria to lista ze słownika z admina (KT7); `onSave(name, kind, show)`
 * dostaje cały obiekt kategorii, bo zapis wysyła i slug, i orientację (KT8).
 *
 * Reset idzie przez `key` na komponencie (`EditColumn`): wybór kategorii i pole nazwy
 * startują od nowa przy innej Pozycji, a suwaki klucza nie ruszają, więc wpisany tekst przeżywa.
 *
 * "Eksportuj plik" daje gotową treść do wklejenia w poses/<orientacja>/ — dopiero tam
 * pozycja staje się wersjonowana w repo.
 */
export function SavePose({ pose, poses, kinds, onSave, changed = 0, tracksCount = 0, onShowTracks, hotkey = false }) {
  const [kind, setKind] = useState(() => defaultKind(pose, kinds).slug);
  const [exported, setExported] = useState(false);
  const chosen = kinds.find((k) => k.slug === kind) ?? defaultKind(pose, kinds);
  // Aktualizować można tylko własną Pozycję z bazy (A3); szkic z katalogu i cudza — tylko jako nową.
  const loaded = pose.custom && pose.mine !== false ? { id: pose.id, name: pose.name, published: pose.published } : null;

  const exportFile = async () => {
    const text = exportPoseSource(pose);
    try {
      await navigator.clipboard.writeText(text);
      setExported('ok');
    } catch {
      console.log(text);
      setExported('fail');
    }
    setTimeout(() => setExported(false), 1600);
  };

  return (
    <section className="card__part" id="card-pose" aria-label="Pozycja w edytorze">
      <div className="card__title">
        <span className="card__lvl">Pozycja</span>
        <p className="card__name" title={pose.name ?? pose.id}>{pose.name ?? pose.id}</p>
        <span className={`pill ${changed ? 'pill--dirty' : ''}`}>{changed ? changesLabel(changed) : 'bez zmian'}</span>
      </div>

      {/* Bez widocznej etykiety (właściciel 2026-09-29): „Door” w liście mówi sam za siebie. */}
      <select className="input input--sm" aria-label="Kategoria pozycji" value={chosen.slug} onChange={(e) => setKind(e.target.value)}>
        {kinds.map((k) => (
          <option key={k.slug} value={k.slug}>
            {kindLabel(k)}
          </option>
        ))}
      </select>
      {!loaded && (
        <p className="panel__note">
          {pose.custom ? 'Zapiszesz ją jako swoją nową.' : 'Zapiszesz ją tylko jako nową.'}
        </p>
      )}
      <SaveActions
        scope="pose"
        loaded={loaded}
        // Trafienia tylko wśród Pozycji z bazy: szkic z katalogu o tej nazwie nie daje „Nadpisz” (A4).
        records={poses.filter((p) => p.custom)}
        onSave={(name, show) => onSave(name, chosen, show)}
        hotkey={hotkey}
        labels={{ create: 'Zapisz nową', field: 'Nazwa pozycji', placeholder: 'np. Sit fly, Back fly, Forward', noun: 'pozycję' }}
      />
      <div className="card__links">
        {tracksCount > 0 ? (
          <button type="button" className="linkbtn" onClick={onShowTracks}>
            Tory tej Pozycji ({tracksCount}) ›
          </button>
        ) : (
          <span className="panel__note">Nie jest jeszcze w żadnym Torze.</span>
        )}
        <button type="button" className="btn btn--sm btn--fit btn--ghost" onClick={exportFile}>
          {exported === 'ok' ? 'Skopiowane' : exported === 'fail' ? 'Nie skopiowano — w konsoli' : 'Eksportuj plik'}
        </button>
      </div>

      {pose.cues.length > 0 && (
        <details className="card__more">
          <summary className="panel__label">Cue&rsquo;y · {pose.cues.length}</summary>
          <ul className="cues">
            {pose.cues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
