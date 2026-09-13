/**
 * Wspólne kroki scenariuszy: logowanie hasłem przez formularz Django
 * i wejście do studia z wczytanym katalogiem.
 *
 * Konto bierze się z env (E2E_USER/E2E_PASS) — testy nie zakładają go same,
 * bo dostęp do bazy ma tylko backend. Przygotowanie:
 *   python manage.py shell -c "from django.contrib.auth.models import User;
 *     u,_ = User.objects.get_or_create(username='demo');
 *     u.set_password('demo-haslo-123'); u.save()"
 */
export const USER = process.env.E2E_USER ?? 'demo';
export const PASS = process.env.E2E_PASS ?? 'demo-haslo-123';

export async function logIn(page) {
  await page.goto('/login/?next=/');
  await page.fill('input[name=username]', USER);
  await page.fill('input[name=password]', PASS);
  await page.click('button[type=submit], input[type=submit]');
}

/** Studio uznajemy za gotowe, gdy panel i katalog pozycji są na ekranie. */
export async function openStudio(page) {
  await logIn(page);
  await page.goto('/');
  await page.getByRole('heading', { name: 'Chamber' }).waitFor();
  await page.getByRole('button', { name: 'Neutral Belly', exact: true }).waitFor();
}
