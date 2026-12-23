// Strona obdarowanej osoby (templates/www/voucher.html): karta i gotowa wiadomość z terminem.
// Bez tego skryptu przyciski wysyłają samą prośbę o termin, z kodem.
import { fit, mount } from './karta.js?v=s4';
import { voucherMessage, waLink } from '../booking.js?v=s4';

const host = document.querySelector('.podglad');
if (host) {
  const root = mount(host, +host.dataset.w);
  const show = () => document.fonts.ready.then(() => fit(root));
  root.querySelector('link')?.addEventListener('load', show);
  show();
}

const box = document.querySelector('[data-termin]');
if (box) {
  const day = box.querySelector('[type="date"]');
  const picked = (name) => box.querySelector(`[name="${name}"]:checked`)?.value;
  const [wa, mail] = box.querySelectorAll('[data-wyslij]');
  const update = () => {
    const text = voucherMessage({
      code: box.dataset.termin, place: picked('miejsce'), date: day.value, time: picked('pora'),
    });
    wa.href = waLink(text);
    mail.href = mail.href.replace(/body=.*/, `body=${encodeURIComponent(text)}`);
  };
  box.querySelector('[hidden]').hidden = false;
  box.addEventListener('input', update);
  // Dzień miniony albo po ważności: przeglądarka mówi, co poprawić, i nic nie wychodzi.
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-wyslij]') && !day.reportValidity()) e.preventDefault();
  });
  addEventListener('pageshow', update); // „wstecz” przywraca wybrane pola
}
