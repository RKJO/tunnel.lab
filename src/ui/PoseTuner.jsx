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
 * 27 kontrolek to dużo jak na jeden ekran, stąd grupy zwijane — otwierane po
 * jednej — i blokada symetrii: z nią widać jeden suwak na parę kończyn
 * zamiast dwóch.
 *
 * Linii „Układasz waypoint N z M" tu nie ma, choć suwaki układają właśnie ten
 * waypoint: to prawda przez cały czas, w każdej zakładce, więc stoi nad osią
 * czasu w `TrackBar`, a nie w jednej z nich (właściciel).
 *
 * Cofania tu NIE ma, choć licznik zmian jest: cofanie dotyczy całej edycji —
 * toru i waypointu tak samo jak ciała — więc siedzi w wierszu zakładek
 * `TrackBar`, dostępne z każdej z nich (właściciel).
 */
export function PoseTuner({
  pose,
  changed,
  symmetric,
  onSymmetryToggle,
  onAlignSides,
  onChange,
  onReset,
}) {
  const [copied, setCopied] = useState(false);
  // `null` = wszystkie grupy zwinięte, czyli stan startowy.
  const [openGroup, setOpenGroup] = useState(null);
  const active = TUNABLE_GROUPS.find((g) => g.label === openGroup) ?? null;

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
        Grupy WYMIENIAJĄ się, nie otwierają naraz (właściciel): otwarcie „Ciała"
        zamyka „Tors i głowę". Stąd jeden stan zamiast czterech niezależnych
        `<details>` — przeglądarka nie umie pilnować wyłączności bez `name`,
        a i tak potrzebujemy tu drugiej rzeczy, której `<details>` nie da:
        zawartość otwartej grupy ma iść na CAŁĄ szerokość paska, pod rządkiem
        nagłówków, a nie w wąską kolumnę swojego nagłówka.

        Start bez otwartej grupy — jak dotąd. 27 suwaków naraz to ściana, przez
        którą trzeba przewijać, żeby dojść do czegokolwiek innego; klik w
        otwartą grupę zwija ją z powrotem do tego stanu.
      */}
      {/*
        Nagłówki grup w JEDNYM rządku, zawartość otwartej POD nimi, na całą
        szerokość, w trzech kolumnach (właściciel). Otwarta jest zawsze jedna:
        klik w „Tors i głowę" zamyka „Ciało", klik w otwartą zwija ją z powrotem
        do stanu startowego, w którym nie widać żadnego z 27 suwaków.

        To NIE jest `<details>`, choć wygląda identycznie (ta sama klasa
        `.group__head`, ten sam znacznik ▸/▾). `<details>` trzyma nagłówek
        i zawartość razem, a tu muszą wylądować w różnych wierszach siatki;
        `display: contents` tego nie ratuje, bo Chromium wkłada zawartość
        w wewnętrzne `::details-content` i to ono, nie suwaki, staje się
        elementem siatki. Przycisk z `aria-expanded` jest dla czytnika ekranu
        równie czytelny, a układ wychodzi bez walki z pseudoelementem.
      */}
      <div className="group-heads">
        {TUNABLE_GROUPS.map((group) => (
          <button
            key={group.label}
            type="button"
            className={`group__head ${openGroup === group.label ? 'group__head--on' : ''}`}
            aria-expanded={openGroup === group.label}
            onClick={() => setOpenGroup((g) => (g === group.label ? null : group.label))}
          >
            {group.label}
          </button>
        ))}
      </div>

      {active && (
        <div className="tuner tuner--cols">
          {active.controls.map((control) =>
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
      )}

      <div className="panel__row">
        <button type="button" className="btn btn--sm" onClick={copy}>
          {copied === 'ok' ? 'Skopiowane' : copied === 'fail' ? 'Nie skopiowano — w konsoli' : 'Kopiuj wartości'}
        </button>
        <button type="button" className="btn btn--sm" onClick={onReset} disabled={changed === 0}>
          Reset
        </button>

        {/*
          Przełącznik stron NA DOLE, po prawej (właściciel). Nad suwakami
          zabierał pierwsze miejsce w zakładce czemuś, co ustawia się raz na
          figurę, a nie przy każdym ruchu. „Wyrównaj strony" jedzie razem z nim:
          to ta sama sprawa — co robią lewa i prawa — i zostawiony sam na górze
          wisiałby bez kontekstu.
        */}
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
