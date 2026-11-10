/**
 * Długości segmentów ciała. Metry.
 *
 * Współdzielone przez scenę (joints.js → rig.js, Flyer.jsx) i scripts/verify-poses.mjs
 * (kontrola). Gdyby każdy miał własną kopię, weryfikator po cichu sprawdzałby
 * inną postać niż ta na ekranie.
 *
 * `thigh`/`shin`/`ankleDrop`/`hipDrop` zmierzone WPROST z pozycji spoczynkowej
 * kości w `public/models/xbot.glb` (Mixamo, `mixamorig:Hips/UpLeg/Leg/Foot/
 * ToeBase`, skala Armature 0,01) — nie zgadywane dla "postaci 1,8 m" jak
 * reszta. Realna postać ma biodra ~1,04 m nad podłogą na wyprostowanych
 * nogach, a stary model (bez `hipDrop`, z za krótkim `shin`/`ankleDrop`)
 * liczył tylko ~0,92 m — 12 cm różnicy, dokładnie tyle, o ile stopy realnego
 * modelu wchodziły w siatkę podłogi (zgłoszone przy pozycji "Neutral Door").
 * Reszta segmentów (ramiona, tors, stopa) zostaje przy starych, zgadywanych
 * wartościach — nie było o nich zgłoszenia, a zmiana przesuwałaby też zasięg
 * przy szybie (`poseSupport`), niepotrzebnie szerzej niż ten fix wymaga.
 *
 * Suma stojąco: hipDrop 0,068 + thigh 0,444 + shin 0,444 + ankleDrop 0,087
 * = 1,043 m bioder nad podłogą (realnie zmierzone: 1,040 m).
 */
export const SEG = {
  // headRadius/neck/hipSpan/hipDrop/upperArm/forearm/thigh/shin/hand: zmierzone
  // z public/models/flyer-tunnel-black.glb (domyślny flyer, Tripo + rig Mixamo)
  // przez scripts/glb-rig-check.mjs, 2026-10-09 — rig i uchwyty mają siadać
  // na tej samej postaci co model. `upperArm`/`forearm` od 2026-11-10 z nowego
  // Czarnego i Czerwonego (łokieć Czarnego leżał 3 cm za blisko barku; teraz obaj
  // mają 0,289/0,258 i 0,285/0,258) — Tunelowa, Skydiver i Manekin mają łokieć
  // gdzie indziej o 2–5 cm. Pozostałe modele różnią się wysokością bioder
  // nad podeszwą o −3,5…+1,7 cm (glb-rig-check, 2026-10-09) — jeden SEG dla wszystkich, strojony pod
  // domyślnego; Flyer.jsx przesuwa każdy model tak, by podeszwa stała tam,
  // gdzie podeszwa rigu (wszyscy na jednym poziomie siatki).
  headRadius: 0.118,
  neck: 0.084,
  torso: 0.55,
  shoulderSpan: 0.2,
  hipSpan: 0.11,
  upperArm: 0.287,
  forearm: 0.258,
  thigh: 0.463,
  shin: 0.429,
  foot: 0.24,

  // Tors dzieli się na trzy kręgi, żeby łuk pleców był krzywą, a nie zawiasem
  // w pasie. Trzy odcinki plus doczep szyi dają z powrotem `torso`.
  spineSeg: 0.55 / 3,

  // Obojczyk: od góry kręgosłupa lekko w bok, reszta rozstawu barków idzie
  // dopiero na staw ramienia. Wysokość liczona tak, żeby bark wypadł na
  // 0,92 wysokości torsu — tam, gdzie był przed rozbiciem kręgosłupa.
  clavicleX: 0.045,
  clavicleY: 0.55 * 0.92 - (0.55 / 3) * 2,

  hand: 0.091, // nadgarstek -> środek dłoni
  ankleDrop: 0.087, // kostka -> podeszwa
  hipDrop: 0, // biodro (pelvis) -> staw miednicowo-udowy, w dół; rig Tripo ma stawy na wysokości Hips
};
