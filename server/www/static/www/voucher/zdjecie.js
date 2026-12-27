// WebP zamieniamy na JPEG, bo zdjęcie karty idzie też mailem, a starszy Outlook nie pokazuje WebP.
// Zdjęcie z telefonu ma kilka megabajtów, a serwer przyjmuje 2 MB i nie umie zmniejszać: robimy to
// tutaj. 2400 px to 300 dpi na całej szerokości karty. Pliku, którego przeglądarka nie czyta, nie
// ruszamy, wtedy odmawia serwer.
const LIMIT = 2 * 1024 * 1024;

async function shrink(file) {
  const image = await createImageBitmap(file);
  for (const [side, quality] of [[2400, 0.85], [2400, 0.7], [1800, 0.7]]) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG bez przezroczystości; bez tła wychodzi czarne
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob?.size <= LIMIT) return new File([blob], 'zdjecie.jpg', { type: 'image/jpeg' });
  }
  return file;
}

document.addEventListener('change', async ({ target }) => {
  const file = target.matches('input[type=file][data-zdjecie]') && target.files[0];
  if (!file || (file.size <= LIMIT && file.type !== 'image/webp')) return;
  target.form.inert = true; // „Zapisz” dopiero po zmniejszeniu
  try {
    const small = new DataTransfer();
    small.items.add(await shrink(file));
    target.files = small.files;
    // Podgląd karty (karta-panel.js) liczy ostrość z tego, co naprawdę pójdzie na serwer.
    const [sent] = target.files;
    if (sent.type === 'image/jpeg' && sent.size <= LIMIT) target.dispatchEvent(new Event('change', { bubbles: true }));
  } catch {
    // zostaje oryginał
  } finally {
    target.form.inert = false;
  }
});
