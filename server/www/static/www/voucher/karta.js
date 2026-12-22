// Długie imię i życzenia zmniejszamy, aż zmieszczą się w swoim polu; po wczytaniu fontów.
document.fonts.ready.then(() => document.querySelectorAll('[data-box]').forEach((box) => {
  const el = box.firstElementChild;
  // „Ola i Staś” łamie się po „Ola”, nie po samotnym „i”.
  if (box.dataset.box) el.textContent = el.textContent.replace(/ (\p{L}) /gu, ' $1\u00a0');
  let size = parseFloat(getComputedStyle(el).fontSize);
  const over = () => el.scrollWidth > box.clientWidth || el.offsetHeight > box.clientHeight;
  while (size > 8 && over()) {
    if (size < 20) el.style.overflowWrap = 'anywhere'; // jedno słowo na całą kartę: wolno je złamać
    el.style.fontSize = `${(size *= 0.96)}px`;
  }
}));
