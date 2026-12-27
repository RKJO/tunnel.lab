#!/usr/bin/env bash
# Ręczne wdrożenie na MyDevil z tego komputera — gdy GitHub Actions nie działa (2026-10-26: wyczerpane minuty).
#
# To KOPIA joba `deploy` z .github/workflows/ci.yml: te same wykluczenia przy `--delete`, ta sama kolejność
# (backend, migracje i restart obu domen, dopiero potem front i strona, na końcu sprawdzenie po wdrożeniu).
# Zmieniasz tamten job — zmień i ten. Komentarze, DLACZEGO tak, stoją w ci.yml.
#
# Wdraża czystą kopię `origin/main` (albo podanego ref) z osobnego worktree, nigdy katalogu roboczego:
# nieśledzone pliki (np. `site/hero/`) poleciałyby rsynciem na made4.pl. Przed wysyłką przechodzi bramkę
# z CI bez e2e i bez rundy na Postgresie (e2e uruchamia się lokalnie osobno, ~30–50 min).
#
#   scripts/deploy-local.sh            # origin/main
#   scripts/deploy-local.sh <ref>      # inny commit — świadomie; produkcja rozjedzie się wtedy z main
#
# Wymaga: klucza ~/.ssh/tunnel-lab-deploy, wpisu s84.mydevil.net w known_hosts,
# server/.venv z requirements-dev.txt w głównym katalogu repo.
set -euo pipefail

REF="${1:-origin/main}"
TARGET=rkjo@s84.mydevil.net
DOMAIN=made4.pl
APP_DOMAIN=app.made4.pl
KEY="$HOME/.ssh/tunnel-lab-deploy"
SSH_OPTS="-i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o BatchMode=yes"

REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
PY="$REPO/server/.venv/bin/python"
[ -x "$PY" ] || { echo "Brak $PY — utwórz server/.venv (README, sekcja Backend)." >&2; exit 1; }
[ -f "$KEY" ] || { echo "Brak klucza $KEY." >&2; exit 1; }

git -C "$REPO" fetch --quiet origin
WORK="$(mktemp -d "${TMPDIR:-/tmp}/tunnel-deploy.XXXXXX")"
trap 'git -C "$REPO" worktree remove --force "$WORK" >/dev/null 2>&1 || rm -rf "$WORK"' EXIT
git -C "$REPO" worktree add --quiet --detach "$WORK" "$REF"
cd "$WORK"
echo "== Wdrażam $(git log --oneline -1)"

echo "== Bramka: front"
npm ci --silent
npm run --silent lint
npm run --silent test:front > /dev/null
npm run --silent verify > /dev/null
node scripts/gen-schema.mjs --check
npm run --silent build > /dev/null
npm run --silent dump > /dev/null

echo "== Bramka: backend"
(
  cd server
  "$PY" -m ruff check .
  "$PY" manage.py test --verbosity 0
  DEBUG=0 SECRET_KEY=local-deploy-not-a-secret-0123456789abcdefghijklmnopqrstuvwxyz \
    "$PY" manage.py check --deploy --fail-level ERROR
)

echo "== Backend, migracje, restart"
for D in "$APP_DOMAIN" "$DOMAIN"; do
  DOMAIN_DIR="domains/$D"
  rsync -rlptz --delete \
    --exclude='public/' --exclude='staticfiles/' --exclude='tmp/' \
    --exclude='.venv/' --exclude='__pycache__/' --exclude='*.pyc' \
    --exclude='db.sqlite3' --exclude='/media/' \
    -e "ssh $SSH_OPTS" server/ "$TARGET:$DOMAIN_DIR/public_python/"
  rsync -rlptz --delete -e "ssh $SSH_OPTS" schema/ "$TARGET:$DOMAIN_DIR/schema/"
  rsync -rlptz -e "ssh $SSH_OPTS" poses-dump.json "$TARGET:$DOMAIN_DIR/poses-dump.json"
  if [ "$D" = "$APP_DOMAIN" ]; then
    rsync -rlptzR --delete -e "ssh $SSH_OPTS" docs README.md PRODUCT.md \
      tools/pose-from-video/README.md tools/avatars/README.md "$TARGET:$DOMAIN_DIR/"
  fi
  # shellcheck disable=SC2086
  ssh $SSH_OPTS "$TARGET" "DOMAIN='$D' sh \"\$HOME/domains/$D/public_python/deploy/remote-deploy.sh\""
done

echo "== Front i strona"
# Szkielet jako app.html: `/` ma iść do Django, bo ono dodaje podgląd linku (`config/views_static.py`).
mv dist/index.html dist/app.html
rsync -rlptzc --delete-after --exclude='static/' --exclude='.well-known/' --exclude='media/' --skip-compress=glb \
  -e "ssh $SSH_OPTS" dist/ "$TARGET:domains/$APP_DOMAIN/public_python/public/"
rsync -rlptzc --delete --exclude='static/' --exclude='.well-known/' --exclude='media/' \
  -e "ssh $SSH_OPTS" site/ "$TARGET:domains/$DOMAIN/public_python/public/"

echo "== Sprawdzenie po wdrożeniu"
for D in "$APP_DOMAIN" "$DOMAIN"; do
  curl -fsS --retry 5 --retry-delay 3 "https://$D/api/me/" | grep '"authenticated"' > /dev/null
done
curl -fsS "https://$APP_DOMAIN/api/disciplines/" | grep '"vfs"' > /dev/null
curl -fsS "https://$APP_DOMAIN/api/pools/" | grep '"d2w-d4w"' > /dev/null
curl -fsS "https://$APP_DOMAIN/" | grep '<div id="root">' > /dev/null
curl -fsS "https://$APP_DOMAIN/?pose=belly-neutral" | grep 'og:title' > /dev/null
curl -fsS "https://$DOMAIN/" | grep 'Naucz się latać' > /dev/null
curl -fsS "https://$DOMAIN/sitemap.xml" | grep '<urlset' > /dev/null
test "$(curl -sS -o /dev/null -w '%{http_code}' "https://$DOMAIN/api/inquiries/")" = 405
test "$(curl -sS -o /dev/null -w '%{http_code}' "https://$DOMAIN/api/likes/")" = 405
test "$(curl -sS -o /dev/null -w '%{redirect_url}' "https://$DOMAIN/lab/")" = "https://$APP_DOMAIN/"
echo "== Gotowe: $(git log --oneline -1) na $APP_DOMAIN i $DOMAIN"
