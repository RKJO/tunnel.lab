/**
 * Potwierdzenie usunięcia — modal w barwach panelu (uwaga właściciela 2026-09-28), nie natywny
 * `confirm`. Natywny `<dialog>` z `showModal()` daje fokus w środku, Esc, bezwładne tło i powrót
 * fokusu po zamknięciu — bez stanu w React. Fokus startuje na „Anuluj”, więc Enter nie kasuje.
 * Kasowanie jest nieodwracalne — historia cofania nie sięga do magazynu.
 *
 * `what` to np. `pozycję „Belly Forward”` — idzie przez `textContent`, nie HTML.
 */
export function confirmDelete(what) {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm';
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  // Klik w tło zamyka (Chrome 134+); gdzie indziej zostaje Esc i „Anuluj”.
  dialog.setAttribute('closedby', 'any');
  dialog.innerHTML = `
    <form method="dialog">
      <p class="confirm__title" id="confirm-title"></p>
      <p class="confirm__note">Tego nie da się cofnąć.</p>
      <div class="confirm__actions">
        <button class="btn" value="no" autofocus>Anuluj</button>
        <button class="btn btn--danger" value="yes">Usuń</button>
      </div>
    </form>`;
  dialog.querySelector('.confirm__title').textContent = `Usunąć ${what}?`;
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
