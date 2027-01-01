import { useState, useMemo, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { FLYER_COLORS } from './scene/Scene.jsx';
import { ControlPanel } from './ui/ControlPanel.jsx';
import { Stage } from './ui/Stage.jsx';
import { EditColumn } from './ui/EditColumn.jsx';
import { FilmPane, useVideoAnalysis } from './ui/VideoTab.jsx';
import { sameFlight } from './ui/videoSync.js';
import { saveFilmFlight } from './data/filmSave.js';
import { useHistory } from './ui/useHistory.js';
import { JUDGE_VIEWS, VIEWS } from './scene/CameraRig.jsx';
import { fitsClose } from './scene/labFrame.js';
import { PARTS } from './scene/handles.js';
import { PoseSliders, focusSliders } from './ui/PoseTuner.jsx';
import { BODY_PARTS } from './scene/bodyParts.js';
import { FORMATION_COUNTS, FORMATION_PRESETS } from './scene/formations.js';
import { AUDIENCE_AT, FLIGHT_ALTITUDE } from './scene/dimensions.js';
import { POSES, DEFAULT_POSE_ID } from './poses/index.js';
import { poseDiff } from './poses/diff.js';
import {
  BODY_PART,
  applyOverrides,
  setAngle,
  setGroupAngles,
  shiftGroupAngles,
  collapseSides,
} from './poses/tunable.js';
import { useLibrary } from './ui/useLibrary.js';
import { slugTaken, ownHit, planTrackSaves, foreignDraft } from './data/saveMode.js';
import { followLeader, offLeaderFlyers, trackStates } from './anim/formation.js';
import {
  emptyClip,
  moveWaypoint,
  appendWaypoint,
  setClosed,
  setWaypointHeading,
  frontDeg,
  flightLimit,
  clipSize,
  scaleClipTo,
  waypointLimit,
  tuneWaypoint,
  clearPoseFromClip,
  setWaypointPose,
  setWaypointTime,
  setWaypointTune,
  applyWaypointToAll,
  poseIdAt,
  insertPattern,
  bakeOrientation,
  setWaypointPoseTurned,
  defineClip,
} from './anim/clip.js';
import { aimAtAxis, alongPath, headingAt, wrap } from './anim/orientation.js';
import {
  SMOOTH_PARTS,
  moveWaypoints,
  onlyOn,
  removeWaypoints,
  runsOf,
  shiftWaypointTimes,
  smoothWaypoints,
  turnWaypoints,
} from './anim/section.js';
import { followsPattern, narrowest, patternLine, readSnake, referenceSnake, snakeFlight, tightest } from './anim/reference.js';
import { headingTo } from './anim/facing.js';
import { PATTERNS } from './anim/patterns.js';
import { useDrawing } from './ui/useDrawing.js';
import { useClipPlayer } from './ui/useClipPlayer.js';
import { usePoseOf } from './ui/usePoseOf.js';
import { pickWith } from './ui/waypointPick.js';
import { LoginGate } from './ui/LoginGate.jsx';
import { bookingUrl, forcedViewer, libraryUrl, orientationLabel, parse as parseLink, viewerQuery } from './ui/deepLink.js';
import { t as tx } from './i18n.js';
import { capturePhoto, captureStill } from './scene/videoExport.js';
import { playerSettings, uploadCover, uploadVoucherPhoto } from './data/repo.js';
import { clockBounds } from './scene/clock.js';
import { ExportDialog } from './ui/ExportDialog.jsx';
import { bakeSequence, throughCenter } from './anim/sequence.js';
import {
  insertStep,
  repeatWithMirror,
  canRepeat,
  toggleMirror,
  moveStep,
  removeStep,
  revertStep,
  applyToRepeats,
} from './anim/sequenceSteps.js';
import { orientationOf } from './poses/schema.js';
import {
  stepMode,
  emptySequence,
  sequenceFromRecord,
  enterStepValue,
  leaveStepValue,
  liveTouched,
  stepAt,
} from './ui/sequenceMode.js';
import { usePanelState, STEP_OF } from './ui/usePanelState.js';
import { buildGraph, recordId, startPose, usedBy } from './data/relations.js';
import { notesOf } from './data/notes.js';
import { KIND, LEVEL_WORD, hiddenParts, reviewState, shownUsers } from './data/review.js';
import { read, write } from './data/store.js';
import { SCENERY_KEY, normalizeScenery } from './scene/sky.js';
import { DEFAULT_HELMET, HELMET_KEY, loadAvatars, saveAvatars, viewerAvatar } from './scene/avatars.js';
import { NAWIEW_MAX } from './scene/windIdle.js';

/** Pozycja, z jaką nowy flyer wchodzi do formacji — ta sama, co `DEFAULT_POSE_ID`. */
const DEFAULT_POSE = POSES.find((p) => p.id === DEFAULT_POSE_ID);

/**
 * Kurs, przy którym `pose` stojąca w `at` (plus `offset`, czyli jej
 * WŁASNE miejsce w szyku) patrzy prosto w oś tunelu — wspólna wersja dla
 * nowego flyera (`DEFAULT_FLYER`) i dla flyera, który zostaje w formacji,
 * ale dostaje NOWE miejsce w szyku (`setFormationCount`) — patrz tam.
 *
 * Solo stoi DOKŁADNIE na osi, więc nie ma czego celować i kurs zostawał zerowy,
 * czyli przypadkowy względem widza. Teraz spada wtedy na drugi cel: widza na
 * Centreline, gdzie startuje kamera swobodna. Flyer wita instruktora twarzą,
 * a nie plecami (właściciel 2026-09-23).
 */
const entryHeading = (pose, at, offset, fallback = 0) => {
  const world = { x: at.x + offset.x, y: at.y, z: at.z + offset.z };
  const toAxis = headingTo(pose, world, { x: 0, y: world.y, z: 0 });
  if (toAxis !== null) return toAxis;
  return headingTo(pose, world, { x: AUDIENCE_AT.x, y: world.y, z: AUDIENCE_AT.z }) ?? fallback;
};

/**
 * Nowy flyer w formacji: pusty tor, domyślna pozycja, miejsce w szyku.
 *
 * Domyślny kurs celuje w oś tunelu: przy side-by-side (2-way) to wprost na
 * partnera po drugiej stronie środka, przy diamencie (4-way) każdy patrzy do
 * wspólnego środka, jakby się trzymali za ręce — właściciel poprosił o to
 * jako domyślne ustawienie formacji. Dla solo (offset zerowy) flyer STOI
 * w celu, `headingTo` nie ma czego rozwiązać i zostaje kurs 0.
 */
/**
 * Flyer ze świeżym Torem: jeden waypoint w podanej Pozycji, twarzą jak przy wejściu.
 * Door stoi na siatce — biodro na `flightLimit(pose).minY`, czyli dokładnie tam, gdzie
 * najniższy punkt pozy (stopy) dotyka y=0. Pozycje lotne zostają na wysokości
 * `emptyClip` (`FLIGHT_ORIGIN.y`).
 */
const flyerIn = (pose, offset) => {
  const clip = emptyClip();
  const at =
    orientationOf(pose) === 'door'
      ? { ...clip.waypoints[0].at, y: flightLimit(pose).minY }
      : clip.waypoints[0].at;
  const heading = entryHeading(pose, at, offset);
  const grounded = { ...clip, waypoints: [{ ...clip.waypoints[0], at }] };
  return { poseId: pose.id, clip: setWaypointHeading(grounded, 0, heading), offset, dt: 0 };
};

const DEFAULT_FLYER = (offset) => flyerIn(DEFAULT_POSE, offset);

/**
 * Zacisk miejsca w szyku do wnętrza komory — inaczej duży "Bok (x)"/"Głąb (z)"
 * wystawia flyera przez szybę, bez żadnego ostrzeżenia (samo `moveWaypoint` zaciska
 * tor WZGLĘDEM miejsca w szyku, nie samo miejsce). Promień zależny od pozy,
 * tak jak przy waypointach toru (`flightLimit`).
 */
const clampFlyerOffset = (offset, pose) => {
  const room = flightLimit(pose).radius;
  const r = Math.hypot(offset.x, offset.z);
  if (r <= room || r < 1e-9) return offset;
  const k = room / r;
  return { x: offset.x * k, z: offset.z * k };
};

/** Skraca albo wydłuża tablicę do `n`, dopełniając nowe miejsca wartością `fill`. */
const resize = (arr, n, fill) =>
  arr.length === n ? arr : Array.from({ length: n }, (_, i) => arr[i] ?? fill);

// Próg telefonu — ten sam co w tokens.css (`max-width: 720px`).
const PHONE = window.matchMedia('(max-width: 720px)');
// Ten sam próg co układ playera w `tokens.css`: poniżej pasek ikon jest na dole, a kadr z drzwi robi krok w tył.
const NARROW = window.matchMedia('(max-aspect-ratio: 5/4)');
const watchNarrow = (onChange) => {
  NARROW.addEventListener('change', onChange);
  return () => NARROW.removeEventListener('change', onChange);
};
const AXES_KEY = 'tunnel.axes';
const WIND_OFF = { nawiew: 0, bezwladnosc: 0 };
const watchPhone = (onChange) => {
  PHONE.addEventListener('change', onChange);
  return () => PHONE.removeEventListener('change', onChange);
};

/**
 * `viewer` — publiczny player (plan strony, D12): niezalogowany na app.made4.pl dostaje tę samą
 * scenę w trybie „tylko podgląd”, z wyborem awatara i „Umów zajęcia”.
 */
function Studio({ onAuthProblem, viewer: anonymous = false, admin = false, vouchers = false, startUrl = null }) {
  // Niezalogowany albo link ze strony (`player=1`) — ten sam widok oglądającego.
  const [viewer] = useState(() => anonymous || forcedViewer(window.location.search));
  const [view, setView] = useState('free');
  // Rośnie z każdym wyborem ujęcia: drugie kliknięcie w „Swobodną” wraca do jej kadru, choć ujęcie się nie zmienia.
  const [viewChosen, setViewChosen] = useState(0);
  const [showShell, setShowShell] = useState(true);
  const [showAir, setShowAir] = useState(false);
  // Sidelines, Centreline i Ringi z reguł FAI. Domyślnie wyłączone — na
  // briefingu dla pierwszego lotu tylko przeszkadzają.
  const [showCompetition, setShowCompetition] = useState(false);
  // Uchwyty pozowania i tor lotu chowają się osobno: pierwsze zaśmiecają
  // sylwetkę, drugi komorę. Jeden wspólny przycisk zmuszałby do gaszenia
  // jednego, żeby zobaczyć drugie.
  const [handles, setHandles] = useState(false);
  const [showPath, setShowPath] = useState(false);
  const [follow, setFollow] = useState(false);
  // Plan z góry przy playerze: w studiu od razu, widz i telefon włączają go w „Warstwach” (tam zasłania lot).
  // Pamiętany w przeglądarce.
  const [planOff] = useState(() => viewer || PHONE.matches);
  const directionKey = planOff ? 'tunnel.direction.viewer' : 'tunnel.direction';
  const [direction, setDirection] = useState(() => read(directionKey, !planOff));
  const toggleDirection = () => {
    write(directionKey, !direction);
    setDirection(!direction);
  };
  // Awatar per miejsce w szyku (zakładka Szyk) — wygląd, nie edycja toru, więc poza historią
  // i poza zapisem formacji; pamiętany w przeglądarce jak sceneria.
  const [avatars, setAvatars] = useState(loadAvatars);
  const setAvatar = (index, key) => {
    const next = avatars.map((v, i) => (i === index ? key : v));
    setAvatars(next);
    saveAvatars(next);
  };
  const [helmet, setHelmet] = useState(() => read(HELMET_KEY, DEFAULT_HELMET));
  const pickHelmet = (key) => {
    write(HELMET_KEY, key);
    setHelmet(key);
  };
  // Sceneria (spec 2026-10-07): Tunel albo Niebo, pamiętana w przeglądarce (D12).
  const [scenery, setScenery] = useState(() => normalizeScenery(read(SCENERY_KEY)));
  // Wejście w Niebo z samolotu: numer trwającego ujęcia albo 0 (`skok.js`, prowadzi je `Scene`).
  const [jump, setJump] = useState(0);
  const jumps = useRef(0);
  const endJump = useCallback(() => setJump(0), []);
  // Wybrana część w „Jak działa tunel” (publiczny player): numer na przekroju i wiersz listy w panelu.
  const [tunnelPart, setTunnelPart] = useState(0);

  // Wiatr: domyślnie WYŁĄCZONY — model ma stać spokojnie, dopóki nie każe się mu lecieć; drgania
  // działają też w locie, bo to one sprawiają, że lot wygląda jak lot. Przełącznik i suwaki w
  // nagłówku paska edycji (właściciel 14.10: „na bok, żeby można go było wyłączać i włączać");
  // wyłączenie zostawia suwaki, jak były. Suwaki w skali 0–1, nawiew dla sceny × `NAWIEW_MAX`; start
  // 35% ≈ dawne 100%.
  // Turbulencji nie ma (właściciel 14.10: „nic nie daje") — scena dostaje ją jako 0. Jeden obiekt
  // POZA historią undo — to ustawienie sceny, nie edycja.
  // Publiczny player startuje z wiatrem z admina (właściciel 25.10: zawsze 35%, zmienia się go tylko tam).
  const [wind, setWind] = useState({ on: viewer, nawiew: 0.35, bezwladnosc: 0.5 });
  const patchWind = (patch) => setWind((w) => ({ ...w, ...patch }));
  useEffect(() => {
    if (!viewer) return;
    playerSettings()
      .then(({ wind: pct }) => patchWind(pct > 0 ? { on: true, nawiew: Math.min(pct, 100) / 100 } : { on: false }))
      .catch(() => {}); // bez ustawień zostaje domyślne 35%
  }, [viewer]);
  const sceneWind = wind.on ? { nawiew: wind.nawiew * NAWIEW_MAX, bezwladnosc: wind.bezwladnosc } : WIND_OFF;


  /*
   * Zapisane pozycje, tory i formacje — katalog z API, zapisy, kopie awaryjne
   * i bannery mieszkają w `useLibrary`. Tutaj zostaje tylko to, co dotyka
   * edytora.
   */
  const library = useLibrary({ onAuthProblem, withNotes: !anonymous });
  const { custom, tracks } = library;

  /**
   * Edytowany stan pod historią: konfiguracja formacji i N flyerów, każdy ze
   * swoją oglądaną pozycją, nadpisaniami i miejscem w szyku.
   *
   * Jeden wspólny `useHistory` na całą formację — Ctrl+Z cofa ostatnią zmianę
   * niezależnie od tego, którego flyera dotyczyła, tak jak ustalono w 10
   * pytaniach do właściciela (patrz `docs/plan.md`, etap "wielu flyerów").
   *
   * Nadpisania są per pozycja, żeby przełączenie i powrót nie gubiło strojenia.
   * To fragment pozy (`{ body, joints }`), a nie mapa ścieżek — inaczej nie da
   * się zapisać "lewa ręka inaczej niż prawa".
   */
  const edit = useHistory({
    count: 1,
    flyers: [DEFAULT_FLYER(FORMATION_PRESETS[1][0])],
    // Sekwencja i otwarty krok SIEDZĄ w historii (A2, S1): Ctrl+Z cofa tryb razem z danymi.
    sequence: null,
    open: null,
  });
  const { count, flyers, sequence } = edit.value;

  // Który flyer odbiera panel sterowania i klik w scenie — nie jest edycją,
  // więc nie idzie do historii (tak jak dawniej zaznaczenie waypointu).
  // Przycięty W RENDERZE, nie tylko w setterach: Ctrl+Z potrafi zmniejszyć liczbę
  // flyerów (cofnięcie 1→2 albo wejścia w krok 2-way) przy aktywnym P#2, a wtedy
  // `flyers[activeFlyer]` byłoby `undefined` → biały ekran (przegląd planu A2).
  const [activeFlyerRaw, setActiveFlyer] = useState(0);
  const activeFlyer = Math.min(activeFlyerRaw, flyers.length - 1);
  // Zaznaczony waypoint jest WŁASNOŚCIĄ flyera — każdy ma swój tor, więc i swoje
  // miejsce na nim. Też poza historią, z tego samego powodu.
  const [selectedByFlyer, setSelectedByFlyer] = useState([0]);
  /*
   * Kilka waypointów zaznaczonych naraz na Torze aktywnego flyera: `{ flyer, of, list }`, `list` rosnąco, razem
   * z wybranym. Każda zwykła zmiana wyboru (klik, inny Tor, nowy waypoint) gasi je, stąd jedna droga ustawiania
   * `selectedByFlyer`. `of` to liczba waypointów: po cofnięciu usunięcia te same numery znaczą już inne punkty.
   */
  const [several, setSeveral] = useState(null);
  const setSelectedByFlyerRaw = (next) => {
    setSeveral(null);
    setSelectedByFlyer(next);
  };
  // Który zapisany tor siedzi teraz w edytorze KAŻDEGO flyera — po to, żeby
  // zapis formacji wiedział, czy wszystkie sloty wskazują już na coś zapisanego.
  const [loadedTrackIds, setLoadedTrackIds] = useState([null]);
  // Długość pod liczbę flyerów edytora — Ctrl+Z przez wejście w krok cofa `count`, a ids zostają z kroku.
  const trackIds = resize(loadedTrackIds, count, null);
  // Który zapisany rekord formacji jest teraz wczytany — bez tego zapis
  // formacji ZAWSZE wypadał jako "Nadpisz" (patrz `saveFormation`/
  // `loadFormation` niżej), nigdy jako "Aktualizuj", nawet dla formacji
  // właśnie wczytanej albo właśnie zapisanej pod tą samą nazwą.
  const [loadedFormationId, setLoadedFormationId] = useState(null);

  /*
   * Ostatnio zapisany albo wczytany tor KAŻDEGO flyera — punkt odniesienia dla
   * ostrzeżenia przed zamknięciem karty. Porównujemy TOŻSAMOŚĆ: każda edycja
   * klipu tworzy nowy obiekt, więc równość referencji znaczy "nic się nie
   * zmieniło od zapisu". Tablice, bo flyerów jest teraz N, nie jeden.
   */
  const savedClipByFlyer = useRef([]);
  const startClipByFlyer = useRef([]);
  // Przycięcie do aktualnej liczby flyerów — inaczej indeks zwolniony przy
  // zmniejszeniu formacji (np. 4→1) zostawał ze STARĄ referencją klipu. Po
  // powrocie do większej liczby (1→4) nowy, świeży `DEFAULT_FLYER` na tym
  // samym indeksie mylnie wypadał jako "zmieniony od zapisu" względem tej
  // sprzed-zmniejszenia referencji — fałszywe ostrzeżenie o niezapisanej
  // pracy dla flyera, który nigdy nie był edytowany. W efekcie, nie w ciele
  // renderu: nic w tym samym renderze nie czyta tych refów, a poniższa
  // "unsaved" efekt (dalej w pliku) zawsze odpala się po tym.
  // W trybie kroku `flyers` to flyerzy KROKU — odniesienia edytora zostają nietknięte,
  // inaczej krok z mniejszą liczbą flyerów kasował ochronę `beforeunload` edytora.
  const stepOpen = Boolean(edit.value.open);
  useEffect(() => {
    if (stepOpen) return;
    if (startClipByFlyer.current.length > flyers.length) startClipByFlyer.current.length = flyers.length;
    if (savedClipByFlyer.current.length > flyers.length) savedClipByFlyer.current.length = flyers.length;
    flyers.forEach((f, i) => {
      if (startClipByFlyer.current[i] === undefined) startClipByFlyer.current[i] = f.clip;
    });
  }, [flyers, stepOpen]);

  /*
   * Aktywna zakładka kolumny edycji (Pozycja ciała / Tor / Waypoint / Szyk). Stan siedzi tutaj,
   * a nie w `EditColumn`, bo przełącza go RÓWNIEŻ scena: złapanie uchwytu waypointu
   * przerzuca na „Waypoint", złapanie kończyny — na „Pozycja ciała" (`grab` niżej).
   * Start na „Pozycja ciała": od niej zaczyna się praca.
   */
  const [tab, setTab] = useState('cialo');
  // Partia suwaków rozwinięta w „Pozycja ciała" (`null` = zwinięte) — tu, bo od niej zależy, które
  // czerwone uchwyty stoją w scenie.
  const [openGroup, setOpenGroup] = useState(null);
  // Część ciała kliknięta na scenie (`BODY_PARTS`): z partii widać wtedy same jej suwaki. `null` = cała partia.
  const [bodyPart, setBodyPart] = useState(null);
  // Dokąd podjechała kamera po kliku (`at`) i w jakim ujęciu. Bez `at` wraca, a `null` zostawia ją tam, gdzie jest.
  const [focus, setFocus] = useState(null);
  const openSliders = (group, part = null) => {
    setOpenGroup(group);
    setBodyPart(part);
  };
  // Osie suwaków „Ciała" w scenie: włączone, póki właściciel ich nie zgasi przełącznikiem przy „Ciele";
  // wybór pamięta przeglądarka (bez niej działa do odświeżenia).
  const [axesOn, setAxesOn] = useState(() => {
    try {
      return localStorage.getItem(AXES_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const toggleAxes = (on) => {
    setAxesOn(on);
    try {
      localStorage.setItem(AXES_KEY, on ? '1' : '0');
    } catch {
      // zablokowany localStorage: wybór działa do odświeżenia strony
    }
  };
  // Potwierdzenie udanego zapisu Figury: informacja, nie ostrzeżenie — znika sama.
  const [savedNote, setSavedNote] = useState('');
  useEffect(() => {
    if (!savedNote) return undefined;
    const t = setTimeout(() => setSavedNote(''), 8000);
    return () => clearTimeout(t);
  }, [savedNote]);

  /*
   * Biblioteka na telefonie: arkusz otwierany z paska ikon (`ViewerShell`) i zwijany do niego. Na dużym
   * ekranie ta flaga nic nie robi — CSS pokazuje tam panel bezwarunkowo.
   */
  // Kafel „Biblioteka” na ekranie po zalogowaniu (`accounts/start.py`) otwiera ją od razu.
  const [panelOpen, setPanelOpen] = useState(() => new URLSearchParams(window.location.search).has('biblioteka'));
  // Zakładka i zwinięcie panelu bocznego (pasek-boczny, L2/Z5) oraz zwinięcie kolumny edycji —
  // tu, bo przełączają je też akcje edytora.
  const panel = usePanelState();
  // Filtr powiązań biblioteki (R3, R5): stan sesji — nie historia, nie localStorage. Tu, nie w panelu,
  // bo ustawia go też karta Pozycji w kolumnie edycji („Tory tej Pozycji ›").
  const [libraryFilter, setLibraryFilter] = useState(null);
  /**
   * Biblioteka pokazana na powiązaniach rekordu: filtr listy, jej zakładka, a sama biblioteka wyjęta
   * z szyny (filtr na liście, której nie widać, nic by nie dał).
   */
  const showInLibrary = (level, id, to) => {
    setLibraryFilter({ level, id });
    panel.setTab(to);
    panel.setCollapsed(false);
  };

  const [symmetric, setSymmetric] = useState(true);
  // Właściciel: "musimy mieć opcję dodania wszystkich czterech naraz" — ta
  // sama poza (katalog, suwaki, chwytanie w scenie) wchodzi wtedy na WSZYSTKICH
  // flyerów jednym gestem, zamiast klikania po kolei. Widoczne i sensowne tylko
  // przy formacji >1 (patrz EditColumn/FlyerSwitch, przełącznik flyera stoi w kolumnie
  // edycji, nie w panelu bocznym), ale nic nie psuje przy 1 — cel
  // wtedy i tak jest jeden.
  const [allFlyers, setAllFlyers] = useState(false);
  const toggleAllFlyers = () => setAllFlyers((on) => !on);

  const player = useClipPlayer();
  // Eksport wideo (spec 2026-10-02): null = okno zamknięte; `job` ≠ null = trwa render (D1).
  const [exp, setExp] = useState(null);
  // Tryb „Okładka”: na scenie ramka 4:5, czyli przyszła okładka; `coverNote` = wynik zapisu, `coverSaving` = zapis w toku.
  const [coverMode, setCoverMode] = useState(false);
  const [coverNote, setCoverNote] = useState(null);
  const [noteText, setNoteText] = useState({});
  const [noteSaving, setNoteSaving] = useState(false);
  const [reelSaving, setReelSaving] = useState(false);
  // „Zdjęcie na voucher”: `null` albo { format, saving, note }. Scena bez linii i uchwytów, płótno w rozmiarze zdjęcia.
  const [photo, setPhoto] = useState(null);
  // Miejsce na otwarty rekord w górnym rzędzie: daje je `CameraStrip`, wypełnia `EditColumn`.
  const [recordSlot, setRecordSlot] = useState(null);
  const [coverSaving, setCoverSaving] = useState(false);
  // `state.get` z R3F — eksport krokuje scenę i czyta płótno spoza <Canvas>.
  const r3f = useRef(null);

  // Nawigacja Sekwencji — poza historią (S1): co widać i który krok jest zaznaczony.
  const [seqView, setSeqView] = useState('sequence');
  const [seqSel, setSeqSel] = useState(0);
  // Przycięty W RENDERZE (jak `activeFlyer`): Ctrl+Z potrafi skrócić listę kroków pod zaznaczeniem.
  const sel = Math.max(0, Math.min(seqSel, (sequence?.steps.length ?? 1) - 1));
  // Kroki ostatnio zapisane albo wczytane — S7 porównuje TOŻSAMOŚĆ tablicy.
  const [seqSaved, setSeqSaved] = useState(null);
  // Licznik „Nowa/otwórz/zamknij" w kluczu panelu: niezapisana Sekwencja nie ma id, a formularz ma się wyczyścić (E2).
  const [seqEpoch, setSeqEpoch] = useState(0);
  // Nazwa podpowiadana Sekwencji z generatora rund (etap B, D13) — każde inne otwarcie ją czyści.
  const [seqDraft, setSeqDraft] = useState('');
  // loadedTrackIds/loadedFormationId sprzed wejścia w krok — wracają przy wyjściu (S3).
  const [returnIds, setReturnIds] = useState(null);
  const mode = stepMode(edit.value, seqView);
  const isPhone = () => PHONE.matches;
  /*
   * „Tylko podgląd": scena na całe okno i nakładka `ViewerShell`, bez kolumny edycji, bez zapisu
   * i bez uchwytów w scenie. Tak wygląda publiczny player i Lab na telefonie (30.12) — jedna flaga,
   * którą dostają `Stage` i `ControlPanel`; telefon ma do tego Bibliotekę w arkuszu. Ze sklepu, nie z jednorazowego odczytu: obrót telefonu
   * albo zwężenie okna zmienia układ w CSS i flaga musi pójść za nim.
   */
  const viewOnly = useSyncExternalStore(watchPhone, isPhone) || viewer;
  const phoneLab = viewOnly && !viewer;
  const narrow = useSyncExternalStore(watchNarrow, () => NARROW.matches);

  /** Zmiana konfiguracji formacji — nowy preset dla WSZYSTKICH slotów, ale
   *  flyerzy, którzy zostają (np. 0 i 1 przy 2→4), zatrzymują swoją pozycję
   *  i tor. Idzie przez historię: skurczenie 4→1 kasuje pracę trzech flyerów,
   *  a to dokładnie ten rodzaj zmiany, który ten kod już kieruje przez Ctrl+Z
   *  (patrz `loadTrack`). */
  const setFormationCount = (n) => {
    leaveStep();
    edit.commit((v) => {
      const preset = FORMATION_PRESETS[n];
      const nextFlyers = preset.map((offset, i) => {
        const existing = v.flyers[i];
        if (!existing) return DEFAULT_FLYER(offset);
        // Flyer wciąż na jednej, nietkniętym waypoincie wejściowej (nie zaczął
        // jeszcze budować toru) — jego kurs jest tym samym "domyślnym
        // ustawieniem formacji" co u nowego flyera, więc też się przelicza
        // pod NOWE miejsce w szyku. Inaczej zostaje z kursem policzonym dla
        // poprzedniej konfiguracji (np. 0° z solo), a to właśnie ten bug:
        // flyer "zostający" nie obraca się twarzą do partnera/środka.
        const untouched = existing.clip.waypoints.length === 1 && existing.poseId === DEFAULT_POSE_ID;
        if (!untouched) return { ...existing, offset };
        const heading = entryHeading(DEFAULT_POSE, existing.clip.waypoints[0].at, offset);
        return { ...existing, offset, clip: setWaypointHeading(existing.clip, 0, heading) };
      });
      return { ...v, count: n, flyers: nextFlyers };
    });
    setActiveFlyer((a) => Math.min(a, n - 1));
    setSelectedByFlyerRaw((s) => resize(s, n, 0));
    setLoadedTrackIds((s) => resize(s, n, null));
    // Figura o innej liczbie flyerów to inny rekord (S6): zapis pod starą nazwą
    // ma pokazać „Nadpisz" z potwierdzeniem, a nie ciche „Aktualizuj".
    setLoadedFormationId(null);
  };

  const setFlyerOffset = (i, offset) =>
    edit.commit(
      (v) => ({
        ...v,
        flyers: v.flyers.map((f, fi) => {
          if (fi !== i) return f;
          const pose = POSES.find((p) => p.id === f.poseId) ?? DEFAULT_POSE;
          return { ...f, offset: clampFlyerOffset(offset, pose) };
        }),
      }),
      `offset|${i}`
    );

  /** Opóźnienie flyera względem startu Figury (spec, ustalenie 12). Klucz skleja pisanie w polu. */
  const setFlyerDt = (i, dt) =>
    edit.commit(
      (v) => ({ ...v, flyers: v.flyers.map((f, fi) => (fi === i ? { ...f, dt: Math.max(0, dt || 0) } : f)) }),
      `dt|${i}`
    );

  /*
   * Tor lotu i oglądana pozycja AKTYWNEGO flyera — reszta pliku odwołuje się do
   * nich pod tymi samymi nazwami co przed formacjami, więc większość funkcji
   * poniżej zostaje bez zmian: operuje na "tym, co właśnie edytujesz", a które
   * to jest, decyduje `activeFlyer`.
   */
  const clip = flyers[activeFlyer].clip;
  const poseId = flyers[activeFlyer].poseId;

  const selected = selectedByFlyer[activeFlyer] ?? 0;
  const selectedWaypoint = Math.min(selected, clip.waypoints.length - 1);
  const setSelected = (i) =>
    // resize: po Ctrl+Z przez wejście w krok tablica ma długość kroku, nie edytora.
    setSelectedByFlyerRaw((arr) => resize(arr, flyers.length, 0).map((v, fi) => (fi === activeFlyer ? i : v)));

  // Zaznaczone waypointy: kilka albo sam wybrany. Działania zakładki „Waypoint" i kąty ciała idą na wszystkie.
  const picked =
    several?.flyer === activeFlyer && several.of === clip.waypoints.length && several.list.includes(selectedWaypoint)
      ? several.list
      : [selectedWaypoint];

  // Zaznaczenie waypointu przestawia czas na jego moment. Dzięki temu flyer stoi
  // dokładnie na uchwycie, który trzymasz — jedno źródło pozycji, bez osobnego
  // trybu "statyczny".
  const selectWaypoint = (i) => {
    setSelected(i);
    player.seek((clip.waypoints[i]?.t ?? 0) + (flyers[activeFlyer].dt ?? 0));
  };

  /** Zaznacza kilka waypointów naraz; `at` to wybrany — jego wartości pokazują suwaki. */
  const pickWaypoints = (list, at) => {
    setSelected(at);
    if (list.length > 1) {
      setSeveral({ flyer: activeFlyer, of: clip.waypoints.length, list });
      // Bez linii Toru nie widać w scenie, co jest zaznaczone ani co zmieniło wygładzanie.
      setShowPath(true);
    }
    if (at !== selectedWaypoint) player.seek((clip.waypoints[at]?.t ?? 0) + (flyers[activeFlyer].dt ?? 0));
  };
  /** Klik w waypoint na osi albo w scenie; `how` mówi, co znaczył klawisz (`waypointPick.js`). */
  const pickWaypoint = (i, how = null) => {
    if (!how || viewOnly) return selectWaypoint(i); // w „tylko podgląd" nie ma czego edytować na kilku naraz
    const next = pickWith(picked, selectedWaypoint, i, how);
    return pickWaypoints(next.list, next.at);
  };

  /** To samo co `selectWaypoint`, ale dla DOWOLNEGO flyera — klik na tor w scenie
   *  może trafić flyera, który akurat nie jest aktywny, więc zaznaczenie waypointu
   *  najpierw robi go aktywnym. */
  const selectWaypointFor = (i, k, how = null) => {
    if (how && i === activeFlyer) return pickWaypoint(k, how);
    setActiveFlyer(i);
    setSelectedByFlyerRaw((arr) => resize(arr, flyers.length, 0).map((v, fi) => (fi === i ? k : v)));
    player.seek((flyers[i].clip.waypoints[k]?.t ?? 0) + (flyers[i].dt ?? 0));
  };

  /*
   * `key` do sklejania gestów namespace'owany numerem flyera, RAZ, tutaj —
   * inaczej przeciągnięcie suwaka flyera A, a zaraz potem tego samego suwaka
   * flyera B (w oknie 400 ms), skleiłyby się w jeden krok Ctrl+Z, mimo że to
   * dwie niezależne zmiany. Woła się przez to WSZĘDZIE niżej zamiast w każdym
   * miejscu z osobna.
   */
  const editFlyerClip = (i, fn, key) =>
    edit.commit(
      (v) => ({ ...v, flyers: v.flyers.map((f, fi) => (fi === i ? { ...f, clip: fn(f.clip) } : f)) }),
      key == null ? key : `f${i}|${key}`
    );
  const editClip = (fn, key) => editFlyerClip(activeFlyer, fn, key);

  /*
   * Zacisk liczy się z sylwetki TEGO waypointu, nie z pozy w panelu: strojenie
   * waypointu potrafi sięgać dalej — zmierzone do 98 mm — więc wspólna granica
   * pozwalałaby postawić waypoint o tyle za blisko szyby.
   *
   * Zostaje granica ZACHOWAWCZA, bez podawania pozy. Promień kierunkowy
   * (`radiusFor`) bywa luźniejszy i opiera się na zgadywanym kierunku "na
   * zewnątrz" — przy przeciąganiu waypointu to za dużo zaufania do estymaty,
   * a ceną pomyłki jest sylwetka w szybie.
   *
   * `flyers[activeFlyer].offset` idzie jako `origin` zacisku — komora ma jedną
   * ścianę, na osi tunelu, więc przesunięty flyer musi liczyć odległość od
   * PRAWDZIWEJ pozycji, nie od miejsca swojego toru (patrz `clip.js`).
   */
  const moveSelected = (index, at) => moveWaypointFor(activeFlyer, index, at);

  /** To samo co `moveSelected`, dla DOWOLNEGO flyera — przeciąganie waypointu na
   *  torze flyera, który akurat nie jest aktywny (patrz `Scene.jsx`). */
  const moveWaypointFor = (i, index, at) => {
    const f = flyers[i];
    const flyerBase = baseOf(f);
    // Kilka zaznaczonych: suwak i kropka w scenie ruszają wszystkie o tyle samo, o ile ruszyłby się ten jeden.
    if (i === activeFlyer && picked.length > 1 && picked.includes(index)) {
      editFlyerClip(
        i,
        (c) => {
          const was = c.waypoints[index].at;
          return moveWaypoints(c, picked, { x: at.x - was.x, y: at.y - was.y, z: at.z - was.z }, limitOf, f.offset);
        },
        `key|${picked.join()}`
      );
      return;
    }
    editFlyerClip(
      i,
      (c) => moveWaypoint(c, index, at, waypointLimit(c, index, poseOf, flyerBase), null, f.offset),
      `key|${index}`
    );
  };

  /** Czas klatki z osi. Zegar idzie za nią, więc scena cały czas pokazuje przesuwaną klatkę. */
  const retimeWaypoint = (index, t) => {
    const next =
      picked.length > 1 && picked.includes(index)
        ? shiftWaypointTimes(clip, picked, t - clip.waypoints[index].t)
        : setWaypointTime(clip, index, t);
    if (next === clip) return;
    editClip(() => next, `time|${index}`);
    player.seek(next.waypoints[index].t + (flyers[activeFlyer].dt ?? 0));
  };

  const addWaypoint = () => {
    editClip(appendWaypoint);
    setSelected(clip.waypoints.length);
  };
  /** Usuwa zaznaczone: jeden albo kilka. Wybrany zostaje waypoint tuż przed nimi. */
  const dropWaypoint = () => {
    editClip((c) => removeWaypoints(c, picked));
    setSelected(Math.max(0, picked[0] - 1));
  };

  /*
   * Wygładzanie liczy się zawsze od Toru sprzed suwaka (`from`), więc suwak z powrotem na zero oddaje go co do joty,
   * a mocniej i słabiej nie sumują się. Każda inna zmiana Toru, cofnięcie i inne zaznaczenie zaczynają od nowa.
   */
  const [smoothing, setSmoothing] = useState(null);
  const [smoothParts, setSmoothParts] = useState(SMOOTH_PARTS);
  const smoothed = smoothing?.to === clip && smoothing.on === picked.join() ? smoothing : null;
  const smoothPicked = (seconds, parts = smoothParts) => {
    const from = smoothed?.from ?? clip;
    const to = smoothWaypoints(from, picked, seconds, {
      parts,
      poseOf: (c, i) => poseOf(c, i, pose),
      limitOf,
      origin: flyers[activeFlyer].offset,
    });
    if (to !== clip) editClip(() => to, `smooth|${picked.join()}`);
    setSmoothing({ from, to, seconds, on: picked.join() });
  };
  const changeSmoothParts = (parts) => {
    setSmoothParts(parts);
    if (smoothed) smoothPicked(smoothed.seconds, parts);
  };

  /*
   * Wzorcowa linia Snake'a (zakładka „Tor"): ten sam lot po drodze z przepisów, przy szybie albo węziej. Liczy się zawsze
   * od lotu sprzed niej (`snake`), więc szerokości się nie sumują. Każda inna zmiana Toru i cofnięcie kończą ją, jak wygładzanie.
   */
  const [reference, setReference] = useState(null);
  const referenced = reference?.to === clip ? reference : null;
  /** `width` = szerokość linii albo `null`: najwęższa bez busta. */
  const flyReference = (asked) => {
    const resolve = (c, i) => poseOf(c, i, pose);
    // Goły Tor bierze sylwetkę z panelu; wzorzec musi ją mieć w danych.
    const from = poseIdAt(clip, 0) ? clip : setWaypointPose(clip, 0, base.id);
    // Pozycja skasowana gdzie indziej: bez niej nie ma ułożenia ciała do przeniesienia.
    if (!from.waypoints.every((_, i) => posesById.has(poseIdAt(from, i)?.poseId))) return;
    const snake = referenced?.snake ?? readSnake(from, { poseOf: resolve, baseOf: (id) => posesById.get(id) });
    if (!snake) return;
    const width = asked ?? narrowest(snake, resolve);
    const { clip: to, way, seconds, turns } = referenceSnake(snake, { width });
    editClip(() => to, 'wzorzec');
    setReference({ snake, to, width, way, seconds, turns, tight: tightest(to, resolve), flight: snakeFlight(snake.raw) });
    setShowPath(true); // to o linię tu chodzi, a obok niej stoi cienka linia lotu
  };
  // Przy locie, który ma kod Snake'a, od razu widać cienką linię wspólnego wzorca; wzorzec sam na niej leży.
  const snakeDraft = followsPattern(clip);
  const beside = useMemo(() => (snakeDraft ? patternLine() : null), [snakeDraft]);
  const leaveReference = () => editClip(() => referenced.snake.raw);
  // Telefon nie ma zakładki „Tor”: przycisk „Linia” przy osi czasu pokazuje się tylko przy Snake'u.
  const flownSnake = useMemo(() => (phoneLab ? snakeFlight(clip) : null), [phoneLab, clip]);
  /** Czy wolno mi ten rekord oceniać i publikować (serwer: autor albo superuser). */
  const manageable = (rec) => Boolean(rec) && (rec.mine !== false || admin);
  const [reopen, setReopen] = useState(null);
  const reviewAs = async (level, rec, state) => {
    const id = await library.review(KIND[level], rec.id, state);
    // Zatwierdzony szkic to od teraz mój rekord. Tor to ten sam lot, więc w edytorze zmienia się tylko, czyj jest;
    // reszta wczytuje się od nowa, bo stoi już na własnych Torach i Figurach.
    if (!id || id === rec.id) return;
    if (level === 'tracks') setLoadedTrackIds((ids) => ids.map((x) => (x === rec.id ? id : x)));
    else setReopen({ level, id });
  };
  const approvable = (rec) => (manageable(rec) && !rec.published ? () => reviewAs('tracks', rec, rec.approved ? 'todo' : 'approved') : null);

  const [patternPeriod, setPatternPeriod] = useState(4);

  /*
   * Ile waypointów stawia wzorzec. 12 to zmierzona gęstość na obrót (1,7 mm
   * odchyłki od okręgu), ale gęściej znaczy też WIĘCEJ MIEJSC na ułożenie
   * ciała wzdłuż toru — a o to chodzi przy figurach, gdzie sylwetka zmienia
   * się w locie.
   */
  // 'replace' zastępuje cały tor, 'insert' wpina wzorzec za zaznaczonym waypointem.
  const [patternMode, setPatternMode] = useState('replace');
  const [patternWaypoints, setPatternWaypoints] = useState(12);

  // Wzorce wchodzą w maksymalnym rozmiarze, jaki komora mieści przy ich zwrocie
  // — figura zawodnicza wykorzystuje całą szerokość tunelu. Zmniejsza się je
  // potem suwakiem, który skaluje już wpisane waypointy.
  /*
   * Wzorzec albo zastępuje tor, albo wpina się w niego od zaznaczonego waypointu.
   * Drugie jest tym, po co wzorce w ogóle są: "do przodu i do tyłu", a w środku
   * Eagle wyprowadzony w górę i z powrotem. Kotwicą jest DOWOLNY waypoint, nie
   * tylko ostatnia — stąd wstawianie, a nie doklejanie na koniec.
   */
  const applyPattern = (pattern) => {
    const made = pattern.make({
      period: patternPeriod,
      waypoints: patternWaypoints,
      limit,
      pose,
      ...pattern.options,
    });
    if (patternMode === 'insert') {
      editClip((c) => insertPattern(c, selectedWaypoint, made, limit, flyers[activeFlyer].offset));
      // Zaznaczenie zostaje na kotwicy: stamtąd rusza się wstawiony odcinek.
      return;
    }
    editClip(() => made);
    setSelected(0);
    player.seek(0);
  };

  // Suwak jest bezwzględny: podaje docelową wielkość toru, nie mnożnik. Klucz
  // sklejania sprawia, że całe przeciągnięcie to jeden krok cofnięcia.
  const scaleTrack = (size) =>
    editClip((c) => scaleClipTo(c, size, limit, pose, flyers[activeFlyer].offset), 'scale');

  /** Który flyer (albo którzy) odbiera edycję POZY: jeden aktywny, albo
   *  wszyscy naraz przy włączonym `allFlyers`. Osobno od `activeFlyer` samego,
   *  bo tor/waypointy (`editClip`) zawsze dotyczą tylko aktywnego — "wszyscy
   *  naraz" to decyzja właściciela wyłącznie o pozie ciała, nie o torze. */
  const poseTargets = () => (allFlyers ? flyers.map((_, i) => i) : [activeFlyer]);

  /**
   * Edycja POZY na wskazanych flyerach, w jednym kroku Ctrl+Z. `fn(clip, sel,
   * flyerBase, flyerTPose)` dostaje WŁASNY tor, własną zaznaczony waypoint,
   * własną pozycję katalogową i własną aktualnie strojoną pozę KAŻDEGO celu —
   * "ta sama poza dla wszystkich" znaczy "ta sama operacja na każdym", nie
   * "jeden wspólny obiekt", bo flyerzy mogą mieć różne tory i różne zaznaczone
   * waypointy.
   */
  const editPoseFor = (targets, fn, key) =>
    edit.commit(
      (v) => ({
        ...v,
        flyers: v.flyers.map((f, i) => {
          if (!targets.includes(i)) return f;
          const flyerBase = baseOf(f);
          return { ...f, clip: onPicked(f, i, (c, sel) => fn(c, sel, flyerBase, poseOf(c, sel, flyerBase) ?? flyerBase)) };
        }),
      }),
      key
    );

  /** `change(clip, index)` na zaznaczonym waypoincie flyera, a u aktywnego na wszystkich zaznaczonych — wtedy
   *  reszta jego Toru wygląda jak przedtem, zamiast wziąć zmianę „od tego waypointu w przód". */
  const onPicked = (f, i, change, list = picked) => {
    if (i !== activeFlyer || list.length < 2) return change(f.clip, Math.min(selectedByFlyer[i] ?? 0, f.clip.waypoints.length - 1));
    // Goły Tor bierze sylwetkę z panelu, nie z danych: ze stemplem na pierwszym waypoincie reszta ma co zachować.
    const stamped = poseIdAt(f.clip, 0) ? f.clip : setWaypointPose(f.clip, 0, baseOf(f).id);
    return onlyOn(stamped, list, (from) => list.reduce((c, k) => change(c, k), from));
  };

  /** Strojenie (`tuneWaypoint`) na wskazanych flyerach — `fn(tune, flyerTPose)`
   *  dostaje WŁASNĄ aktualną poze każdego celu, bo `shiftGroupAngles` liczy
   *  przesunięcie względem NIEJ, nie względem pozy flyera, którego kończynę
   *  faktycznie złapano. */
  const editTuningFor = (targets, fn, key, list = picked) =>
    edit.commit(
      (v) => ({
        ...v,
        flyers: v.flyers.map((f, i) => {
          if (!targets.includes(i)) return f;
          const flyerBase = baseOf(f);
          const poseAt = (c, k) => poseOf(c, k, flyerBase) ?? flyerBase;
          const tuned = (c, k) => fn(c.waypoints[k].tune ?? {}, poseAt(c, k));
          if (i !== activeFlyer || list.length < 2) {
            return { ...f, clip: onPicked(f, i, (c, k) => tuneWaypoint(c, k, flyerBase.id, tuned(c, k)), list) };
          }
          // Kilka zaznaczonych: staw, który zmienił się na wybranym, dostaje na wszystkich te same kąty (obie
          // strony), a obrót całego ciała dodaje się do każdego — ułożenie ciała w locie zostaje jego własne.
          const was = poseAt(f.clip, selectedWaypoint);
          const rows = poseDiff(was, applyOverrides(was, tuned(f.clip, selectedWaypoint)), { least: 1e-6 });
          const same = (tune) => rows.reduce((acc, r) => setAngle(acc, r.control, r.side, r.value), tune);
          const change = (c, k) => tuneWaypoint(c, k, flyerBase.id, same(fn(poseIdAt(c, k)?.tune ?? {}, poseAt(c, k))));
          return { ...f, clip: onPicked(f, i, change) };
        }),
      }),
      key
    );

  // Przypisanie pozycji do waypointu. Stąd biorą się przejścia w locie: waypoint 1
  // belly, waypoint 2 back, a obrót między nimi liczy się z toru.
  const assignPose = () => editPoseFor(poseTargets(), (c, sel) => setWaypointPoseTurned(c, sel, base.id, poseOf));

  /*
   * Klik w pozycję w katalogu KŁADZIE ją na zaznaczonym waypoincie, nie tylko
   * przełącza podgląd.
   *
   * Dopóki waypoint bez własnego `poseId` brał sylwetkę z panelu, samo przełączenie
   * wyglądało jak przypisanie i tak też było używane. Po wprowadzeniu dziedziczenia
   * waypoint bierze pozycję z poprzedniego punktu zmiany, więc przełączenie panelu
   * przestało być na niej widoczne — a to jest ten jeden ruch, który ma działać:
   * stoję na siódmej, klikam back-fly, od siódmej leci back-fly.
   *
   * Jeden `commit` zamiast `replace` + `editClip`, żeby Ctrl+Z cofał to jako
   * JEDNĄ zmianę, a nie zostawiał przypisania bez przełączonego panelu.
   *
   * Klik daje Pozycję TAKĄ, JAKA JEST ZAPISANA: niezapisane strojenie waypointu odpada — także
   * przy ponownym kliknięciu tej samej Pozycji (właściciel 2026-10-13: „kliknę z powrotem w Neutral
   * Belly, to ma wczytać zapisaną"). Strojenie zdejmujemy PRZED przypisaniem, żeby obrót
   * przejścia (`setWaypointPoseTurned`) liczył się między pozycjami zapisanymi.
   */
  const choosePose = (id) => {
    const targets = poseTargets();
    edit.commit((v) => ({
      ...v,
      flyers: v.flyers.map((f, i) => {
        if (!targets.includes(i)) return f;
        return { ...f, poseId: id, clip: onPicked(f, i, (c, sel) => setWaypointPoseTurned(setWaypointTune(c, sel, null), sel, id, poseOf)) };
      }),
    }));
  };
  const clearPose = () => editPoseFor(poseTargets(), (c, sel) => setWaypointPoseTurned(c, sel, null, poseOf));

  const toggleLoop = () => editClip((c) => setClosed(c, !c.closed));
  /*
   * Suwak kursu zapisuje kąt w WAYPOINCIE TORU: w którą stronę flyer patrzy, to dana
   * toru, a ułożenie ciała — dana pozycji. Klucz historii skleja jedno
   * przeciągnięcie w jeden krok Ctrl+Z, tak jak przy strojeniu.
   */
  const changeWaypointHeading = (_control, _side, value) =>
    editClip(
      (c) =>
        picked.length > 1
          ? turnWaypoints(c, picked, value - headingAt(c, selectedWaypoint))
          : setWaypointHeading(c, selectedWaypoint, value),
      `heading|waypoint${picked.join()}`
    );

  /*
   * Rozłożenie orientacji wzdłuż toru — to samo, co robią generatory, tylko
   * ręcznie. Idzie przez `editClip`, więc cofa je Ctrl+Z jak każdą inną edycję.
   * Przy jednym zaznaczonym waypoincie na całym Torze, przy kilku tylko na nich.
   */
  // Przód pozycji waypointu: back patrzy głową w przeciwną stronę niż belly, więc
  // „głową do osi" wymaga dla niej innego kursu.
  const frontOf = (c, i) => frontDeg(poseOf(c, i) ?? pose);
  const spreadOrientation = (mode) => {
    const spread = (c, range) =>
      mode === 'tangent' ? alongPath(c, { frontOf, ...range }) : aimAtAxis(c, { away: mode === 'outface', frontOf, ...range });
    editClip(
      (c) =>
        picked.length > 1
          ? onlyOn(c, picked, (from) => runsOf(picked).reduce((acc, [a, b]) => spread(acc, { from: a, to: b }), from))
          : spread(c),
      `orientacja|${mode}`
    );
  };

  // Po `import_poses` pozycje z `POSES` siedzą w bazie pod tymi samymi id i to baza jest źródłem
  // prawdy: Pozycja usunięta z bazy nie może wrócić z bundla jako martwy wpis bez × (uwaga
  // właściciela 2026-09-28). Bundel tylko dla bazy bez katalogu (świeża baza przed importem).
  const catalogue = useMemo(
    () => (custom.some((c) => POSES.some((p) => p.id === c.id)) ? custom : [...POSES, ...custom]),
    [custom],
  );
  const base = catalogue.find((p) => p.id === poseId) ?? catalogue[0];
  const pose = base;

  /** Pozycja katalogowa danego flyera — to samo co `base`/`pose`, dla
   *  DOWOLNEGO flyera, nie tylko aktywnego. */
  const baseOf = (f) => catalogue.find((p) => p.id === f.poseId) ?? catalogue[0];

  // Dokąd wolno lecieć TĄ sylwetką. Zasięg liczony osobno w poziomie i w dół,
  // więc w pozycjach pionowych da się podlecieć bliżej szyby niż w poziomych —
  // nogi idą tam w dół, a nie na boki.
  const limit = useMemo(() => flightLimit(pose), [pose]);
  /** Granica waypointu na Torze aktywnego flyera, z sylwetki TEGO waypointu. */
  const limitOf = (c, i) => waypointLimit(c, i, poseOf, pose);

  /*
   * Pozycje gotowe do przypisania waypointom, po jednej TOŻSAMOŚCI na identyfikator.
   * Bez tej mapy `applyOverrides` tworzyłby nowy obiekt przy każdym waypoincie
   * animacji, a wtedy cache'e liczone po tożsamości pozy (zasięg sylwetki,
   * kierunek celujący) budowałyby rig sześćdziesiąt razy na sekundę.
   */
  const posesById = useMemo(
    () => new Map(catalogue.map((entry) => [entry.id, entry])),
    [catalogue]
  );

  // Zakładka „Wideo": film z pliku i szkic z analizy; wzorce analizy to Pozycje z tej samej biblioteki.
  // Widok Sekwencji nie ma zakładek, więc film i podgląd tam gasną (z niego nie dałoby się ich zamknąć).
  const video = useVideoAnalysis(useCallback((slug) => posesById.get(slug) ?? null, [posesById]), player);
  // Co się stało z zapisem wczytanego szkicu w bazie: `{ text, retry }` albo `null`.
  const [draftNote, setDraftNote] = useState(null);
  const videoOn = !viewOnly && tab === 'wideo' && mode !== 'sequence' && Boolean(video.film);

  const poseOf = usePoseOf(posesById);

  /*
   * Sekwencja „wypieczona" do jednego Toru na flyera (A1, bakeSequence), liczona
   * PO `poseOf` (S4): orientacja i przód z pozycji z bazy i ze strojenia, Tory
   * z wypalonym kursem — tak samo jak przy wczytaniu Figury.
   */
  const readyTracks = useMemo(
    () => new Map(tracks.map((t) => [t.id, bakeOrientation(t, poseOf)])),
    [tracks, poseOf]
  );
  const figureOf = useCallback((id) => library.formations.find((f) => f.id === id) ?? null, [library.formations]);
  const groupOf = (id) => figureOf(id)?.group ?? 'free';
  // Przód pozycji waypointu — wspólny dla bake, ×3 i „Zastosuj do powtórzeń" (S5).
  const frontOfClip = useCallback((c, i) => frontDeg(poseOf(c, i) ?? DEFAULT_POSE), [poseOf]);
  const bakeFor = useCallback(
    (seq) =>
      seq?.count
        ? bakeSequence(seq, {
            figureOf,
            clipOf: (id) => readyTracks.get(id) ?? null,
            orientationAt: (c, i) => {
              const p = poseOf(c, i);
              return p ? orientationOf(p) : null;
            },
            frontOf: frontOfClip,
          })
        : null,
    [figureOf, readyTracks, poseOf, frontOfClip]
  );
  const baked = useMemo(() => bakeFor(sequence), [bakeFor, sequence]);
  const seqRecord = library.sequences.find((s) => s.id === sequence?.id) ?? null;
  // Niezapisana Sekwencja (S7): inna tablica kroków niż zapisana albo ruszony otwarty krok.
  const dirtySequence = Boolean(sequence) && (sequence.steps !== seqSaved || liveTouched(edit.value));

  /**
   * Zmiana kroków przez historię; `key` skleja pisanie w polu i przeciąganie pierścienia.
   * Ta sama tablica = brak zmiany: `v` wraca bez zmian, więc nie ma pustego wpisu
   * Ctrl+Z ani „niezapisanej” Sekwencji (S7).
   */
  const setSteps = (fn, key) =>
    edit.commit((v) => {
      if (!v.sequence) return v;
      const next = fn(v.sequence.steps);
      return next === v.sequence.steps ? v : { ...v, sequence: { ...v.sequence, steps: next } };
    }, key);

  /*
   * Każde wyjście z kroku idzie tędy (S2): okruszek, inny krok, ostrzeżenie,
   * otwarcie/nowa/zamknięcie/zapis Sekwencji, wczytanie Toru albo Figury, zmiana
   * liczby flyerów. Oddaje wartość po wyjściu — zapis Sekwencji pracuje na niej.
   */
  const leaveStep = () => {
    const v = edit.value;
    if (!v.open) return v;
    const left = leaveStepValue(v);
    edit.commit(left);
    setActiveFlyer(0);
    setSelectedByFlyerRaw(left.flyers.map(() => 0));
    if (returnIds) {
      setLoadedTrackIds(returnIds.tracks);
      setLoadedFormationId(returnIds.formation);
      setReturnIds(null);
    }
    // ponytail: Ctrl+Z przez WEJŚCIE w krok omija tę funkcję — ids edytora sprzed
    // wejścia zostają puste; ponowne wczytanie Torów przywraca zapis Figury (Review Focus 1).
    return left;
  };

  const poseIdOf = (c) => poseIdAt(c, 0)?.poseId ?? DEFAULT_POSE_ID;

  /**
   * Wejście w krok k (S1): JEDEN commit — wyjście z poprzedniego kroku (jeśli był)
   * i wejście w nowy. Edytor dostaje Tory kroku tak, jak lecą, z `dt` Figury;
   * wczytane rekordy się zerują, bo edytor NIE jest teraz żadnym rekordem (S3).
   */
  const openStep = (k) => {
    const v = edit.value;
    const left = leaveStepValue(v);
    const clips = bakeFor(left.sequence)?.stepClips[k];
    if (!clips) return;
    const fig = figureOf(left.sequence.steps[k].figure);
    edit.commit(enterStepValue(left, k, clips, fig.flyers.map((s) => s.dt ?? 0), poseIdOf));
    if (!v.open) setReturnIds({ tracks: trackIds, formation: loadedFormationId });
    setLoadedTrackIds(clips.map(() => null));
    setLoadedFormationId(null);
    setActiveFlyer(0);
    setSelectedByFlyerRaw(clips.map(() => 0));
    setSeqSel(k);
    setSeqView('sequence');
    setTab('waypoint');
    player.stop();
    player.seek(clips[0].waypoints[0].t);
    if (isPhone()) setPanelOpen(false);
  };

  // Zapis kopii kroku w toku — drugi klik przed odpowiedzią serwera dałby drugi POST.
  const [savingLocal, setSavingLocal] = useState(false);

  // Pola karty Figury po wczytaniu Figury albo „→ Figura” (K2); `n` przemontowuje kartę.
  const [figureDraft, setFigureDraft] = useState({ name: '', code: '', group: 'free', disciplines: [], n: 0 });

  // Pole nazwy karty dostaje fokus po przejściu do jej kroku („Nowy", zapis czekający na nazwę): karta poza
  // swoim krokiem jest `hidden`, więc fokus idzie dopiero po renderze. Obiekt, nie nazwa — ta sama karta
  // dwa razy z rzędu też ma dostać fokus.
  const [nameFocus, setNameFocus] = useState(null);
  useEffect(() => {
    const field = nameFocus && document.querySelector(`#card-${nameFocus.card} [aria-label^="Nazwa"]`);
    const menu = field?.closest('[popover]'); // okienko „Zapisz”; pole Sekwencji stoi w pasku
    if (menu && !menu.matches(':popover-open')) menu.showPopover();
    field?.focus();
  }, [nameFocus]);
  const { setEditorCollapsed } = panel;
  const goToName = useCallback((card) => {
    if (STEP_OF[card]) setTab(STEP_OF[card]);
    else setEditorCollapsed(false); // pole nazwy Sekwencji stoi w pasku, w jej widoku; pozostałe w okienku
    setSeqView(STEP_OF[card] ? 'figure' : 'sequence');
    setNameFocus({ card });
  }, [setEditorCollapsed]);

  /**
   * „Zapisz jako nowy Tor" (spec, ustalenie 10): lokalne wersje kroku jako nowe rekordy; krok zostaje przy swojej.
   * Serwer robi upsert po slugu nazwy (`slugKey`), więc zajęta (własna) nazwa dostaje „ (2)", „ (3)"… — nigdy nie nadpisuje.
   * Baza ≤ 100 znaków (nazwa Sekwencji przycięta z „…"): etykieta z „ (n)" mieści się w 120 (`max_length`
   * na serwerze), a przyrostek w pierwszych 110 znakach slugu — dalej serwer ucina i każde „ (n)" dawałoby
   * ten sam klucz (pętla bez końca).
   * ponytail: długość liczona w znakach nazwy; znaki, które NFKD rozkłada na kilka (㎏, ﬁ), wydłużają slug — przy
   * ~10% takich znaków w nazwie przyrostek wypadłby za 110. Liczyć wtedy po `slugKey(base).length`.
   */
  const saveLocalTracks = async (k) => {
    const st = sequence.steps[k];
    const fig = figureOf(st.figure);
    const fit = (text, max) => (text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`);
    setSavingLocal(true);
    try {
      for (const [fi, json] of Object.entries(st.local ?? {})) {
        const head = `${fig?.code || fig?.label || st.figure} P#${Number(fi) + 1} krok ${k + 1} z „`;
        const base = fit(`${head}${fit(seqRecord?.label ?? 'nowej Sekwencji', 100 - head.length - 1)}”`, 100);
        let name = base;
        for (let n = 2; slugTaken(name, tracks); n++) name = `${base} (${n})`;
        await library.saveTrack({ name, clip: defineClip({ id: 'nowy', ...json }) });
      }
    } catch {
      // Kopia awaryjna (sieć) i banner (400, np. za długa etykieta) są sprawą biblioteki — `useLibrary.saveTrack`.
    } finally {
      setSavingLocal(false);
    }
  };

  const selectStep = (k) => {
    leaveStep();
    setSeqSel(k);
    setSeqView('sequence');
    player.seek(baked?.starts[k] ?? 0);
  };

  const discardOk = (what) => !dirtySequence || window.confirm(`${what} Niezapisane zmiany w Sekwencji przepadną.`);

  /** Wspólne wejście Sekwencji do edytora: „Nowa”, otwarcie z biblioteki, ułożenie z generatora. */
  const loadSequence = (seq, draft = '') => {
    panel.setTab('sequences');
    leaveStep();
    edit.commit((v) => ({ ...v, sequence: seq }));
    // Zapisane = te kroki (S7): ułożona Sekwencja nie jest „niezapisana”, da się ułożyć ponownie (D13).
    setSeqSaved(seq.steps);
    setSeqDraft(draft);
    setSeqEpoch((e) => e + 1);
    setSeqSel(0);
    setSeqView('sequence');
    frameLoaded(Infinity);
    player.seek(0);
  };

  const newSequence = () => {
    if (!discardOk('Zacząć nową Sekwencję?')) return;
    loadSequence(emptySequence());
  };

  const openSequence = (rec) => {
    if (!discardOk('Otworzyć inną Sekwencję?')) return false;
    loadSequence(sequenceFromRecord(rec));
    return true;
  };

  /** „Ułóż Sekwencję” z generatora rund (etap B, D13): nowa, niezapisana, z podpowiedzianą nazwą. */
  const composeSequence = ({ count, steps, name }) => {
    if (!discardOk('Ułożyć nową Sekwencję z generatora?')) return;
    loadSequence({ id: null, count, steps }, name);
  };

  const closeSequence = () => {
    if (!discardOk('Zamknąć Sekwencję?')) return;
    leaveStep();
    edit.commit((v) => ({ ...v, sequence: null }));
    setSeqSaved(null);
    setSeqEpoch((e) => e + 1);
    setSeqView('sequence');
  };

  const saveSequence = async ({ name, disciplines }) => {
    const seq = leaveStep().sequence; // lokalna wersja otwartego kroku też idzie do zapisu
    const id = await library.saveSequence({ name, count: seq.count, steps: seq.steps, disciplines });
    // `replace`, nie `commit`: zapis nie jest edycją (jak `savePose`). Te same kroki — S7.
    edit.replace((v) => (v.sequence?.steps === seq.steps ? { ...v, sequence: { ...v.sequence, id } } : v));
    setSeqSaved(seq.steps);
    return id;
  };

  /** „+" przy Figurze (M5): pierwszy krok ustala liczbę flyerów; wstawia po zaznaczonym. */
  const addFigureToSequence = (f) => {
    if (!sequence || mode === 'step') return;
    if (sequence.count && f.count !== sequence.count) return;
    const at = sequence.steps.length ? sel + 1 : 0;
    edit.commit((v) => ({
      ...v,
      sequence: { ...v.sequence, count: v.sequence.count ?? f.count, steps: insertStep(v.sequence.steps, at, f.id, f.group) },
    }));
    setSeqSel(at);
    setSeqView('sequence');
  };

  const repeatSequence = () => setSteps((st) => repeatWithMirror(st, groupOf, frontOfClip));

  // „+ Dodaj Figurę” (Z5): wybór z biblioteki Figur. Przycisk stoi w kolumnie edycji, a biblioteka
  // mogła zostać w szynie.
  const showFigureLibrary = () => {
    panel.setTab('figures');
    panel.setCollapsed(false);
  };

  /*
   * Sylwetka, którą właśnie widać i którą ruszają suwaki: waypoint z jego
   * strojeniem, a dopóki waypoint nie ma własnej pozycji — ta z panelu. Pierwszy
   * ruch suwaka przypina ją do waypointu (`tuneWaypoint`).
   */
  const activeWaypoint = clip.waypoints[selectedWaypoint];
  const activeWaypointPose = poseOf(clip, selectedWaypoint);
  const tuningPose = activeWaypointPose ?? pose;

  /** Zakresy suwaków położenia dotyczą zaznaczonego waypointu, więc i jego sylwetki. */
  const selectedLimit = useMemo(
    () => waypointLimit(clip, selectedWaypoint, poseOf, pose),
    [clip, selectedWaypoint, poseOf, pose]
  );
  const changed = countAngles(activeWaypoint?.tune);

  /*
   * Sylwetki i tory WSZYSTKICH flyerów naraz, do sceny — decyzja #7 pokazuje
   * tory i uchwyty każdego flyera jednocześnie, nie tylko aktywnego. `poseOf`
   * każdego flyera dostaje WŁASNY fallback (jego katalogową pozę), więc świeży,
   * nieprzypisany tor pokazuje sylwetkę zamiast nic nie renderować.
   */
  // Przy otwartym filmie aktywny flyer pokazuje szkic z chwili filmu (wariant C: film | awatar); suwaki
  // zostają nietknięte, dopóki „Przyjmij do suwaków" ich nie zmieni. Eksport wideo nagrywa Tor, nie szkic.
  const preview = videoOn && !exp ? (video.span?.pose ?? null) : null;
  // Analiza będąca Torem leci cała: położenie, kurs i ułożenie z filmu, w czasie filmu (`video.onFrame`).
  // Gdy ten sam lot jest w edytorze i ma już poprawki, obok filmu leci on: inaczej poprawek nie byłoby z czym porównać.
  const corrected = video.track && clip !== video.track.clip && sameFlight(clip, video.track.clip) ? clip : null;
  const flown = !videoOn || exp || !video.track ? null : corrected ? { ...video.track, clip: corrected } : video.track;
  // Wtedy zegarem jest film: przyciski odtwarzania pod sceną puszczają i zatrzymują film, a Tor idzie z nim.
  const transport = flown ? { ...player, playing: video.playing, toggle: video.togglePlay } : player;
  // Lot po całej komorze ogląda się z daleka (kadr `film`); lot w miejscu zostaje w bliskim ujęciu zakładki.
  const flownHigh = Boolean(flown) && flown.clip.waypoints.some((w) => Math.abs(w.at.y - FLIGHT_ALTITUDE) > 1);
  const flyersView = flyers.map((f, i) => {
    const flyerBase = baseOf(f);
    if (flown && i === activeFlyer) {
      const shaped = preview ?? flyerBase;
      return { clip: flown.clip, offset: f.offset, dt: 0, pose: flyerBase, shaped, poseOf: (c, idx) => poseOf(c, idx, flyerBase) };
    }
    if (preview && i === activeFlyer) {
      return { clip: f.clip, offset: f.offset, dt: f.dt ?? 0, pose: preview, shaped: preview, poseOf: () => preview };
    }
    const sel = Math.min(selectedByFlyer[i] ?? 0, f.clip.waypoints.length - 1);
    const shaped = poseOf(f.clip, sel, flyerBase) ?? flyerBase;
    return {
      clip: f.clip,
      offset: f.offset,
      dt: f.dt ?? 0,
      pose: flyerBase,
      shaped,
      poseOf: (c, idx) => poseOf(c, idx, flyerBase),
    };
  });

  /*
   * Widok Sekwencji (A2, C1): scena gra Tory wypieczone przez `bakeSequence`,
   * nie Tory edytora. Sylwetka zastępcza = pozycja pierwszego waypointu Toru —
   * w Sekwencji nie ma „pozycji z panelu".
   */
  const inSequence = mode === 'sequence' && Boolean(baked);
  const baseOfClip = (c) => posesById.get(poseIdAt(c, 0)?.poseId) ?? catalogue[0];
  const sceneFlyers = inSequence
    ? baked.flyers.map((bf) => {
        const b = baseOfClip(bf.clip);
        return { clip: bf.clip, offset: bf.offset, dt: 0, pose: b, shaped: b, poseOf: (c, idx) => poseOf(c, idx, b) };
      })
    : flyersView;
  // Scena może mieć innych flyerów niż edytor (Sekwencja 2-way przy edytorze 1-way) — Review Focus 2.
  const sceneActive = Math.min(activeFlyer, sceneFlyers.length - 1);
  // Granice tego, co scena GRA (Tor, Figura z dt, Sekwencja) — to samo nagrywa eksport (D5).
  const sceneBounds = clockBounds(sceneFlyers);
  const exportKind = inSequence ? 'sekwencja' : sceneFlyers.length > 1 ? 'figura' : 'tor';
  const noop = () => {};
  const placement = inSequence ? (baked.placements[sel] ?? null) : null;
  const seqStep = sequence?.steps[sel] ?? null;

  /** Klik w tor Sekwencji: czas w to miejsce i zaznaczenie kroku, który wtedy gra. */
  const pickSequenceTime = (_i, t) => {
    player.seek(t);
    setSeqSel(stepAt(baked.starts, t));
  };

  // Pole opuszczone bez zmiany, „Przez środek” na już wycelowanym kroku, pierścień z tym samym kątem — nic nie zmieniają.
  const patchStep = (p, key) =>
    setSteps((steps) => {
      const cur = steps[sel];
      if (Object.keys(p).every((k) => cur[k] === p[k])) return steps;
      return steps.map((s, i) => (i === sel ? { ...s, ...p } : s));
    }, key);

  const ring =
    placement && seqStep
      ? {
          pivot: placement.pivot,
          rawEnd: placement.rawEnd,
          rotate: seqStep.rotate,
          onRotate: (deg) => patchStep({ rotate: deg }, `rotate|${sel}`),
          onGestureStart: edit.beginGesture,
          onGestureEnd: edit.endGesture,
        }
      : null;

  const stepProps =
    inSequence && seqStep
      ? {
          index: sel,
          total: sequence.steps.length,
          st: seqStep,
          figure: figureOf(seqStep.figure),
          rotatable: Boolean(placement),
          center: placement ? throughCenter(placement.pivot, placement.rawEnd) : null,
          canOpen: Boolean(baked.stepClips[sel]),
          onOpen: () => openStep(sel),
          onRevert: () => setSteps((steps) => revertStep(steps, sel)),
          onApplyRepeats: () => setSteps((steps) => applyToRepeats(steps, sel, frontOfClip)),
          onSaveLocal: () => saveLocalTracks(sel),
          savingLocal,
          repeats: sequence.steps.filter((s) => s.figure === seqStep.figure).length - 1,
          onMirror: () => setSteps((steps) => toggleMirror(steps, sel)),
          onPin: () => patchStep({ pinned: !seqStep.pinned }),
          onRotate: (deg) => patchStep({ rotate: Math.round(wrap(deg)) }, `rotate|${sel}`),
          onThroughCenter: () => {
            const c = throughCenter(placement.pivot, placement.rawEnd);
            if (c !== null) patchStep({ rotate: Math.round(c) });
          },
          onFlip: () => patchStep({ rotate: Math.round(wrap(seqStep.rotate + 180)) }),
          onLead: (s) => patchStep({ lead: Math.max(0, Math.round(s * 10) / 10) }, `lead|${sel}`),
          onUp: () => {
            setSteps((steps) => moveStep(steps, sel, -1));
            setSeqSel(Math.max(0, sel - 1));
          },
          onDown: () => {
            setSteps((steps) => moveStep(steps, sel, 1));
            setSeqSel(Math.min(sequence.steps.length - 1, sel + 1));
          },
          onRemove: () => {
            setSteps((steps) => removeStep(steps, sel));
            setSeqSel(Math.max(0, Math.min(sel, sequence.steps.length - 2)));
          },
        }
      : null;

  const sequenceBar =
    mode === 'sequence'
      ? { baked, steps: sequence.steps, sel, figureOf, step: stepProps, onSelect: selectStep }
      : null;

  const seqName = seqRecord?.label ?? 'nowa';
  const crumbs = !sequence
    ? []
    : mode === 'sequence'
      ? [
          { label: `Sekwencja „${seqName}”`, title: 'Widok całej Sekwencji' },
          { label: 'Figura', title: 'Zwykła edycja — Sekwencja zostaje otwarta', onClick: () => setSeqView('figure') },
        ]
      : mode === 'figure'
        ? [
            { label: `‹ Sekwencja „${seqName}”`, title: 'Wróć do Sekwencji', onClick: () => setSeqView('sequence') },
            { label: 'Figura' },
          ]
        : [
            {
              label: `Sekwencja „${seqName}”`,
              title: 'Wróć do całej Sekwencji',
              onClick: () => {
                const k = edit.value.open?.k ?? sel;
                leaveStep();
                setSeqView('sequence');
                player.seek(baked?.starts[k] ?? 0);
              },
            },
            {
              label: `${(edit.value.open?.k ?? 0) + 1}. ${
                figureOf(sequence.steps[edit.value.open?.k ?? 0]?.figure)?.code || 'krok'
              }${sequence.steps[edit.value.open?.k ?? 0]?.mirror ? ' (w lustrze)' : ''}${
                sequence.steps[edit.value.open?.k ?? 0]?.local || liveTouched(edit.value) ? ' ✎' : ''
              }`,
            },
          ];
  // Otwarty krok: przełącznik Toru P#1…P#n w okruszku (M3) — obok kliku we flyera w scenie.
  const crumbFlyers =
    mode === 'step' ? { count, active: activeFlyer, colors: FLYER_COLORS, onPick: setActiveFlyer } : null;

  // Każdy ruch suwaka układa TEN waypoint — na jednym flyerze albo na wszystkich
  // naraz, patrz `poseTargets`/`editTuningFor` wyżej.
  const editTuning = (fn, key) => editTuningFor(poseTargets(), fn, key);

  // Klucz sklejania: przeciągnięcie JEDNEGO suwaka ma być jednym krokiem
  // cofnięcia, ruszenie następnego zaczyna nowy. `allFlyers` w kluczu, żeby
  // przełączenie trybu w połowie okna sklejania nie zlepiło dwóch różnych
  // operacji w jeden krok.
  // Suwak kończyny bez strony to tryb "razem": obie strony dostają tę samą
  // zmianę, więc ułożenie robione osobno zostaje.
  const setParam = (control, side, value) =>
    editTuning(
      (t, tPose) =>
        control.sided && !side
          ? shiftGroupAngles(tPose, t, control.group, null, { [control.angle]: value })
          : setAngle(t, control, side, value),
      `${control.path}|${side ?? ''}|waypoint${selectedWaypoint}${allFlyers ? '|all' : ''}`
    );

  // Ruchy złożone i pola 2D z panelu (`PoseTuner`): jeden gest = kilka kątów = jeden krok cofnięcia.
  // `fn(t, tPose)` dostaje nadpisania i pozę z nimi nałożoną, jak `shiftGroupAngles`.
  const tunePose = (fn, key) =>
    editTuning(fn, `${key}|waypoint${selectedWaypoint}${allFlyers ? '|all' : ''}`);

  /** Chwytanie kończyny na flyerze `i` — rusza kilkoma kątami naraz, zapisuje
   *  je w to samo miejsce co suwaki. Cel to `i` sam, albo (przy `allFlyers`)
   *  wszyscy — NIE `activeFlyer`: `Scene.jsx` zaznacza flyera w tej samej
   *  chwili, ale stan Reacta jest asynchroniczny, więc pierwszy waypoint gestu
   *  może jeszcze widzieć starego `activeFlyer`. */
  const aimParamFor = (i, group, side, angles) => {
    const targets = allFlyers ? flyers.map((_, fi) => fi) : [i];
    editTuningFor(targets, (t, tPose) =>
      symmetric && side
        ? shiftGroupAngles(tPose, t, group, side, angles)
        : setGroupAngles(t, group, side, angles)
    );
  };

  // Przełącznik nie rusza pozy: po "razem" kończyny zostają tak, jak stały.
  const toggleSymmetry = () => setSymmetric((on) => !on);

  // Wyrównanie jest osobnym, świadomym krokiem — i idzie przez historię.
  const alignSides = () =>
    editPoseFor(poseTargets(), (c, sel, flyerBase, tPose) => tuneWaypoint(c, sel, flyerBase.id, collapseSides(tPose, c.waypoints[sel].tune ?? {})));

  /*
   * Wejście w ujęcie sędziowskie SAMO zapala linie (przegląd 2026-09-23).
   * Wcześniej zależność szła odwrotnie: ujęcia pojawiały się dopiero po
   * włączeniu przełącznika „Linie", który o kamerach nie wspominał — czyli
   * najbardziej domenowa funkcja aplikacji była odkrywalna przypadkiem.
   * Bez linii te ujęcia i tak nie mają czego pokazać, więc sensowny kierunek
   * jest tylko jeden: wybór kamery dociąga odniesienia, nie odwrotnie.
   *
   * Śledzenie gaśnie, bo FAI 4.3 wymaga kamery statycznej — inaczej przycisk
   * byłby włączony, a kamera i tak by stała, czyli listwa kłamałaby o stanie.
   */
  // „Cała komora” to ujęcie hali: w Niebie i w Przekroju „Swobodna” i tak obejmuje wszystko.
  const hasWhole = (s) => s.kind === 'tunnel' && s.hall !== 'section';
  // Wczytany zapis wybiera w Laboratorium ujęcie: z bliska, a lot, który się tam nie mieści, w całej komorze.
  // Tylko przy wczytaniu i tylko między tymi dwoma — przy edycji i w innych ujęciach kamera stoi.
  const frameLoaded = (count, clip, at = scenery) =>
    setView((v) =>
      viewOnly || videoOn || (v !== 'free' && v !== 'whole') ? v : hasWhole(at) && !fitsClose(count, clip) ? 'whole' : 'free'
    );
  // Przy otwartym filmie „Swobodna” to kamera filmu, więc „Cała komora” ustępuje; po filmie wraca kadr lotu.
  const [filmed, setFilmed] = useState(videoOn);
  const shown = mode === 'sequence' ? Infinity : count; // Sekwencja ma swoich flyerów, nie tych z edytora
  if (filmed !== videoOn) {
    setFilmed(videoOn);
    if (videoOn) setView((v) => (v === 'whole' ? 'free' : v));
    else frameLoaded(shown, clip);
  }
  // U widza linie zapalone przez ujęcie sędziego gasną razem z nim; w studiu zostają, bo tam to warstwa edytora.
  const lines = showCompetition || Boolean(viewer && JUDGE_VIEWS[view]);
  const changeView = (next) => {
    // Niebo nie ma komory, więc nie ma linii ani ujęć sędziowskich (D14) — także ze skrótu 5/6.
    if (JUDGE_VIEWS[next] && scenery.kind === 'sky') return;
    if (next === 'whole' && !hasWhole(scenery)) return;
    if (JUDGE_VIEWS[next]) {
      setFollow(false);
      if (!viewer) setShowCompetition(true); // widzowi linie pokazuje samo ujęcie (`lines`)
    }
    setView(next);
    setViewChosen((n) => n + 1);
  };

  // Zgaszenie linii wyprowadza kamerę z ujęcia sędziowskiego — bez odniesień
  // nie ma czego oceniać, a listwa pokazywałaby wybrane ujęcie nad pustą komorą.
  const toggleCompetition = () => {
    if (lines && JUDGE_VIEWS[view]) setView('free');
    setShowCompetition(!lines);
  };

  /*
   * Zmiana scenerii (D12). Wejście w Niebo z ujęcia sędziowskiego wraca na Swobodną — inaczej
   * listwa pokazywałaby wybrane ujęcie nad komorą, której nie ma (ta sama zasada co przy
   * gaszeniu linii w `toggleCompetition`).
   */
  const changeScenery = (patch) => {
    const next = normalizeScenery({ ...scenery, ...patch });
    // „Jak działa tunel” widza: ujęcia sędziów nie obejmują przekroju, a sam widok się nie zapamiętuje —
    // po powrocie na stronę widz ma lot, nie objaśnienie.
    const explain = viewerShell && next.kind === 'tunnel' && next.hall === 'section';
    if (((next.kind === 'sky' || explain) && JUDGE_VIEWS[view]) || (view === 'whole' && !hasWhole(next))) setView('free');
    if (hasWhole(next) && !hasWhole(scenery)) frameLoaded(shown, clip, next); // w Niebie i Przekroju „Swobodna” obejmowała wszystko
    setScenery(next);
    // Skok z samolotu przy przełączeniu na Niebo i po włączeniu „Samolotu”. Na razie dla jednego flyera; bez niego, gdy ktoś prosi system
    // o mniej ruchu albo scena jest zajęta filmem, eksportem czy kadrem okładki.
    const enters = next.kind === 'sky' && next.plane && (scenery.kind !== 'sky' || !scenery.plane);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (enters && sceneFlyers.length === 1 && !calm && !exp && !photo && !coverMode && !videoOn) {
      // Skydiver po wyjściu leci swój Tor: od początku i od razu, także gdy player stał.
      if (sceneBounds.duration > 0) {
        player.seek(sceneBounds.start);
        player.start();
      }
      setJump(++jumps.current);
    }
    else if (next.kind !== 'sky' || !next.plane) endJump();
    if (!explain) write(SCENERY_KEY, next);
  };

  /*
   * „Śledź" nie jest już martwym, wyszarzonym przyciskiem. Wyłączony tłumaczył
   * się wyłącznie w `title` — niewidocznym na dotyku, a po wypadnięciu z
   * kolejności tabulacji nieosiągalnym też z klawiatury. Teraz włączenie
   * śledzenia w ujęciu sędziowskim po prostu wraca do kamery swobodnej, czyli
   * do jedynego ujęcia, w którym śledzenie wolno włączyć.
   */
  const toggleFollow = () => {
    if (JUDGE_VIEWS[view]) {
      setView('free');
      setFollow(true);
      return;
    }
    setFocus(null);
    setFollow((v) => !v);
  };

  // „Przyjmij do suwaków" (zakładka „Wideo"): zaznaczone kąty szkicu na zaznaczonym waypoincie, jeden krok cofnięcia.
  // Własny klucz na każde przyjęcie: dwa szybkie „Przyjmij" to dwa kroki cofnięcia, nie jeden sklejony.
  const accepts = useRef(0);
  // Także przy kilku zaznaczonych tylko na wybranym: szkic mówi o jednej chwili filmu.
  const acceptVideo = (rows) =>
    editTuningFor(
      poseTargets(),
      (t) => rows.reduce((acc, r) => setAngle(acc, r.control, r.side, Math.round(r.value * 10) / 10), t),
      `wideo|${(accepts.current += 1)}`,
      [selectedWaypoint]
    );

  /** Zdejmuje ułożenie z tego waypointu. Przypisana pozycja zostaje. */
  const resetPose = () => editPoseFor(poseTargets(), (c, sel) => setWaypointTune(c, sel, null));

  /*
   * Sylwetka z zaznaczonego waypointu rozchodzi się na cały tor. Stąd bierze się
   * "ułóż ciało raz na gotowym kursie" — kurs już jest, zmienia się to, jak
   * postać na nim leży. Idzie przez historię, więc Ctrl+Z cofa.
   */
  const spreadWaypointToAll = () => editClip((c) => applyWaypointToAll(c, selectedWaypoint));
  const spreadWaypointForward = () =>
    editClip((c) => applyWaypointToAll(c, selectedWaypoint, { from: selectedWaypoint }));
  const spreadWaypointToPicked = () =>
    editClip((c) => onlyOn(c, picked, (from) => applyWaypointToAll(from, selectedWaypoint, { only: picked })));

  const savePose = async (name, kind, show) => {
    // `library.savePose` rzuca przy niepowodzeniu (kopia awaryjna i banner są
    // jej sprawą) — edytor rusza się wyłącznie po udanym zapisie.
    // Orientacja kategorii idzie w `data.orientation`; starą `category` liczy z niej repo (Task 12).
    const id = await library.savePose({ name, kind: kind.slug, orientation: kind.orientation, pose: tuningPose });
    /*
     * Ułożenie wjechało do zapisanej pozycji, więc waypoint przechodzi na nią
     * i zostaje BEZ strojenia — inaczej to samo wygięcie byłoby policzone
     * drugi raz, raz w pozycji i raz w nadpisaniu.
     *
     * Idzie przez `replace`, nie `commit`: zapis nie jest edycją i nie ma
     * zostawiać wpisu. Inaczej Ctrl+Z tuż po zapisie cofa do STAREJ pozycji,
     * czyli po cichu wyprowadza z tej, którą się właśnie zapisało.
     */
    edit.replace((v) => ({
      ...v,
      flyers: v.flyers.map((f, fi) =>
        fi === activeFlyer
          ? { ...f, poseId: id, clip: setWaypointTune(setWaypointPose(f.clip, selectedWaypoint, id), selectedWaypoint, null) }
          : f
      ),
    }));
    if (show) await library.publish([['poses', id, show.on]]);
  };

  const removePose = async (id) => {
    // Odmowa (409, błąd sieci) zostaje w bibliotece jako banner — edytor
    // sprząta po usunięciu tylko wtedy, gdy naprawdę do niego doszło.
    if (!(await library.removePose(id))) return;
    /*
     * Katalog jest WSPÓLNY dla wszystkich flyerów (decyzja #9), więc skasowana
     * pozycja znika ze WSZYSTKICH torów naraz — nie tylko aktywnego. Osierocony
     * `poseId` u nieaktywnego flyera byłby dokładnie tą usterką, przed którą
     * ostrzega komentarz przy `clearPoseFromClip`.
     */
    edit.commit((v) => ({
      ...v,
      flyers: v.flyers.map((f) => ({
        ...f,
        clip: clearPoseFromClip(f.clip, id),
        poseId: f.poseId === id ? DEFAULT_POSE_ID : f.poseId,
      })),
    }));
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
  const saveTrackFor = async (idx, name) => {
    const [i] = idx;
    const fc = flyers[i].clip;
    const id = await library.saveTrack({ name, clip: fc, poseId: baseOf(flyers[i]).id });
    /*
     * Ten sam Tor wczytany u innych flyerów i nietknięty od wczytania dostaje
     * świeżą wersję (E5) — inaczej Figura zapisana chwilę później spinałaby
     * starą geometrię u P#2 z nową u P#1, choć obaj wskazują ten sam rekord.
     */
    // W trybie kroku flyerzy to flyerzy kroku — odniesienia edytora (`beforeunload`) nie są ich.
    const copies = stepOpen ? [] : flyers.flatMap((f, k) =>
      !idx.includes(k) && trackIds[k] === id && f.clip === savedClipByFlyer.current[k] ? [k] : []
    );
    if (copies.length) {
      edit.replace((v) => ({ ...v, flyers: v.flyers.map((f, k) => (copies.includes(k) ? { ...f, clip: fc } : f)) }));
      copies.forEach((k) => {
        savedClipByFlyer.current[k] = fc;
      });
    }
    // Zapisany tor staje się tym wczytanym: kolejne kliknięcie ma mówić
    // "Aktualizuj", a nie "Nadpisz" własną pracę sprzed sekundy.
    setLoadedTrackIds((arr) => resize(arr, count, null).map((v, fi) => (idx.includes(fi) ? id : v)));
    if (!stepOpen) idx.forEach((k) => { savedClipByFlyer.current[k] = fc; });
    return id;
  };
  // Karta Toru: tor aktywnego flyera.
  const saveTrack = async (name, show) => {
    const id = await saveTrackFor([activeFlyer], name);
    if (show) await library.publish([...show.reveal.map((p) => ['poses', p, true]), ...(show.on === null ? [] : [['clips', id, show.on]])]);
  };

  const loadTrack = (saved) => {
    const target = edit.value.open ? 0 : activeFlyer;
    const n = leaveStep().count;
    /*
     * Wypalenie starego kształtu — jedyne miejsce, gdzie tor z bazy trafia do
     * edytora (patrz historia pliku). `savedClipByFlyer` wskazuje na WYPALONY tor.
     */
    const ready = bakeOrientation(saved, poseOf);
    setLoadedTrackIds((arr) => resize(arr, n, null).map((v, fi) => (fi === target ? saved.id : v)));
    editFlyerClip(target, () => ready);
    savedClipByFlyer.current[target] = ready;
    setSelectedByFlyerRaw((arr) => arr.map((v, fi) => (fi === target ? 0 : v)));
    setSeqView('figure'); // wczytanie zmienia edytor — ma być widoczny
    frameLoaded(n, ready);
    player.seek(0);
  };

  /*
   * Lot z filmu prosto do biblioteki (właściciel 11.11: „to, co na filmie, zapisywane jako Tor, Sekwencja albo
   * Figura”), nieopublikowany jak każdy zapis studia. Figura: jeden flyer na całym Torze, jak „Nowa Figura z tego
   * Toru”. Sekwencja: Tor i Figura na każdy odcinek filmu (zmiana Pozycji), po kolei. Oddaje opis do panelu.
   */
  const saveVideo = async (as, drafted, name) =>
    (await saveFilmFlight(as, drafted, name, { ...library, poseName: (id) => posesById.get(id)?.name ?? id })).text;

  /*
   * Szkic z pliku od razu zostaje w bazie, na półce „Szkice z filmu” (właściciel 26.12: „żeby nam nie uciekły”).
   * Ten sam plik wczytany drugi raz nie robi drugiego rekordu — pilnuje tego serwer.
   */
  const keepDraft = async (drafted) => {
    setDraftNote({ text: 'Zapisuję szkic w bazie…' });
    try {
      const { label } = await library.saveDraft(drafted);
      setDraftNote({ text: `Szkic jest w bazie: Tory, „Szkice z filmu”, „${label}”.` });
    } catch (err) {
      setDraftNote({ text: `Szkic nie zapisał się w bazie (${err.message}).`, retry: () => keepDraft(drafted) });
    }
  };
  const openAnalysis = async (file) => {
    setDraftNote(null);
    const drafted = (await video.openAnalysis(file))?.clip;
    if (drafted) await keepDraft({ ...drafted, label: drafted.label || file.name.replace(/(\.clips)?\.json$/, '') });
  };

  /** Tor z filmu (zakładka „Wideo") staje się Torem aktywnego flyera: niezapisany, jeden krok cofnięcia. */
  const loadVideoTrack = (drafted) => {
    // Jak `loadTrack`: z otwartego kroku Sekwencji wychodzimy, a Tor dostaje pierwszy flyer edytora.
    const target = edit.value.open ? 0 : activeFlyer;
    const n = leaveStep().count;
    setLoadedTrackIds((arr) => resize(arr, n, null).map((v, fi) => (fi === target ? null : v)));
    editFlyerClip(target, () => drafted);
    frameLoaded(n, drafted);
    setSelectedByFlyerRaw((arr) => arr.map((v, fi) => (fi === target ? 0 : v)));
  };

  /*
   * Formacja: N zapisanych torów spiętych referencjami (`clipId`) plus ich
   * rozstaw. Każdy slot musi wskazywać na JUŻ zapisany tor — inaczej zapis
   * formacji odwoływałby się do czegoś, czego serwer jeszcze nie zna. Dlatego zapis
   * Figury zapisuje najpierw jej Tory (plan: `planTrackSaves`), potem ją samą.
   */

  const saveFormation = async ({ name, code, group, disciplines }) => {
    const states = trackStates(flyers, trackIds, savedClipByFlyer.current, startClipByFlyer.current);
    const plan = planTrackSaves(
      name,
      states.map((st, i) => ({ id: st.id, dirty: st.dirty, clip: flyers[i].clip })),
      tracks
    );
    // Pytamy tylko wtedy, gdy aktualizowany Tor służy też gdzie indziej: w innej Figurze albo w opublikowanym
    // rekordzie widzą go inni. Odmowa przerywa zapis, zanim cokolwiek pójdzie na serwer.
    const graph = buildGraph({ tracks, formations: library.formations });
    const target = ownHit(name, library.formations)?.id;
    const risky = plan.flatMap(({ update }) => {
      if (!update) return [];
      const elsewhere = [...(graph.up.tracks.get(update.id) ?? [])]
        .filter((fid) => fid !== target)
        .map((fid) => `„${library.formations.find((f) => f.id === fid)?.label ?? fid}”`);
      const notes = [...(elsewhere.length ? [`też w Figurach: ${elsewhere.join(', ')}`] : []), ...(update.published ? ['opublikowany'] : [])];
      return notes.length ? [`• „${update.label}” — ${notes.join('; ')}`] : [];
    });
    if (risky.length && !window.confirm(`Zapis Figury „${name}” zmieni Tory używane także gdzie indziej:\n${risky.join('\n')}\nZapisać?`)) return false;

    const ids = [...trackIds];
    const done = [];
    let at = ''; // na czym stanęło, gdyby coś poszło nie tak
    const tory = (n) => (n === 1 ? '1 Tor' : `${n} Tory`);
    try {
      for (const { flyers: idx, name: trackName } of plan) {
        at = `Tor „${trackName}”`;
        const id = await saveTrackFor(idx, trackName);
        idx.forEach((k) => {
          ids[k] = id;
        });
        done.push(trackName);
      }
      at = `Figura „${name}”`;
      const id = await library.saveFormation({
        name,
        count,
        flyers: flyers.map((f, i) => ({ clipId: ids[i], offset: f.offset, dt: f.dt ?? 0 })),
        group,
        code,
        disciplines,
      });
      // Figura właśnie zapisana pod tą nazwą staje się tą wczytaną — kolejny
      // zapis pod tą samą nazwą ma mówić "Aktualizuj", nie straszyć "Nadpisz".
      setLoadedFormationId(id);
      setSavedNote(`Zapisano: ${done.length ? `${tory(done.length)} i ` : ''}Figurę „${name}”.`);
      return id;
    } catch (err) {
      // Zapisane Tory zostają zapisane i wczytane (`saveTrackFor`), więc ponowienie ich nie dubluje. Bez
      // żadnego zapisanego Toru wystarcza baner biblioteki (409, 400, brak sieci) — nic się nie zmieniło.
      if (done.length) {
        library.showConflict(
          `Zapisano: ${tory(done.length)} z ${plan.length}, ale zapis stanął na: ${at}. Figura „${name}” nie została zapisana — zapisz ją jeszcze raz, zapisane Tory zostaną użyte.`
        );
      }
      throw err;
    }
  };

  /** „Za liderem" (E4): jeden krok Ctrl+Z; wszyscy wskazują zapisany Tor lidera. */
  const followLeaderAction = (delta) => {
    edit.commit((v) => ({ ...v, flyers: followLeader(v.flyers, delta) }));
    setLoadedTrackIds((ids) => resize(ids, count, null).map(() => ids[0] ?? null));
    setSelectedByFlyerRaw((sel) => sel.map(() => sel[0] ?? 0));
  };

  const loadFormation = (saved) => {
    leaveStep();
    const nextFlyers = saved.flyers.map((slot) => {
      const rec = tracks.find((t) => t.id === slot.clipId);
      const readyClip = rec ? bakeOrientation(rec, poseOf) : emptyClip();
      // Podświetlenie w katalogu ma pokazywać REALNĄ pozycję pierwszego waypointu
      // wczytanego toru, nie sztywne "Neutral Door" — inaczej instruktor
      // strojący pozę zaraz po wczytaniu widzi złą bazę w panelu.
      const poseId = poseIdAt(readyClip, 0)?.poseId ?? DEFAULT_POSE_ID;
      return { poseId, clip: readyClip, offset: slot.offset, dt: slot.dt ?? 0 };
    });
    edit.commit((v) => ({ ...v, count: saved.count, flyers: nextFlyers }));
    setActiveFlyer(0);
    setSelectedByFlyerRaw(nextFlyers.map(() => 0));
    setLoadedTrackIds(saved.flyers.map((s) => s.clipId));
    setLoadedFormationId(saved.id);
    // Karta Figury w kroku „Szyk" startuje z pól wczytanej Figury (remount po `n`) — inaczej zapis tuż po
    // wczytaniu gubiłby kod i grupę.
    setFigureDraft((d) => ({
      name: saved.label ?? '',
      code: saved.code ?? '',
      group: saved.group ?? 'free',
      disciplines: saved.disciplines ?? [],
      n: d.n + 1,
    }));
    nextFlyers.forEach((f, i) => {
      savedClipByFlyer.current[i] = f.clip;
    });
    setSeqView('figure'); // wczytanie zmienia edytor — ma być widoczny
    frameLoaded(nextFlyers.length, nextFlyers[0]?.clip);
    player.seek(0);
  };

  /**
   * „+ Nowy Tor z Pozycją" (K1): aktywny flyer dostaje świeży Tor z jednym waypointem
   * w tej Pozycji (stempel `poseId` na pierwszym, jak przy zapisie). Zmienia się tylko
   * jego slot; jedna zmiana w historii, więc Ctrl+Z wraca — jak przy wczytaniu Toru.
   */
  const newTrackInPose = (id) => {
    const target = edit.value.open ? 0 : activeFlyer;
    const left = leaveStep();
    const p = catalogue.find((c) => c.id === id) ?? DEFAULT_POSE;
    const fresh = flyerIn(p, left.flyers[target].offset);
    edit.commit((v) => ({
      ...v,
      flyers: v.flyers.map((f, i) =>
        i === target ? { ...f, poseId: p.id, clip: setWaypointPose(fresh.clip, 0, p.id) } : f
      ),
    }));
    setLoadedTrackIds((arr) => resize(arr, left.count, null).map((v, i) => (i === target ? null : v)));
    setSelectedByFlyerRaw((arr) => arr.map((v, i) => (i === target ? 0 : v)));
    setTab('waypoint');
    setSeqView('figure');
    frameLoaded(left.count, fresh.clip);
    player.seek(0);
  };

  /**
   * Telefon ogląda, nie układa: wybór z Biblioteki pokazuje sam rekord, solo i od początku, i zwija arkusz.
   * W studiu ten sam klik trafia do edytora — Pozycja na zaznaczony waypoint, Tor do slotu aktywnego flyera.
   */
  const stopPlaying = () => player.playing && player.toggle();
  const watchSolo = (flyer, trackId) => {
    stopPlaying();
    leaveStep();
    // Otwarta Sekwencja schodzi ze sceny; niezapisana zostaje w edytorze.
    edit.commit((v) => ({ ...v, count: 1, flyers: [flyer], sequence: dirtySequence ? v.sequence : null }));
    if (!dirtySequence) setSeqSaved(null);
    setActiveFlyer(0);
    setSelectedByFlyerRaw([0]);
    setLoadedTrackIds([trackId]);
    setLoadedFormationId(null);
    setSeqView('figure');
    player.seek(0);
    setPanelOpen(false);
  };
  const watchPose = (id) => {
    const p = catalogue.find((c) => c.id === id) ?? DEFAULT_POSE;
    const fresh = flyerIn(p, FORMATION_PRESETS[1][0]);
    watchSolo({ ...fresh, clip: setWaypointPose(fresh.clip, 0, p.id) }, null);
  };
  const watchTrack = (rec) => {
    const ready = bakeOrientation(rec, poseOf);
    watchSolo({ poseId: poseIdOf(ready), clip: ready, offset: FORMATION_PRESETS[1][0], dt: 0 }, rec.id);
    savedClipByFlyer.current[0] = ready;
  };
  const watchFigure = (rec) => {
    stopPlaying();
    loadFormation(rec);
    setPanelOpen(false);
  };
  const watchSequence = (rec) => {
    stopPlaying();
    if (openSequence(rec)) setPanelOpen(false);
  };
  // Dopiero w następnym renderze listy mają kopię zatwierdzonego szkicu i to, z czego się składa.
  useEffect(() => {
    if (!reopen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- wczytanie do edytora, jak link do rekordu
    if (reopen.level === 'poses') watchPose(reopen.id);
    const rec = (reopen.level === 'figures' ? library.formations : library.sequences).find((r) => r.id === reopen.id);
    if (rec) (reopen.level === 'figures' ? watchFigure : watchSequence)(rec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reopen]);

  /**
   * „→ Figura" (K2): nowa Figura 1-way z tego Toru — dokładnie wczytanie Figury, której
   * jedynym flyerem jest ten Tor (bez id, więc zapis to nowy rekord). Podpowiada nazwę.
   */
  const trackToFigure = (rec) => {
    loadFormation({ id: null, count: 1, flyers: [{ clipId: rec.id, offset: FORMATION_PRESETS[1][0], dt: 0 }] });
    setFigureDraft((d) => ({ ...d, name: rec.label }));
    // Karta Figury stoi w kroku „Szyk"; zakładka biblioteki idzie za nią (Ctrl+S).
    panel.setTab('figures');
    setTab('szyk');
  };

  /** Figura od zera z tego, co jest w edytorze: żadna nie jest wczytana, karta ma puste pola. */
  const newFigure = () => {
    leaveStep();
    setLoadedFormationId(null);
    setFigureDraft((d) => ({ name: '', code: '', group: 'free', disciplines: [], n: d.n + 1 }));
    panel.setTab('figures');
    goToName('figure');
  };

  /**
   * „Nowy" w nagłówku biblioteki (blok „Od czego zacząć" w kolumnie edycji zdjęty 2026-10-26). Zakładka
   * biblioteki idzie za wyborem (z krokiem kolumny wskazuje kartę dla Ctrl+S); pytań o porzucenie zmian
   * nie ma ponad tymi, które zadają same akcje (Sekwencja), reszta wraca przez Ctrl+Z.
   */
  const startNew = (what) => {
    panel.setEditorCollapsed(false);
    if (what === 'sequence') {
      newSequence();
    } else if (what === 'figure') {
      newFigure();
    } else if (what === 'track') {
      newTrackInPose(tuningPose.id);
      panel.setTab('tracks');
      setTab('tor');
    } else {
      panel.setTab('poses');
      goToName('pose');
    }
  };

  /*
   * Niezapisana praca ginie razem z kartą, a przygotowanie briefingu to
   * kilkanaście ruchów suwakami. Pilnujemy CAŁEGO toru KAŻDEGO flyera — waypointów,
   * ich ułożeń, pętli i zwrotu — a nie licznika zmian zaznaczonego waypointu: ten
   * spada do zera po kliknięciu w sąsiedni waypoint i ostrzeżenie znikało
   * w połowie roboty.
   *
   * Pusty tor startowy nie jest pracą, więc nie ostrzegamy o samym wejściu.
   */
  useEffect(() => {
    // Świeży edytor: nietknięty to dokładnie tor startowy każdego flyera.
    const untouched = flyers.every(
      (f, i) => f.clip === (savedClipByFlyer.current[i] ?? startClipByFlyer.current[i])
    );
    // Widz niczego nie zapisuje — klik w Pozycję zmienia tor, ale to nie jest praca do stracenia.
    if (viewer || (untouched && !dirtySequence)) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [flyers, dirtySequence, viewer]);

  /*
   * Link prosto do rekordu (`?pose=<slug>` itd.): otwiera go raz, gdy jego lista już przyszła z API.
   * Nieznany albo nieopublikowany slug = zwykły start, ale dopiero gdy biblioteka się wczytała (`settled`).
   * Widz bez linku też czeka na bibliotekę i startuje w locie na brzuchu, a nie w drzwiach.
   * `linkDone` trzyma scenę pod ekranem wczytywania (`linkPending`), żeby widz nie zobaczył startu, który
   * po chwili skacze do rekordu.
   */
  const link = useMemo(() => parseLink(window.location.search), []);
  const [linkDone, setLinkDone] = useState(!link && !viewer);
  // Rekordu z linku nie ma (literówka, skasowany, nieopublikowany): player mówi to widzowi i daje całą bibliotekę.
  const [linkMissing, setLinkMissing] = useState(false);
  // Kto wybrał lot z całej biblioteki, ma ją dalej po przeładowaniu; skopiowany adres tego nie niesie.
  const [fromWhole] = useState(() => Boolean(window.history.state?.whole));
  // Tor z Pozycją, której gość nie dostaje z API, poleciałby w złej sylwetce — dla widza takiego Toru nie ma
  // (zasada z 25.10; na produkcji są Tory opublikowane przed nią).
  const shownTracks = viewer
    ? tracks.filter((t) => t.published !== false && t.waypoints.every((w) => !w.poseId || posesById.has(w.poseId)))
    : tracks;
  // To samo piętro wyżej: Figura z takim Torem i Sekwencja z taką Figurą.
  const shownFigures = viewer
    ? library.formations.filter((f) => f.published !== false && f.flyers.every((s) => shownTracks.some((t) => t.id === s.clipId)))
    : library.formations;
  const shownSequences = viewer
    ? library.sequences.filter((q) => q.published !== false && q.steps.every((s) => shownFigures.some((f) => f.id === s.figure)))
    : library.sequences;
  // Widz dostaje Pozycję na wysokości lotu, jak z listy; `choosePose` zostawiłby ją na wysokości stania w drzwiach.
  const openPose = (id) => (viewer ? newTrackInPose(id) : choosePose(id));
  useEffect(() => {
    if (linkDone) return;
    const find = (list) => list.find((r) => r.id === link.slug);
    const open = link && {
      pose: () => custom.some((p) => p.id === link.slug) && (openPose(link.slug), true),
      track: () => find(shownTracks) && (loadTrack(find(shownTracks)), true),
      figure: () => find(shownFigures) && (loadFormation(find(shownFigures)), true),
      // Sekwencje przychodzą osobnym zapytaniem — bez Figur otwarłaby się pusta.
      sequence: () =>
        library.formations.length > 0 && find(shownSequences) && (openSequence(find(shownSequences)), true),
    }[link.type];
    // Jednorazowo, gdy przyjdą dane z API (zewnętrzne źródło) — to nie kaskada renderów.
    const opened = Boolean(open?.());
    if (!opened && !library.settled) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!opened && viewer) openPose((catalogue.find((p) => p.id === 'belly-neutral') ?? catalogue[0]).id);
    setLinkDone(true);
    setLinkMissing(Boolean(link) && !opened && custom.length > 0); // pusta lista = awaria API, nie zły link
    // Otwiera się raz, gdy przyjdą dane — funkcje otwierające są świeże przy każdym renderze.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custom, tracks, library.formations, library.sequences, library.settled]);

  // `useHistory` zwraca nowy obiekt `edit` przy KAŻDYM renderze (nie memoizuje
  // się), a `Studio` re-renderuje się przy każdym ruchu suwaka — listener niżej
  // ma więc czytać zawsze najnowsze `undo`/`redo` bez ponownego dołączania się
  // do `window` za każdym razem. Stąd ref zamiast `edit` wprost w zależnościach.
  const editRef = useRef(edit);
  useEffect(() => {
    editRef.current = edit;
  });

  // Ctrl+Z / Ctrl+Shift+Z. Pole nazwy pozycji ma własne cofanie w przeglądarce,
  // więc przy wpisywaniu tekstu skrót zostawiamy w spokoju.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
      e.preventDefault();
      if (e.shiftKey) editRef.current.redo();
      else editRef.current.undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /*
   * Kontekstowe przełączanie zakładek. Scena woła to RAZ, na starcie gestu:
   * gdyby leciało przy każdym ruchu myszy, zakładka migałaby w trakcie
   * przeciągania. Gdyby przeszkadzało, wyłączenie to skasowanie tej linii
   * z propsa `onGrab` niżej.
   */
  // Ani edycja w pasku, ani gest uchwytem w scenie nie zwijają biblioteki, przy żadnej szerokości
  // (właściciel 14.10: „cały panel można zwinąć” — ręcznie, »/«; 12.10 zwijała się przy każdej edycji).
  const grab = (what) => setTab(what === 'waypoint' ? 'waypoint' : 'cialo');

  const shot = `${view} ${scenery.kind} ${scenery.hall}`;
  // Klik w ciało na scenie (sesja 10): suwaki tej części i podjazd kamery. Nie w okładce ani na zdjęciu: tam kadr już stoi.
  const pickBody = (i, part, at) => {
    setActiveFlyer(i);
    // Przy Torze albo Szyku pierwszy klik w innego flyera tylko go wybiera.
    if (i !== activeFlyer && tab !== 'cialo') return;
    setTab('cialo');
    openSliders(BODY_PARTS[part].group, part);
    if (!JUDGE_VIEWS[view]) setFocus({ at, shot }); // kamera sędziego stoi (FAI 4.3)
    focusSliders();
  };
  const bodyPick = viewOnly || inSequence || exp || coverMode || photo || videoOn ? null : pickBody;
  // Nowe ujęcie, sceneria, okładka, zdjęcie albo lot ze „Śledź” kończą podjazd, a kamera zostaje, gdzie jest.
  if (focus && (focus.shot !== shot || !bodyPick || (follow && player.playing))) setFocus(null);
  // Suwaki ciała leżą na scenie: nie w eksporcie, okładce, na zdjęciu ani w widoku Sekwencji.
  const slidersOn = !viewOnly && !inSequence && !exp && !coverMode && !photo && tab === 'cialo' && Boolean(openGroup);

  /*
   * Grupy zamiast płaskiej listy propsów do `ControlPanel` — każda odpowiada
   * jednej zakładce panelu (Pozycja / Tor / Figura / Sekwencja, pasek-boczny
   * L1). Kamera/widok wyjechały na listwę nad sceną (patrz `cameraProps` niżej).
   * Grupowanie obiektów, nie Context — nic nie zakłada o kształcie danych.
   */
  // Stan Toru każdego flyera dla kart panelu i kropki zmian (pasek-boczny, Z3/Z6).
  // eslint-disable-next-line react-hooks/refs -- odniesienia zmieniają się tylko razem z `flyers` (historia) albo `loadedTrackIds` (stan), więc render po nich i tak następuje; brak odniesienia liczy się jako czysty
  const trackState = trackStates(flyers, trackIds, savedClipByFlyer.current, startClipByFlyer.current);
  const trackStatus = (s) => (s.id == null ? 'new' : s.dirty ? 'dirty' : 'clean');
  // Ile Torów używa tej Pozycji — „Tory tej Pozycji (n) ›" w karcie Pozycji.
  const poseTracks = useMemo(() => usedBy(buildGraph({ tracks }), 'poses', tuningPose.id), [tracks, tuningPose.id]);
  const poseProps = {
    pose: tuningPose,
    poses: catalogue,
    kinds: library.poseKinds,
    poseId: base.id,
    onPoseChange: phoneLab ? watchPose : choosePose,
    onPoseDelete: removePose,
    onPoseReorder: library.reorderPoses,
    onPoseSave: savePose,
    tracksCount: poseTracks,
    onShowTracks: () => showInLibrary('poses', tuningPose.id, 'tracks'),
  };
  const trackProps = {
    tracks,
    onTrackSave: saveTrack,
    onTrackLoad: phoneLab ? watchTrack : loadTrack,
    onTrackDelete: library.removeTrack,
    loadedTrackId: trackIds[activeFlyer],
    newOnly: mode === 'step',
    // Zapisane Pozycje klatek, których goście strony nie widzą — „Pokaż na stronie” wypisuje je do zaznaczenia.
    // Cudzej nie pokaże nikt poza autorem i adminem (403), więc jej pole jest wyłączone.
    hiddenPoses: catalogue
      .filter((p) => p.custom && !p.published && clip.waypoints.some((_, i) => poseOf(clip, i, base)?.id === p.id))
      .map((p) => ({ id: p.id, name: p.name, foreign: p.mine === false && !admin })),
    flyerLabel: count > 1 ? `P#${activeFlyer + 1}` : null,
    status: trackStatus(trackState[activeFlyer]),
    dirty: trackState[activeFlyer].dirty,
    trackIds,
    onNewTrackIn: phoneLab ? null : newTrackInPose,
    onToFigure: phoneLab ? null : trackToFigure,
    onApprove: approvable(tracks.find((t) => t.id === trackIds[activeFlyer])),
  };
  /*
   * Okładka (tryb „Okładka”, plan strony Task 12): najbardziej złożony otwarty rekord — Sekwencja,
   * Figura, Tor aktywnego flyera, a bez nich jego Pozycja — o ile jest zapisany i mój (serwer
   * i tak przepuści tylko autora albo superusera).
   */
  const mineOnly = (record) => (manageable(record) && (record.mine !== false || !record.draft) ? record : null);
  const [coverKind, openRecord] = (phoneLab ? mode === 'sequence' : sequence?.id)
    ? ['sequences', seqRecord]
    : loadedFormationId != null
      ? ['formations', library.formations.find((f) => f.id === loadedFormationId)]
      : trackIds[activeFlyer] != null
        ? ['clips', tracks.find((t) => t.id === trackIds[activeFlyer])]
        : ['poses', custom.find((p) => p.id === base.id)];
  const coverRecord = mineOnly(openRecord);
  // Uwagi do otwartego rekordu (`NotesPanel`). Niezapisana treść należy do rekordu, przy którym powstała.
  const noteKey = openRecord && `${coverKind}:${openRecord.id}`;
  const timed = coverKind !== 'poses' && sceneBounds.duration > 0;
  const moment = useCallback(
    () => Math.min(Math.max(player.time.current - sceneBounds.start, 0), sceneBounds.duration),
    [player.time, sceneBounds.start, sceneBounds.duration]
  );
  // Rysowanie na klatce lotu: biblioteka na telefonie i Laboratorium, zapisany rekord, pusta reszta ekranu.
  const canDraw = !viewer && openRecord && !exp && !photo && !coverMode && !videoOn && !flown && !(scenery.kind === 'tunnel' && scenery.hall === 'section');
  const still = useCallback(() => 0, []);
  const draw = useDrawing({
    target: canDraw ? `${coverKind}/${openRecord.id}` : null,
    player,
    moment: timed ? moment : still,
    start: sceneBounds.start,
    duration: timed ? sceneBounds.duration : 0,
  });
  const seekNote = (t) => {
    if (player.playing) player.toggle();
    player.seek(sceneBounds.start + t);
  };
  const noteProps = manageable(openRecord)
    ? {
        notes: notesOf(library.notes, coverKind, openRecord.id),
        moment: timed ? moment : null,
        onSeek: seekNote,
        text: noteText[noteKey] ?? '',
        onText: (text) => setNoteText((all) => ({ ...all, [noteKey]: text })),
        saving: noteSaving,
        onAdd: async () => {
          setNoteSaving(true);
          const t = timed ? Math.round(moment() * 100) / 100 : null;
          const saved = await library.addNote({ kind: coverKind, slug: openRecord.id, t, text: noteText[noteKey], view: { ...VIEWS, ...JUDGE_VIEWS }[view]?.label ?? '' });
          setNoteSaving(false);
          if (saved) setNoteText((all) => ({ ...all, [noteKey]: '' }));
        },
        onDone: library.closeNote,
        onRemove: (n) => window.confirm(`Usunąć uwagę „${n.text}”?`) && library.removeNote(n),
      }
    : null;
  // Tryb gaśnie, gdy nie ma czego zapisać albo otwarto eksport (bufor płótna ma wtedy rozmiar filmu,
  // więc okładka miałaby kadr filmu, nie sceny) — i nie wraca sam, gdy rekord albo scena wrócą.
  if (coverMode && (!coverRecord || exp)) setCoverMode(false);
  // Dawne `viewProps` panelu — kamera wyjechała na listwę widoku (sesja 2026-09-22;
  // od układu 2026-10-12 listwa stoi nad sceną, w `Stage`).
  const cameraProps = {
    view,
    onViewChange: changeView,
    follow,
    onFollowToggle: toggleFollow,
    showShell,
    onShellToggle: () => setShowShell((v) => !v),
    showAir,
    onAirToggle: () => setShowAir((v) => !v),
    showCompetition: lines,
    onCompetitionToggle: toggleCompetition,
    handles,
    onHandlesToggle: () => setHandles((v) => !v),
    showPath,
    onPathToggle: () => setShowPath((v) => !v),
    scenery,
    onSceneryChange: changeScenery,
    onExport: () => {
      setPhoto(null);
      setExp({ format: 'pion', quality: 'fast', path: false, job: null });
    },
    coverMode,
    coverNote,
    recordSlotRef: setRecordSlot,
    // W trakcie zapisu zdjęcia „Okładka” i eksport czekają: wyjście z trybu zgubiłoby wynik zapisu.
    coverSaving: coverSaving || Boolean(photo?.saving),
    draw,
    onCoverMode: (on) => {
      setCoverNote(null);
      setPhoto(null);
      setCoverMode(on);
    },
    photo,
    // W Niebie bez spadochronu awatar wygląda na zapomnianego; publiczny player bierze tam Skydivera sam.
    photoHint: scenery.kind === 'sky' && avatars.some((key) => key !== 'skydiver') ? 'W Niebie lepszy Skydiver' : null,
    photoName: coverRecord?.name ?? coverRecord?.label ?? (sequence ? seqName : base.name) ?? '',
    onPhoto:
      vouchers && !viewer && !exp
        ? (format) => {
            setCoverMode(false);
            setPhoto(format && { format, saving: false, note: null });
          }
        : null,
    onPhotoSave: (name) => {
      setPhoto((p) => ({ ...p, saving: true, note: 'Zapisuję…' }));
      const done = (note) => setPhoto((p) => p && { ...p, saving: false, note });
      capturePhoto(r3f.current)
        .then((blob) => uploadVoucherPhoto(blob, name, scenery.kind))
        .then(
          () => done('Zapisane w galerii'),
          (err) => done(err?.body?.detail ?? 'Nie udało się zapisać zdjęcia.')
        );
    },
    onCover:
      coverRecord && !exp
        ? () => {
            setCoverSaving(true);
            setCoverNote('Zapisuję…');
            // `then`, a nie wywołanie wprost: błąd rzucony synchronicznie też ma trafić do `catch`.
            Promise.resolve()
              .then(() => captureStill(r3f.current))
              .then((blob) => uploadCover(coverKind, coverRecord.id, blob))
              .then(() => {
                setCoverMode(false);
                setCoverNote('Okładka zapisana');
                return library.publish([]); // świeże listy: kafel biblioteki pokazuje nową okładkę
              })
              .catch((err) => setCoverNote(err?.body?.detail ?? 'Nie udało się zapisać okładki.'))
              .finally(() => setCoverSaving(false));
          }
        : null,
    canExport: sceneBounds.duration > 0 && !exp && !coverMode && !photo?.saving,
  };
  /*
   * Publiczny player: własna nakładka zamiast listwy, osi i biblioteki, zawsze, skądkolwiek widz przyszedł.
   * Z linku do Pozycji albo Toru lista to sam temat (właściciel 25.10): Pozycja i Tory, które się od niej zaczynają.
   * W każdym innym wypadku: wszystko, co opublikowane.
   * Lab na telefonie ma tę samą nakładkę, a zamiast listy — swoją Bibliotekę w arkuszu (`library`).
   */
  const viewerShell = viewOnly && buildViewerShell();
  /** Ocena, zdjęcie i publikacja oglądanego rekordu na telefonie (właściciel 30.12.2026). */
  function buildReview(level, rec) {
    if (!manageable(rec)) return null;
    const lists = { poses: custom, tracks, figures: library.formations, sequences: library.sequences };
    const names = (rows) => rows.map((r) => `• ${LEVEL_WORD[r.level]} ${r.record.name ?? r.record.label}`).join('\n');
    // Szkicu nie publikuje się i nie fotografuje: najpierw „Zatwierdź” robi z niego własny rekord.
    const filmDraft = rec.draft && rec.mine === false;
    return {
      state: reviewState(rec),
      approved: rec.approved,
      needsFix: rec.needsFix,
      published: rec.published,
      onApprove: rec.published ? null : () => reviewAs(level, rec, rec.approved ? 'todo' : 'approved'),
      onFix: () => {
        if (player.playing) player.toggle(); // uwaga dotyczy momentu, na który właśnie patrzę
        if (!rec.needsFix) reviewAs(level, rec, 'fix');
      },
      notes: noteProps && {
        ...noteProps,
        onClear: rec.needsFix && noteProps.notes.every((n) => n.done) ? () => reviewAs(level, rec, 'todo') : null,
      },
      // Rozpiskę rolek układa właściciel. Szkic też można przypiąć: po zatwierdzeniu rolka przechodzi na kopię.
      onReels: admin ? library.loadReels : null,
      reels: {
        reels: library.reels,
        kind: KIND[level],
        slug: rec.id,
        saving: reelSaving,
        onToggle: async (reel, on) => {
          setReelSaving(true);
          await library.pinToReel(reel, KIND[level], rec.id, on);
          setReelSaving(false);
        },
      },
      onPhoto: filmDraft
        ? null
        : () => {
            if (player.playing) player.toggle();
            setPanelOpen(false);
            cameraProps.onCoverMode(true);
          },
      onPublish: filmDraft
        ? null
        : () => {
            const graph = buildGraph({ tracks, formations: library.formations, sequences: library.sequences });
            const name = `„${rec.name ?? rec.label}”`;
            const others = (rec.published ? shownUsers : hiddenParts)(graph, lists, level, rec.id);
            const more = others.length ? `\n\nRazem z tym ${rec.published ? 'zniknie' : 'pokaże się'}:\n${names(others)}` : '';
            if (!window.confirm(`${rec.published ? 'Ukryć na stronie' : 'Pokazać wszystkim na stronie'} ${name}?${more}`)) return;
            const items = rec.published ? [] : others.map((o) => [KIND[o.level], o.record.id, true]);
            library.publish([...items, [KIND[level], rec.id, !rec.published]]);
          },
    };
  }
  function buildViewerShell() {
    const track = tracks.find((t) => t.id === trackIds[activeFlyer]);
    const [type, shown] = (phoneLab ? mode === 'sequence' : sequence?.id)
      ? ['sequence', seqRecord]
      : loadedFormationId != null
        ? ['figure', library.formations.find((f) => f.id === loadedFormationId)]
        : track
          ? ['track', track]
          : ['pose', base];
    const level = { pose: 'poses', track: 'tracks', figure: 'figures', sequence: 'sequences' }[type];
    const from = type === 'track' ? catalogue.find((p) => p.id === startPose(shown)) : type === 'pose' ? base : null;

    const whole = !['pose', 'track'].includes(link?.type) || linkMissing || fromWhole;
    const item = (kind, rec, note, onPick) => ({
      id: `${kind}:${rec.id}`,
      name: rec.name ?? rec.label,
      note,
      active: kind === type && rec.id === shown?.id,
      onPick: () => {
        // Skopiowany adres ma prowadzić do tego, co widać.
        window.history.replaceState({ whole }, '', viewerQuery(kind, rec.id, window.location.search));
        // Figura i Sekwencja mają własną liczbę flyerów i zegar, więc wchodzi się do nich i wychodzi z linku.
        if (!onPick || type === 'figure' || type === 'sequence') window.location.reload();
        else onPick();
      },
    });
    const poseItem = (p) =>
      item('pose', p, tx('pozycja'), () => {
        // Sama Pozycja nie ma osi czasu — odtwarzanie Toru staje, żeby nie grało bez przycisków.
        if (player.playing) player.toggle();
        newTrackInPose(p.id);
      });
    const trackItem = (t) => item('track', t, whole ? tx('tor') : null, () => loadTrack(t));
    const tracksOf = (poseId) => shownTracks.filter((t) => startPose(t) === poseId).map(trackItem);
    const topicId = link?.type === 'track' ? startPose(tracks.find((t) => t.id === link.slug)) : link?.slug;
    const poses = catalogue.filter((p) => p.published !== false);
    const items = whole
      ? [
          ...poses.flatMap((p) => [poseItem(p), ...tracksOf(p.id)]),
          ...shownFigures.map((f) => item('figure', f, tx('figura'))),
          ...shownSequences.map((q) => item('sequence', q, tx('sekwencja'))),
        ]
      : [...catalogue.filter((p) => p.id === topicId).map(poseItem), ...tracksOf(topicId)];
    return {
      title: shown?.name ?? shown?.label ?? '',
      subtitle: [
        { pose: tx('Pozycja'), track: tx('Tor'), figure: tx('Figura'), sequence: tx('Sekwencja') }[type],
        type === 'pose' ? orientationLabel(base.orientation) : from?.name,
      ]
        .filter(Boolean)
        .join(' · '),
      backUrl: libraryUrl(from?.orientation),
      bookingUrl: bookingUrl(shown?.id),
      // Instruktor bez linku nie ma innej drogi do studia niż ta lista.
      loginUrl: whole ? '/login/' : null,
      startUrl,
      library: phoneLab
        ? {
            open: panelOpen,
            onOpenChange: setPanelOpen,
            follow,
            onFollowToggle: toggleFollow,
            id: recordId(level, shown),
            slug: shown?.id,
            note: coverNote,
            draw,
            review: buildReview(level, type === 'pose' ? custom.find((p) => p.id === base.id) : shown),
            line: type === 'track' && flownSnake
              ? { flight: flownSnake, reference: referenced, onReference: flyReference, onLeave: leaveReference }
              : null,
          }
        : null,
      missing: linkMissing,
      whole,
      items,
      player,
      start: sceneBounds.start,
      duration: type === 'pose' ? 0 : sceneBounds.duration,
      view,
      onViewChange: changeView,
      scenery,
      onSceneryChange: changeScenery,
      // Warstwy Szyba, Linie i Tor jak w studiu (właściciel 28.10); zgaszenie Linii wyprowadza z ujęcia sędziego.
      showShell,
      onShellToggle: cameraProps.onShellToggle,
      showAir,
      onAirToggle: cameraProps.onAirToggle,
      showCompetition: lines,
      onCompetitionToggle: toggleCompetition,
      showPath,
      onPathToggle: cameraProps.onPathToggle,
      direction,
      onDirectionToggle: toggleDirection,
      avatar: viewerAvatar(avatars[0], scenery),
      onAvatarChange: (key) => {
        const next = avatars.map(() => key);
        setAvatars(next);
        saveAvatars(next);
      },
      tunnelPart,
      onTunnelPartPick: setTunnelPart,
    };
  }
  const viewerTitle = viewer && viewerShell.title;
  useEffect(() => {
    if (viewerTitle) document.title = `${viewerTitle} · Made4`;
  }, [viewerTitle]);
  const formationProps = {
    locked: mode === 'step',
    onFormationCopy: (id) => library.copy('formations', id),
    addToSequence:
      sequence && mode !== 'step' && !phoneLab
        ? {
            canAdd: (f) => !sequence.count || f.count === sequence.count,
            titleFor: (f) =>
              sequence.count && f.count !== sequence.count
                ? `${f.count}-way — Sekwencja jest ${sequence.count}-way`
                : sequence.steps.length
                  ? `Wstaw po kroku ${sel + 1}`
                  : 'Pierwszy krok — ustala liczbę flyerów Sekwencji',
            onAdd: addFigureToSequence,
            where: sequence.steps.length ? `po kroku ${sel + 1} w „${seqName}”` : `jako pierwszy krok „${seqName}”`,
            onBack: () => panel.setTab('sequences'),
          }
        : null,
    formations: library.formations,
    loadedFormationId,
    onFormationSave: saveFormation,
    onFormationLoad: phoneLab ? watchFigure : loadFormation,
    onFormationDelete: library.removeFormation,
    colors: FLYER_COLORS,
    flyerTracks: trackState.map((s) => {
      const rec = tracks.find((t) => t.id === s.id);
      return { label: rec?.label ?? null, dirty: s.dirty, draft: foreignDraft(rec) };
    }),
    draft: figureDraft,
    disciplines: library.disciplines,
  };
  // Szyk i przełącznik flyera mieszkają w kolumnie edycji (pasek-boczny, B1–B2).
  const szykProps = {
    formationCounts: FORMATION_COUNTS,
    formationCount: count,
    onFormationCountChange: setFormationCount,
    activeFlyer,
    flyerOffset: flyers[activeFlyer].offset,
    onFlyerOffsetChange: (offset) => setFlyerOffset(activeFlyer, offset),
    flyerDt: flyers[activeFlyer].dt ?? 0,
    onFlyerDtChange: (dt) => setFlyerDt(activeFlyer, dt),
    onFollowLeader: followLeaderAction,
    offLeader: offLeaderFlyers(flyers, trackIds),
    locked: mode === 'step',
    avatar: avatars[activeFlyer],
    onAvatarChange: (key) => setAvatar(activeFlyer, key),
    helmet,
    onHelmetChange: pickHelmet,
  };
  const flyerSwitch = {
    count,
    activeFlyer,
    allFlyers,
    colors: FLYER_COLORS,
    onSelect: setActiveFlyer,
    onAllToggle: toggleAllFlyers,
  };
  const sequenceProps = {
    editorKey: `${sequence?.id ?? 'nowa'}|${seqEpoch}`,
    editor: {
      sequence,
      record: seqRecord,
      draftName: seqDraft,
      sequences: library.sequences,
      disciplines: library.disciplines,
      baked,
      sel,
      mode,
      figureOf,
      dirty: dirtySequence,
      canRepeat: sequence ? canRepeat(sequence.steps) : false,
      onSelect: selectStep,
      onOpen: openStep,
      onWarning: (row) => {
        selectStep(row.step);
        player.seek(row.at);
      },
      onRepeat: repeatSequence,
      onShowLibrary: showFigureLibrary,
      onNew: newSequence,
      onClose: closeSequence,
      onSave: saveSequence,
    },
    saved: {
      sequences: library.sequences,
      loadedId: sequence?.id ?? null,
      onOpen: phoneLab ? watchSequence : openSequence,
      onDelete: library.removeSequence,
      onCopy: (id) => library.copy('sequences', id),
    },
    generator: {
      pools: library.pools,
      onCompose: composeSequence,
    },
  };

  // Zakładka „Wideo" z filmem: film na lewej połowie sceny, Swobodna podjeżdża do awatara (`VIDEO_VIEW`).
  const film = videoOn ? <FilmPane video={video} corrected={Boolean(corrected)} /> : null;

  // Pasek edycji pod playerem (`Stage`); w „tylko podgląd" (telefon, widok widza) go nie ma.
  const editColumn = !viewOnly && (
    <EditColumn
      recordSlot={recordSlot}
      tab={tab}
      onTabChange={setTab}
      collapsed={panel.editorCollapsed}
      onCollapsedChange={panel.setEditorCollapsed}
      height={panel.editorHeight}
      onHeightChange={panel.setEditorHeight}
      libraryTab={panel.tab}
      onNeedName={goToName}
      poseProps={poseProps}
      trackProps={trackProps}
      formationProps={formationProps}
      sequenceProps={sequenceProps}
      sequenceBar={sequenceBar}
      szykProps={szykProps}
      videoProps={{ video, corrected, draftNote, onOpen: openAnalysis, onAccept: acceptVideo, onTrack: loadVideoTrack, onSave: saveVideo }}
      flyerSwitch={flyerSwitch}
      wind={wind}
      onWindChange={patchWind}
      clip={clip}
      selectedWaypoint={selectedWaypoint}
      picked={picked}
      onPick={pickWaypoints}
      onRemove={dropWaypoint}
      smoothSeconds={smoothed?.seconds ?? 0}
      smoothParts={smoothParts}
      onSmooth={smoothPicked}
      onSmoothParts={changeSmoothParts}
      onGestureStart={edit.beginGesture}
      onGestureEnd={edit.endGesture}
      player={player}
      onMove={moveSelected}
      onLoopToggle={toggleLoop}
      waypointHeading={headingAt(clip, selectedWaypoint)}
      waypointHeadingOwn={Number.isFinite(activeWaypoint?.heading)}
      onWaypointHeadingChange={changeWaypointHeading}
      onOrientationSpread={spreadOrientation}
      patterns={PATTERNS}
      onPatternInsert={applyPattern}
      reference={referenced}
      onReference={flyReference}
      onNarrowest={() => flyReference(null)}
      onReferenceLeave={leaveReference}
      patternMode={patternMode}
      onPatternModeChange={setPatternMode}
      patternWaypoints={patternWaypoints}
      onPatternWaypointsChange={setPatternWaypoints}
      onWaypointSpread={spreadWaypointToAll}
      onWaypointSpreadForward={spreadWaypointForward}
      onWaypointSpreadPicked={spreadWaypointToPicked}
      trackSize={clipSize(clip)}
      onTrackScale={scaleTrack}
      patternPeriod={patternPeriod}
      onPatternPeriodChange={setPatternPeriod}
      limit={limit}
      waypointLimit={selectedLimit}
      currentPoseName={base.name ?? base.id}
      onWaypointPoseAssign={assignPose}
      onWaypointPoseClear={clearPose}
      pose={tuningPose}
      changed={changed}
      symmetric={symmetric}
      // Okładka i zdjęcie chowają suwaki, więc wybór partii z paska z nich wychodzi.
      openGroup={coverMode || photo ? null : openGroup}
      onOpenGroupChange={(group) => {
        if (coverSaving || photo?.saving) return;
        setCoverMode(false);
        setPhoto(null);
        openSliders(group);
      }}
      onSymmetryToggle={toggleSymmetry}
      onAlignSides={alignSides}
      onResetPose={resetPose}
      onUndo={edit.undo}
      onRedo={edit.redo}
      canUndo={edit.canUndo}
      canRedo={edit.canRedo}
    />
      
  );

  return (
    <div className={viewerShell ? 'app app--viewer' : viewOnly ? 'app' : 'app app--lab'}>
      {!viewer && (
        <ControlPanel
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          viewOnly={viewOnly}
          admin={admin}
          startUrl={startUrl}
          onBlocked={library.showConflict}
          notes={!viewOnly && noteProps?.notes.length > 0 ? noteProps : null}
          onNew={startNew}
          filter={libraryFilter}
          onFilterChange={setLibraryFilter}
          onGo={showInLibrary}
          tab={panel.tab}
          onTabChange={panel.setTab}
          collapsed={panel.collapsed}
          onCollapsedChange={panel.setCollapsed}
          dirty={{
            poses: changed > 0,
            // W otwartym kroku flyerzy są kroku — jego zmiany pokazuje kropka Sekwencji (Z6).
            tracks: mode !== 'step' && trackState.some((s) => s.dirty),
            sequences: dirtySequence,
          }}
          poseProps={poseProps}
          trackProps={trackProps}
          formationProps={formationProps}
          sequenceProps={sequenceProps}
        />
      )}

      <Stage
        viewOnly={viewOnly}
        viewerShell={viewerShell}
        editor={editColumn}
        film={film}
        draw={draw}
        cameraProps={cameraProps}
        sceneProps={{
          flyers: sceneFlyers,
          helmet,
          avatars: viewOnly ? avatars.map((key) => viewerAvatar(key, scenery)) : avatars,
          activeFlyer: sceneActive,
          onFlyerSelect: inSequence ? noop : setActiveFlyer,
          onBodyPick: bodyPick,
          bodyPart: slidersOn ? bodyPart : null,
          focus,
          selectedByFlyer: inSequence ? sceneFlyers.map(() => 0) : selectedByFlyer,
          picked: inSequence || flown ? null : picked,
          turns: referenced?.turns ?? null,
          ghost: smoothed && smoothed.from !== clip ? smoothed.from : (referenced?.snake.raw ?? beside),
          onWaypointSelect: inSequence ? noop : selectWaypointFor,
          onWaypointMove: inSequence ? noop : moveWaypointFor,
          onAim: inSequence ? noop : aimParamFor,
          // Widz ogląda sam przebieg Toru: linia bez kropek waypointów do przeciągania.
          // Tor z filmu w zakładce „Wideo" to podgląd: jego punktów nie ma w edytorze, więc nie ma czego przeciągać.
          pathEditable: !inSequence && !exp && !photo && !viewerShell && !flown,
          onPathPick: inSequence && !exp ? pickSequenceTime : null,
          ring: exp || photo ? null : ring,
          viewChosen,
          // Player: „Swobodna" obejmuje cały tunel (`PLAYER_VIEW` w CameraRig.jsx; w wąskim oknie krok dalej),
          // w Przekroju cały obieg powietrza.
          view: viewOnly && view === 'free' && !(scenery.kind === 'tunnel' && scenery.hall === 'section') ? (narrow ? 'playerPhone' : 'player') : film && view === 'free' && scenery.hall !== 'section' ? (flownHigh || flown?.eye ? 'film' : 'video') : view === 'free' && hasWhole(scenery) ? 'lab' : view,
          // Tor z filmu z kamerą odczytaną z filmu: w „Swobodnej" studio patrzy przez nią (`CameraRig`).
          eye: flown?.eye ?? null,
          filmOverlay: flown?.eye && video.overlay && !photo ? video.element.current : null,
          // W „Jak działa tunel” szyba jest zawsze — przełącznika Szyby tam nie ma.
          showShell: showShell || Boolean(viewerShell && scenery.kind === 'tunnel' && scenery.hall === 'section'),
          showCompetition: lines && !photo,
          showAir,
          wind: sceneWind,
          player,
          follow,
          handles: handles && !inSequence && !exp && !photo,
          handlesPart: tab === 'cialo' && PARTS.includes(openGroup) ? openGroup : null,
          // Niezależnie od warstwy „Punkty": osie nie są uchwytem, tylko legendą suwaków X/Y/Z.
          bodyAxes: axesOn && tab === 'cialo' && openGroup === BODY_PART && !inSequence && !exp && !photo,
          // Światło zza flyera tylko w filmie „jak z kamery”: podgląd i publiczny player zostają jak są (właściciel 23.12).
          rim: Boolean(exp?.job) && exp.quality === 'film',
          showPath: exp ? exp.path : !photo && (showPath || (inSequence && !viewOnly)),
          onGestureStart: edit.beginGesture,
          onGestureEnd: edit.endGesture,
          onGrab: grab,
          scenery,
          lite: isPhone(),
          linkPending: !linkDone,
          jump: exp || photo || coverMode || videoOn ? 0 : jump,
          onJumpEnd: endJump,
          tunnelParts: viewerShell ? { selected: tunnelPart, onPick: setTunnelPart } : null,
        }}
        playerProps={{
          sequenceBar,
          direction,
          onDirectionToggle: toggleDirection,
          player: transport,
          clip,
          dt: flyers[activeFlyer].dt ?? 0,
          clockStart: clockBounds(flyers).start,
          selectedWaypoint,
          picked,
          changed,
          onSelect: pickWaypoint,
          onAdd: addWaypoint,
          onRemove: dropWaypoint,
          // Zwykłe znaczniki: w okładce i zdjęciu nad osią są przyciski, w eksporcie nic się nie przeciąga, a Tor z filmu ma klatkę co 0,1 s.
          film: coverMode || photo || exp || clip.waypoints.length > 48 ? null : {
            poseOf: (index) => poseOf(clip, index) ?? base, // Pozycja skasowana gdzie indziej: `null`
            onRetime: retimeWaypoint,
            onGestureStart: edit.beginGesture,
            onGestureEnd: edit.endGesture,
          },
        }}
        crumbs={viewOnly ? [] : crumbs}
        crumbFlyers={crumbFlyers}
        exp={exp}
        three={r3f}
      >
        {focus?.at && (
          <button type="button" className="btn btn--sm view-back" onClick={() => { setFocus({ shot }); focusSliders(); }}>
            ← Poprzedni widok
          </button>
        )}
        {slidersOn && (
          <PoseSliders
            key={`${openGroup} ${bodyPart}`}
            pose={tuningPose}
            symmetric={symmetric}
            group={openGroup}
            part={bodyPart}
            onOpen={openSliders}
            axes={axesOn}
            onAxesToggle={toggleAxes}
            onChange={setParam}
            onTune={tunePose}
          />
        )}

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

        {library.pendingFormation && (
          <div className="warning" role="alert">
            <p>
              {library.retryFormationFailed
                ? `Ponowienie też się nie udało — spróbuj ponownie za chwilę.`
                : `Poprzedni zapis formacji „${library.pendingFormation.label}” nie doszedł do serwera.`}
            </p>
            <button className="btn btn--sm" onClick={library.retryFormationSave}>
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

        {savedNote && (
          <div className="warning warning--ok" role="status">
            <p>{savedNote}</p>
          </div>
        )}

        {library.conflict && (
          <div className="warning" role="alert">
            <p>{library.conflict}</p>
            <button className="btn btn--sm" onClick={library.dismissConflict}>
              Zamknij
            </button>
          </div>
        )}
      </Stage>

      {exp && (
        <ExportDialog
          value={exp}
          onChange={setExp}
          three={r3f}
          player={player}
          bounds={sceneBounds}
          kind={exportKind}
          sky={scenery.kind === 'sky'}
        />
      )}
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
    <LoginGate>{(recheck, viewer, me) => <Studio onAuthProblem={recheck} viewer={viewer} admin={me?.role === 'admin'} startUrl={me && me.role !== 'instructor' ? '/start/' : null} vouchers={['admin', 'vouchers'].includes(me?.role)} />}</LoginGate>
  );
}
