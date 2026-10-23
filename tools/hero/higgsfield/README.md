# Higgsfield z linii poleceń (sesje hero, 15.10.2026)

Na trialu generowanie działa tylko tokenem MCP zautoryzowanym w Claude Code (`/mcp` → higgsfield →
Authenticate); tokenem CLI (`higgsfield auth login`) działają za to: `soul-id`, `account`, upload mediów,
`get_cost`. Te skrypty używają tokenu CLI, więc nadają się do uploadu i pobierania; generowanie robi
Claude Code narzędziami `mcp__higgsfield__*`.

- `hf_mcp.py list|schema <tool>|call <tool> '<json>'` — JSON-RPC do `https://mcp.higgsfield.ai/mcp`.
- `hf_upload.py <pliki…>` — media_upload → PUT na S3 (nagłówki `If-None-Match: *` i `User-Agent: curl/…`,
  inaczej Cloudflare 403) → media_confirm; drukuje media_id.
- `hf_dl.py <nazwa> <url> …` — pobiera wynik do `~/Pictures/Made4_web/generated/out/` i robi podgląd 1000 px
  (wymaga Pillow; pillow-heif do HEIC).
Wyniki, oceny i job-id: `~/Pictures/Made4_web/generated/log.md`; media_id referencji: `media_ids.json`.
