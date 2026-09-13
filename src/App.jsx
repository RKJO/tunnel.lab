import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Scene } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { useHistory } from './ui/useHistory.js';
import { VIEWS, JUDGE_VIEWS } from './scene/CameraRig.jsx';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import {
  applyOverrides,
  setAngle,
  setGroupAngles,
  shiftGroupAngles,
  collapseSides,
} from './poses/tunable.js';
import { useLibrary } from './ui/useLibrary.js';
import {
  emptyClip,
  moveKey,
  appendKey,
  removeKey,
  setClosed,
  setKeyHeading,
  frontDeg,
  flightLimit,
  clipSize,
  scaleClipTo,
  keyLimit,
  tuneKey,
  clearPoseFromClip,
  setKeyPose,
  setKeyTune,
  applyKeyToAll,
  poseIdAt,
  insertPattern,
  bakeOrientation,
  setKeyPoseTurned,
} from './anim/clip.js';
import { aimAtAxis, alongPath, headingAt } from './anim/orientation.js';
import { PATTERNS } from './anim/patterns.js';
import { useClipPlayer } from './ui/useClipPlayer.js';
import { LoginGate } from './ui/LoginGate.jsx';

function Studio({ onAuthProblem }) {
  const [view, setView] = useState('free');
  const [showShell, setShowShell] = useState(true);
  // Sidelines, Centreline i Ringi z reguł FAI. Domyślnie wyłączone — na
  // briefingu dla pierwszego lotu tylko przeszkadzają.
  const [showCompetition, setShowCompetition] = useState(false);
  // Uchwyty pozowania i tor lotu chowają się osobno: pierwsze zaśmiecają
  // sylwetkę, drugi komorę. Jeden wspólny przycisk zmuszałby do gaszenia
  // jednego, żeby zobaczyć drugie.
  const [handles, setHandles] = useState(true);
  const [showPath, setShowPath] = useState(true);
  const [follow, setFollow] = useState(false);

  // Drgania domyślnie wyłączone — model ma stać spokojnie, dopóki nie każe się
  // mu lecieć. Działają też w locie, bo to one sprawiają, że lot wygląda jak lot.
  const [wind, setWind] = useState(0);


  /*
   * Zapisane pozycje i tory — katalog z API, zapisy, kopie awaryjne i bannery
   * mieszkają w `useLibrary`. Tutaj zostaje tylko to, co dotyka edytora.
   */
  const library = useLibrary({ onAuthProblem });
  const { custom, tracks } = library;

  /**
   * Edytowany stan pod historią: która pozycja jest oglądana i jej nadpisania.
   *
   * Nadpisania są per pozycja, żeby przełączenie i powrót nie gubiło strojenia.
   * To fragment pozy (`{ body, joints }`), a nie mapa ścieżek — inaczej nie da
   * się zapisać "lewa ręka inaczej niż prawa".
   *
   * `poseId` siedzi w tej samej migawce, więc cofnięcie wraca do pozycji, przy
   * której ta zmiana powstała — inaczej Ctrl+Z ruszałby czymś niewidocznym.
   */
  const edit = useHistory({ poseId: DEFAULT_POSE_ID, clip: emptyClip() });
  const { poseId, clip } = edit.value;

  // Przełączenie pozycji nie jest edycją, więc nie zostawia wpisu w historii.
  const setPoseId = (id) => edit.replace((v) => ({ ...v, poseId: id }));

  const [symmetric, setSymmetric] = useState(true);

  /*
   * Tor lotu. Klip siedzi w tej samej migawce co poza, więc Ctrl+Z cofa jedną
   * historią i przeciągnięcie klatki, i ruch suwaka — użytkownik ma jeden stos,
   * nie dwa rozjeżdżające się.
   *
   * Zaznaczenie klatki NIE jest edycją i nie idzie do historii. Jest przycinane
   * przy odczycie, bo cofnięcie może skrócić listę klatek pod spodem.
   */
  /*
   * Ostatnio zapisany albo wczytany tor — punkt odniesienia dla ostrzeżenia
   * przed zamknięciem karty. Porównujemy TOŻSAMOŚĆ: każda edycja klipu tworzy
   * nowy obiekt, więc równość referencji znaczy "nic się nie zmieniło od zapisu".
   */
  // Który zapisany tor siedzi teraz w edytorze — po to, żeby zapis umiał
  // powiedzieć, czy aktualizuje go, czy tworzy nowy rekord obok.
  const [loadedTrackId, setLoadedTrackId] = useState(null);
  const savedClip = useRef(null);
  const startClip = useRef(null);
  if (startClip.current === null) startClip.current = clip;

  const [selected, setSelected] = useState(0);
  const selectedKey = Math.min(selected, clip.keys.length - 1);

  const player = useClipPlayer();

  // Zaznaczenie klatki przestawia czas na jej moment. Dzięki temu flyer stoi
  // dokładnie na uchwycie, który trzymasz — jedno źródło pozycji, bez osobnego
  // trybu "statyczny".
  const selectKey = (i) => {
    setSelected(i);
    player.seek(clip.keys[i]?.t ?? 0);
  };

  const editClip = (fn, key) => edit.commit((v) => ({ ...v, clip: fn(v.clip) }), key);

  /*
   * Zacisk liczy się z sylwetki TEJ klatki, nie z pozy w panelu: strojenie
   * klatki potrafi sięgać dalej — zmierzone do 98 mm — więc wspólna granica
   * pozwalałaby postawić klatkę o tyle za blisko szyby.
   *
   * Zostaje granica ZACHOWAWCZA, bez podawania pozy. Promień kierunkowy
   * (`radiusFor`) bywa luźniejszy i opiera się na zgadywanym kierunku "na
   * zewnątrz" — przy przeciąganiu klatki to za dużo zaufania do estymaty,
   * a ceną pomyłki jest sylwetka w szybie.
   */
  const moveSelected = (index, at) =>
    editClip((c) => moveKey(c, index, at, keyLimit(c, index, poseOf, pose)), `key|${index}`);
  const addKey = () => {
    editClip(appendKey);
    setSelected(clip.keys.length);
  };
  const dropKey = () => {
    editClip((c) => removeKey(c, selectedKey));
    setSelected(Math.max(0, selectedKey - 1));
  };

  const [patternPeriod, setPatternPeriod] = useState(4);

  /*
   * Ile klatek stawia wzorzec. 12 to zmierzona gęstość na obrót (1,7 mm
   * odchyłki od okręgu), ale gęściej znaczy też WIĘCEJ MIEJSC na ułożenie
   * ciała wzdłuż toru — a o to chodzi przy figurach, gdzie sylwetka zmienia
   * się w locie.
   */
  // 'replace' zastępuje cały tor, 'insert' wpina wzorzec za zaznaczoną klatką.
  const [patternMode, setPatternMode] = useState('replace');
  const [patternKeys, setPatternKeys] = useState(12);

  /*
   * Strojenie ma jeden adres: KLATKA, na której stoisz.
   *
   * Był tu przełącznik "pozycja / klatka", ale domyślny tor ma jedną klatkę —
   * czyli tryb nie robił żadnej różnicy, dopóki nie powstał tor, a przy torze
   * klatka i tak jest uczciwszym celem. Nazwaną pozycję poprawia się dziś tak:
   * ułóż sylwetkę na klatce i zapisz ją albo rozprowadź po torze.
   */

  // Wzorce wchodzą w maksymalnym rozmiarze, jaki komora mieści przy ich zwrocie
  // — figura zawodnicza wykorzystuje całą szerokość tunelu. Zmniejsza się je
  // potem suwakiem, który skaluje już wpisane klatki.
  /*
   * Wzorzec albo zastępuje tor, albo wpina się w niego od zaznaczonej klatki.
   * Drugie jest tym, po co wzorce w ogóle są: "do przodu i do tyłu", a w środku
   * Eagle wyprowadzony w górę i z powrotem. Kotwicą jest DOWOLNA klatka, nie
   * tylko ostatnia — stąd wstawianie, a nie doklejanie na koniec.
   */
  const applyPattern = (pattern) => {
    const made = pattern.make({
      period: patternPeriod,
      keys: patternKeys,
      limit,
      pose,
      ...pattern.options,
    });
    if (patternMode === 'insert') {
      editClip((c) => insertPattern(c, selectedKey, made, limit));
      // Zaznaczenie zostaje na kotwicy: stamtąd rusza się wstawiony odcinek.
      return;
    }
    editClip(() => made);
    setSelected(0);
    player.seek(0);
  };

  // Suwak jest bezwzględny: podaje docelową wielkość toru, nie mnożnik. Klucz
  // sklejania sprawia, że całe przeciągnięcie to jeden krok cofnięcia.
  const scaleTrack = (size) => editClip((c) => scaleClipTo(c, size, limit, pose), 'scale');

  // Przypisanie pozycji do klatki. Stąd biorą się przejścia w locie: klatka 1
  // belly, klatka 2 back, a obrót między nimi liczy się z toru.
  const assignPose = () => editClip((c) => setKeyPoseTurned(c, selectedKey, base.id, poseOf));

  /*
   * Klik w pozycję w katalogu KŁADZIE ją na zaznaczonej klatce, nie tylko
   * przełącza podgląd.
   *
   * Dopóki klatka bez własnego `poseId` brała sylwetkę z panelu, samo przełączenie
   * wyglądało jak przypisanie i tak też było używane. Po wprowadzeniu dziedziczenia
   * klatka bierze pozycję z poprzedniego punktu zmiany, więc przełączenie panelu
   * przestało być na niej widoczne — a to jest ten jeden ruch, który ma działać:
   * stoję na siódmej, klikam back-fly, od siódmej leci back-fly.
   *
   * Jeden `commit` zamiast `replace` + `editClip`, żeby Ctrl+Z cofał to jako
   * JEDNĄ zmianę, a nie zostawiał przypisania bez przełączonego panelu.
   */
  const choosePose = (id) =>
    edit.commit((v) => ({ ...v, poseId: id, clip: setKeyPoseTurned(v.clip, selectedKey, id, poseOf) }));
  const clearPose = () => editClip((c) => setKeyPoseTurned(c, selectedKey, null, poseOf));

  const toggleLoop = () => editClip((c) => setClosed(c, !c.closed));
  /*
   * Suwak kursu zapisuje kąt w KLATCE TORU: w którą stronę flyer patrzy, to dana
   * toru, a ułożenie ciała — dana pozycji. Klucz historii skleja jedno
   * przeciągnięcie w jeden krok Ctrl+Z, tak jak przy strojeniu.
   */
  const changeKeyHeading = (_control, _side, value) =>
    editClip((c) => setKeyHeading(c, selectedKey, value), `heading|klatka${selectedKey}`);

  /*
   * Rozłożenie orientacji wzdłuż toru — to samo, co robią generatory, tylko
   * ręcznie. Idzie przez `editClip`, więc cofa je Ctrl+Z jak każdą inną edycję.
   *
   * ponytail: działa na CAŁYM torze, bo panel ma jedną zaznaczoną klatkę, a nie
   * zakres. Zawężenie do zakresu dopisze się, gdy zaznaczanie zakresu powstanie —
   * `aimAtAxis` i `alongPath` biorą `from`/`to` od początku.
   */
  // Przód pozycji klatki: back patrzy głową w przeciwną stronę niż belly, więc
  // „głową do osi" wymaga dla niej innego kursu.
  const frontOf = (c, i) => frontDeg(poseOf(c, i) ?? pose);
  const spreadOrientation = (mode) =>
    editClip(
      (c) =>
        mode === 'tangent'
          ? alongPath(c, { frontOf })
          : aimAtAxis(c, { away: mode === 'outface', frontOf }),
      `orientacja|${mode}`
    );

  // Po migracji `import_poses` bazowe pozycje z `POSES` istnieją też w bazie
  // pod tym samym id. Baza wygrywa — to ona ma przycisk usuwania, a druga
  // kopia z bundla dawałaby duplikat klucza i martwy wpis bez tego przycisku.
  const catalogue = useMemo(
    () => [...POSES.filter((p) => !custom.some((c) => c.id === p.id)), ...custom],
    [custom],
  );
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const pose = base;

  // Dokąd wolno lecieć TĄ sylwetką. Zasięg liczony osobno w poziomie i w dół,
  // więc w pozycjach pionowych da się podlecieć bliżej szyby niż w poziomych —
  // nogi idą tam w dół, a nie na boki.
  const limit = useMemo(() => flightLimit(pose), [pose]);

  /*
   * Pozycje gotowe do przypisania klatkom, po jednej TOŻSAMOŚCI na identyfikator.
   * Bez tej mapy `applyOverrides` tworzyłby nowy obiekt przy każdej klatce
   * animacji, a wtedy cache'e liczone po tożsamości pozy (zasięg sylwetki,
   * kierunek celujący) budowałyby rig sześćdziesiąt razy na sekundę.
   */
  const posesById = useMemo(
    () => new Map(catalogue.map((entry) => [entry.id, entry])),
    [catalogue]
  );

  /*
   * Pozycja klatki = jej pozycja katalogowa z nałożonym `tune`.
   *
   * Cache po tożsamości OBIEKTU `tune`, nie klatki. Różnica jest mierzalna:
   * "zastosuj do wszystkich" daje wszystkim klatkom to samo strojenie, więc po
   * kluczu-klatce powstawało 48 osobnych obiektów pozy, a cache'e liczone po
   * tożsamości pozy (zasięg sylwetki, kierunek celujący) budowały 48 rigów
   * zamiast jednego. Klatki i strojenia są niezmienne — `setKeyTune` podmienia
   * obiekt, nigdy go nie grzebie — więc wspólna referencja znaczy wspólną pozę.
   */
  const tunedPoses = useRef(new WeakMap());
  const poseOf = useCallback(
    (clip, index) => {
      const at = poseIdAt(clip, index);
      /*
       * Pozycja z panelu jest tu OSTATNIĄ deską ratunku, nie regułą: wchodzi
       * wyłącznie dla klatek leżących przed pierwszym punktem zmiany w torze,
       * którego nikt jeszcze nie zapisał (`emptyClip` nie ma żadnej pozycji).
       * Bez tego świeży edytor pokazywałby flyera bez sylwetki. Zapisany tor
       * nigdy tu nie trafia — zapis stempluje pierwszą klatkę.
       */
      if (!at) return pose;
      const base = posesById.get(at.poseId) ?? null;
      if (!base || !at.tune) return base;

      const cached = tunedPoses.current.get(at.tune);
      if (cached && cached.base === base) return cached.pose;

      const tunedPose = applyOverrides(base, at.tune);
      tunedPoses.current.set(at.tune, { base, pose: tunedPose });
      return tunedPose;
    },
    [posesById, pose]
  );

  /*
   * Sylwetka, którą właśnie widać i którą ruszają suwaki: klatka z jej
   * strojeniem, a dopóki klatka nie ma własnej pozycji — ta z panelu. Pierwszy
   * ruch suwaka przypina ją do klatki (`tuneKey`).
   */
  const activeKey = clip.keys[selectedKey];
  const activeKeyPose = poseOf(clip, selectedKey);
  const tuningPose = activeKeyPose ?? pose;

  /** Zakresy suwaków położenia dotyczą zaznaczonej klatki, więc i jej sylwetki. */
  const selectedLimit = useMemo(
    () => keyLimit(clip, selectedKey, poseOf, pose),
    [clip, selectedKey, poseOf, pose]
  );
  const changed = countAngles(activeKey?.tune);

  /** Każdy ruch suwaka układa TĘ klatkę — i przypina jej pozycję, jeśli nie ma. */
  const editTuning = (fn, key) =>
    editClip(
      (c) => tuneKey(c, selectedKey, base.id, fn(c.keys[selectedKey].tune ?? {})),
      key
    );

  // Klucz sklejania: przeciągnięcie JEDNEGO suwaka ma być jednym krokiem
  // cofnięcia, ruszenie następnego zaczyna nowy.
  // Suwak kończyny bez strony to tryb "razem": obie strony dostają tę samą
  // zmianę, więc ułożenie robione osobno zostaje.
  const setParam = (control, side, value) =>
    editTuning(
      (t) =>
        control.sided && !side
          ? shiftGroupAngles(tuningPose, t, control.group, null, { [control.angle]: value })
          : setAngle(t, control, side, value),
      `${control.path}|${side ?? ''}|klatka${selectedKey}`
    );

  // Chwytanie kończyny rusza kilkoma kątami naraz, ale zapisuje je w to samo
  // miejsce co suwaki — jedna wartość, dwa sposoby ustawiania. Bez klucza:
  // całe przeciągnięcie obejmuje gest z PoseHandles.
  const aimParam = (group, side, angles) =>
    editTuning((t) =>
      symmetric && side
        ? shiftGroupAngles(tuningPose, t, group, side, angles)
        : setGroupAngles(t, group, side, angles)
    );

  // Przełącznik nie rusza pozy: po "razem" kończyny zostają tak, jak stały.
  const toggleSymmetry = () => setSymmetric((on) => !on);

  // Wyrównanie jest osobnym, świadomym krokiem — i idzie przez historię.
  const alignSides = () => editTuning((t) => collapseSides(tuningPose, t));

  // Schowanie linii zabiera przyciski ujęć sędziowskich, więc kamera nie mogłaby
  // z nich wyjechać: żaden widok nie byłby podświetlony, a jedyną drogą powrotu
  // byłoby ponowne włączenie linii.
  // Wejście w ujęcie sędziowskie wyłącza śledzenie — inaczej przycisk byłby
  // włączony, a kamera i tak by stała, czyli panel kłamałby o stanie.
  const changeView = (next) => {
    if (JUDGE_VIEWS[next]) setFollow(false);
    setView(next);
  };

  const toggleCompetition = () => {
    if (showCompetition && JUDGE_VIEWS[view]) setView('free');
    setShowCompetition((v) => !v);
  };

  /** Zdejmuje ułożenie z tej klatki. Przypisana pozycja zostaje. */
  const resetPose = () => editClip((c) => setKeyTune(c, selectedKey, null));

  /*
   * Sylwetka z zaznaczonej klatki rozchodzi się na cały tor. Stąd bierze się
   * "ułóż ciało raz na gotowym kursie" — kurs już jest, zmienia się to, jak
   * postać na nim leży. Idzie przez historię, więc Ctrl+Z cofa.
   */
  const spreadKeyToAll = () => editClip((c) => applyKeyToAll(c, selectedKey));
  const spreadKeyForward = () =>
    editClip((c) => applyKeyToAll(c, selectedKey, { from: selectedKey }));

  const savePose = async (name, category) => {
    // `library.savePose` rzuca przy niepowodzeniu (kopia awaryjna i banner są
    // jej sprawą) — edytor rusza się wyłącznie po udanym zapisie.
    const id = await library.savePose({ name, category, pose: tuningPose });
    /*
     * Ułożenie wjechało do zapisanej pozycji, więc klatka przechodzi na nią
     * i zostaje BEZ strojenia — inaczej to samo wygięcie byłoby policzone
     * drugi raz, raz w pozycji i raz w nadpisaniu.
     *
     * Idzie przez `replace`, nie `commit`: zapis nie jest edycją i nie ma
     * zostawiać wpisu. Inaczej Ctrl+Z tuż po zapisie cofa do STAREJ pozycji,
     * czyli po cichu wyprowadza z tej, którą się właśnie zapisało.
     */
    edit.replace((v) => ({
      ...v,
      poseId: id,
      clip: setKeyTune(setKeyPose(v.clip, selectedKey, id), selectedKey, null),
    }));
  };

  const removePose = async (id) => {
    // Odmowa (409, błąd sieci) zostaje w bibliotece jako banner — edytor
    // sprząta po usunięciu tylko wtedy, gdy naprawdę do niego doszło.
    if (!(await library.removePose(id))) return;
    // Klatki nie mogą zostać z odniesieniem do nieistniejącej pozycji — patrz
    // `clearPoseFromClip`. Idzie przez historię, więc Ctrl+Z cofa i skasowanie,
    // i jego skutek na torze.
    editClip((c) => clearPoseFromClip(c, id));
    if (id === poseId) setPoseId(DEFAULT_POSE_ID);
  };

  /*
   * Tor pod nazwą. Wczytanie idzie przez historię (`editClip`), więc Ctrl+Z
   * wraca do toru, który był przed wczytaniem — inaczej jedno kliknięcie
   * kasowałoby nieodwracalnie ułożoną figurę.
   *
   * Ten sam kształt co `savePose`: kopia awaryjna na nieudany zapis, banner,
   * ponowienie — tor jest droższym artefaktem niż pozycja, nie ma zostać bez
   * żadnego z tych trzech.
   */
  const saveTrack = async (name) => {
    const id = await library.saveTrack({ name, clip, poseId: pose.id });
    // Zapisany tor staje się tym wczytanym: kolejne kliknięcie ma mówić
    // "Aktualizuj", a nie "Nadpisz" własną pracę sprzed sekundy.
    setLoadedTrackId(id);
    savedClip.current = clip;
  };

  const loadTrack = (saved) => {
    /*
     * Wypalenie starego kształtu — jedyne miejsce, gdzie tor z bazy trafia do
     * edytora. Tor sprzed tej zmiany trzymał orientację w regule `facing`,
     * liczonej przy rysowaniu z pozycji; tutaj staje się kątami na klatkach,
     * raz. Tor w nowym kształcie przechodzi nietknięty.
     *
     * `savedClip` wskazuje na WYPALONY tor, nie na ten z bazy: wypalenie
     * niczego nie zmienia w wyglądzie, więc nie ma powodu udawać, że użytkownik
     * ma niezapisane zmiany. Nowy kształt wejdzie do bazy przy najbliższym
     * prawdziwym zapisie.
     */
    const ready = bakeOrientation(saved, poseOf);
    setLoadedTrackId(saved.id);
    editClip(() => ready);
    savedClip.current = ready;
    setSelected(0);
    player.seek(0);
  };

  /*
   * Niezapisana praca ginie razem z kartą, a przygotowanie briefingu to
   * kilkanaście ruchów suwakami. Pilnujemy CAŁEGO toru — klatek, ich ułożeń,
   * pętli i zwrotu — a nie licznika zmian zaznaczonej klatki: ten spada do zera
   * po kliknięciu w sąsiednią klatkę i ostrzeżenie znikało w połowie roboty.
   *
   * Pusty tor startowy nie jest pracą, więc nie ostrzegamy o samym wejściu.
   */
  useEffect(() => {
    // Świeży edytor: nietknięty to dokładnie tor startowy. Liczba klatek nie
    // wystarcza — strojenie jedynej klatki też jest pracą do stracenia.
    const untouched = clip === (savedClip.current ?? startClip.current);
    if (untouched) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [clip]);

  // Ctrl+Z / Ctrl+Shift+Z. Pole nazwy pozycji ma własne cofanie w przeglądarce,
  // więc przy wpisywaniu tekstu skrót zostawiamy w spokoju.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      if (e.shiftKey) edit.redo();
      else edit.undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [edit.undo, edit.redo]);

  return (
    <div className="app">
      <Canvas
        shadows
        // Sufit na 2 — na telefonach z DPR 3 render byłby 2,25x droższy bez
        // widocznego zysku.
        dpr={[1, 2]}
        camera={{ position: VIEWS.free.position, fov: 50, near: 0.1, far: 100 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Scene
          pose={pose}
          shaped={tuningPose}
          clip={clip}
          selectedKey={selectedKey}
          onKeySelect={selectKey}
          onKeyMove={moveSelected}
          view={view}
          showShell={showShell}
          showCompetition={showCompetition}
          wind={wind}
          player={player}
          poseOf={poseOf}
          follow={follow}
          handles={handles}
          showPath={showPath}
          onAim={aimParam}
          onGestureStart={edit.beginGesture}
          onGestureEnd={edit.endGesture}
        />
      </Canvas>

      {/* role="alert": bannery mają być zaanonsowane przez czytnik ekranu od razu. */}
      {library.pending && (
        <div className="warning" role="alert">
          <p>
            {library.retryFailed
              ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
              : `Poprzedni zapis „${library.pending.name}” nie doszedł do serwera.`}
          </p>
          <button className="btn btn--sm" onClick={library.retryPoseSave}>
            Ponów zapis
          </button>
        </div>
      )}

      {library.pendingTrack && (
        <div className="warning" role="alert">
          <p>
            {library.retryTrackFailed
              ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
              : `Poprzedni zapis toru „${library.pendingTrack.label}” nie doszedł do serwera.`}
          </p>
          <button className="btn btn--sm" onClick={library.retryTrackSave}>
            Ponów zapis
          </button>
        </div>
      )}

      {library.deleteFailed && (
        <div className="warning" role="alert">
          <p>{library.deleteFailed}</p>
          <button className="btn btn--sm" onClick={library.dismissDeleteFailed}>
            Zamknij
          </button>
        </div>
      )}

      {library.deleteBlockedBy && (
        <div className="warning" role="alert">
          <p>
            Nie można usunąć — pozycja jest użyta w torach: {library.deleteBlockedBy.join(', ')}.
          </p>
          <button className="btn btn--sm" onClick={library.dismissDeleteBlocked}>
            Zamknij
          </button>
        </div>
      )}

      <ControlPanel
        pose={tuningPose}
        poses={catalogue}
        poseId={base.id}
        onPoseChange={choosePose}
        onPoseDelete={removePose}
        onPoseSave={savePose}
        view={view}
        onViewChange={changeView}
        follow={follow}
        onFollowToggle={() => setFollow((v) => !v)}
        showShell={showShell}
        onShellToggle={() => setShowShell((v) => !v)}
        showCompetition={showCompetition}
        onCompetitionToggle={toggleCompetition}
        handles={handles}
        onHandlesToggle={() => setHandles((v) => !v)}
        showPath={showPath}
        onPathToggle={() => setShowPath((v) => !v)}
        wind={wind}
        onWindChange={setWind}
        clip={clip}
        selectedKey={selectedKey}
        onKeySelect={selectKey}
        onKeyMove={moveSelected}
        onKeyAdd={addKey}
        onKeyRemove={dropKey}
        onLoopToggle={toggleLoop}
        keyHeading={headingAt(clip, selectedKey)}
        keyHeadingOwn={Number.isFinite(activeKey?.heading)}
        onKeyHeadingChange={changeKeyHeading}
        onOrientationSpread={spreadOrientation}
        patterns={PATTERNS}
        onPatternInsert={applyPattern}
        patternMode={patternMode}
        onPatternModeChange={setPatternMode}
        patternKeys={patternKeys}
        onPatternKeysChange={setPatternKeys}
        onKeySpread={spreadKeyToAll}
        onKeySpreadForward={spreadKeyForward}
        tunedKeyNumber={selectedKey + 1}
        keyCount={clip.keys.length}
        tracks={tracks}
        onTrackSave={saveTrack}
        onTrackLoad={loadTrack}
        loadedTrackId={loadedTrackId}
        onTrackDelete={library.removeTrack}
        trackSize={clipSize(clip)}
        onTrackScale={scaleTrack}
        patternPeriod={patternPeriod}
        onPatternPeriodChange={setPatternPeriod}
        limit={limit}
        keyLimit={selectedLimit}
        player={player}
        currentPoseName={base.name ?? base.id}
        onKeyPoseAssign={assignPose}
        onKeyPoseClear={clearPose}
        changed={changed}
        symmetric={symmetric}
        onSymmetryToggle={toggleSymmetry}
        onAlignSides={alignSides}
        onParamChange={setParam}
        onResetPose={resetPose}
        onUndo={edit.undo}
        onRedo={edit.redo}
        canUndo={edit.canUndo}
        canRedo={edit.canRedo}
      />
    </div>
  );
}

/** Ile pojedynczych kątów zostało ruszonych — licznik "N zmian" w panelu. */
function countAngles(fragment) {
  if (!fragment) return 0;
  let n = Object.keys(fragment.body ?? {}).length;
  for (const [group, angles] of Object.entries(fragment.joints ?? {})) {
    if (!angles) continue;
    n +=
      group === 'left' || group === 'right'
        ? Object.values(angles).reduce((s, a) => s + Object.keys(a ?? {}).length, 0)
        : Object.keys(angles).length;
  }
  return n;
}

export default function App() {
  return (
    <LoginGate>{(recheck) => <Studio onAuthProblem={recheck} />}</LoginGate>
  );
}
