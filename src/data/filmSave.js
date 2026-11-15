import { segmentsOf } from '../ui/videoSync.js';
import { FORMATION_PRESETS } from '../scene/formations.js';

const steps = (n) => (n === 1 ? 'krok' : n < 5 ? 'kroki' : 'kroków');

/**
 * A flight from a film saved as a Track, a Figure (one flyer on the whole Track) or a Sequence (a Track and a Figure
 * for every segment of the film, in film order, then the Sequence). One recipe for the studio and the video helper:
 * the savers write the records (`saveTrack({ name, clip }) → id`, `saveFormation({ name, count, flyers, meta })
 * → id`, `saveSequence({ name, count, steps, meta }) → id`). A failed save throws with `err.saved`: what went up.
 */
export async function saveFilmFlight(as, clip, name, { saveTrack, saveFormation, saveSequence, poseName = (id) => id, meta }) {
  const saved = [];
  const put = async (kind, label, save) => {
    const id = await save();
    saved.push({ kind, id, label });
    return id;
  };
  const track = (label, piece) => put('track', label, () => saveTrack({ name: label, clip: piece }));
  const figure = (clipId, label) =>
    put('figure', label, () =>
      saveFormation({ name: label, count: 1, flyers: [{ clipId, offset: FORMATION_PRESETS[1][0], dt: 0 }], ...(meta && { meta }) })
    );
  try {
    if (as === 'track') {
      await track(name, clip);
      return { text: `Zapisano Tor „${name}”.`, saved };
    }
    if (as === 'figure') {
      await figure(await track(name, clip), name);
      return { text: `Zapisano Figurę „${name}” i jej Tor.`, saved };
    }
    const pieces = segmentsOf(clip);
    const sequenceSteps = [];
    for (const [k, piece] of pieces.entries()) {
      const label = `${name} · ${k + 1}. ${poseName(piece.waypoints[0].poseId)}`;
      sequenceSteps.push({ figure: await figure(await track(label, piece), label) });
    }
    await put('sequence', name, () => saveSequence({ name, count: 1, steps: sequenceSteps, ...(meta && { meta }) }));
    return { text: `Zapisano Sekwencję „${name}”: ${pieces.length} ${steps(pieces.length)}, każdy z Figurą i Torem.`, saved };
  } catch (err) {
    err.saved = saved;
    throw err;
  }
}
