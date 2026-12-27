/**
 * Rolka 9:16 z ekranu porównania: klatka filmu i awatar w tym samym widoku (linia, obok, nałożone), podpis i znak
 * Made4. Wszystko liczy się w przeglądarce na tym komputerze: film czyta Mediabunny, plik MP4 składa `renderVideo`
 * z eksportu studia. Bez importów przeglądarkowych na górze: `node --test` ładuje ten plik bez DOM.
 */
import { FORMATS, frameTimes, renderVideo } from '../scene/videoExport.js';

export const REEL = FORMATS.pion;
export const CAPTION_MAX = 40;
const PAD = 72;
// Instagram kładzie swoje przyciski i opis na dolnych ok. 320 px.
const FOOT = { caption: REEL.height - 430, mark: REEL.height - 345 };

/** Gdzie w rolce leży film, a gdzie awatar. Obok: pionowy film ma awatara po prawej, poziomy pod spodem. Podpis nie wchodzi na obraz, gdy jest na to miejsce. */
export function reelBoxes(mode, aspect) {
  const cols = mode === 'side' && aspect < 1 ? 2 : 1;
  const rows = mode === 'side' && aspect >= 1 ? 2 : 1;
  const w = Math.round(Math.min(REEL.width / cols, (REEL.height / rows) * aspect));
  const h = Math.round(w / aspect);
  const film = { x: Math.round((REEL.width - cols * w) / 2), y: Math.max(0, Math.min(Math.round((REEL.height - rows * h) / 2), FOOT.caption - 110 - rows * h)), w, h };
  return { film, avatar: { ...film, x: film.x + (cols - 1) * w, y: film.y + (rows - 1) * h } };
}

/** Jedna klatka rolki. `cut` to miejsce linii w procentach szerokości filmu, jak na ekranie. */
export function drawReel(ctx, { film, avatar, mode, cut, caption, boxes, colors }) {
  const { x, y, w, h } = boxes.film;
  const a = boxes.avatar;
  ctx.fillStyle = colors['bg-deep'];
  ctx.fillRect(0, 0, REEL.width, REEL.height);
  if (film) ctx.drawImage(film, x, y, w, h);
  ctx.save();
  if (mode === 'over') ctx.globalCompositeOperation = 'screen';
  if (mode === 'line') {
    ctx.beginPath();
    ctx.rect(x + (w * cut) / 100, y, w, h);
    ctx.clip();
  }
  ctx.drawImage(avatar, a.x, a.y, a.w, a.h);
  ctx.restore();
  if (mode === 'line') {
    ctx.fillStyle = colors.suit;
    ctx.fillRect(x + (w * cut) / 100 - 2, y, 4, h);
  }

  const shade = ctx.createLinearGradient(0, REEL.height - 760, 0, REEL.height - 300);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.75)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, REEL.height - 760, REEL.width, 760);
  ctx.fillStyle = colors.suit;
  ctx.letterSpacing = '0px';
  ctx.font = '600 60px "DM Sans"';
  ctx.fillText(caption, PAD, FOOT.caption, REEL.width - 2 * PAD);
  // Znak jak na stronie: „Made” jasne, „4” czerwone (`.logo` w site.css).
  ctx.font = '700 56px Syne';
  ctx.letterSpacing = '-1.7px';
  ctx.fillText('Made', PAD, FOOT.mark);
  const made = ctx.measureText('Made').width;
  ctx.fillStyle = colors.air;
  ctx.fillText('4', PAD + made, FOOT.mark);
}

/** Klatki filmu w podanych chwilach, w rozmiarze, w jakim staną w rolce. */
async function filmFrames(url, times, { w, h }) {
  const { Input, BlobSource, ALL_FORMATS, CanvasSink } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(await (await fetch(url)).blob()), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error('przeglądarka nie odczytuje klatek tego filmu.');
  return new CanvasSink(track, { width: w, height: h, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(times);
}

/** Cała rolka: tyle, ile trwa Tor szkicu. Zwraca Blob MP4 albo `null` po przerwaniu. */
export async function renderReel({ three, player, track, url, mode, cut, caption, signal, onProgress }) {
  const boxes = reelBoxes(mode, track.eye.aspect);
  const times = frameTimes({ start: 0, duration: track.clip.waypoints.at(-1).t });
  const canvas = Object.assign(document.createElement('canvas'), { width: REEL.width, height: REEL.height });
  const ctx = canvas.getContext('2d', { alpha: false });
  const css = getComputedStyle(document.documentElement);
  const colors = Object.fromEntries(['bg-deep', 'suit', 'air'].map((k) => [k, css.getPropertyValue(`--${k}`)]));
  await Promise.all(['600 60px "DM Sans"', '700 56px Syne'].map((font) => document.fonts.load(font, 'Made4ąż')));
  const frames = await filmFrames(url, times.map((t) => t + track.offset), boxes.film);
  let film = null;
  try {
    return await renderVideo({
      three,
      player,
      times,
      format: REEL,
      signal,
      onProgress,
      canvas,
      // Poza końcem filmu zostaje ostatnia klatka.
      prepare: async () => (film = (await frames.next()).value?.canvas ?? film),
      compose: () => drawReel(ctx, { film, avatar: three().gl.domElement, mode, cut, caption, boxes, colors }),
    });
  } finally {
    await frames.return();
  }
}
