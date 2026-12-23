import { SKY_CREDIT } from './sky.js';

const SIZE = 15;
const LINE = 19;
const PAD = 24;

/** Łamie tekst na wiersze nie szersze niż `width`; `measure` podaje szerokość napisu. */
export function wrapText(text, width, measure) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (lines.at(-1) && measure(longer) > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

const canvasOf = (width, height) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return [canvas, canvas.getContext('2d')];
};

/**
 * Płótno filmu z Nieba: obraz sceny, a na dole drobnym drukiem podpis źródeł. W studiu podpis jest elementem strony
 * (`Stage`), więc na płótnie sceny go nie ma. `compose` składa jedną klatkę; tekst rysuje się raz, przed filmem.
 */
export async function creditedCanvas(source, { width, height }) {
  const font = `500 ${SIZE}px "DM Sans", system-ui, sans-serif`;
  // Bez sieci podpis rysuje się krojem systemowym; film ma powstać i tak.
  await document.fonts.load(font, SKY_CREDIT).catch(() => {});
  const [label, ink] = canvasOf(width, height);
  ink.font = font;
  const lines = wrapText(SKY_CREDIT, width - 2 * PAD, (s) => ink.measureText(s).width);
  const top = height - PAD - lines.length * LINE;
  const shade = ink.createLinearGradient(0, top - 3 * LINE, 0, height);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.6)');
  ink.fillStyle = shade;
  ink.fillRect(0, top - 3 * LINE, width, height);
  ink.fillStyle = 'rgb(255 255 255 / 0.85)';
  lines.forEach((line, i) => ink.fillText(line, PAD, top + (i + 1) * LINE - 4));

  const [canvas, ctx] = canvasOf(width, height);
  return {
    canvas,
    compose() {
      ctx.drawImage(source, 0, 0);
      ctx.drawImage(label, 0, 0);
    },
  };
}
