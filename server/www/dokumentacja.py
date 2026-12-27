"""Dokumentacja (`/dokumentacja/`, studio, tylko admin): pliki `.md` z repo pokazane jako strony.

Spis treści to `docs/README.md`: nagłówek `##` robi dział, punkt listy z linkiem robi pozycję.
Adres strony to ścieżka pliku w repo, więc linki między plikami działają tu jak na GitHubie, a plik,
którego tu nie ma (np. kod), odsyła na GitHuba. Nic nie jest kopiowane: te same pliki czyta Claude.
"""
import re
from functools import lru_cache
from pathlib import Path
from posixpath import normpath
from urllib.parse import quote, unquote

from django.conf import settings
from django.contrib.staticfiles import finders
from django.core.exceptions import PermissionDenied
from django.http import FileResponse, Http404
from django.shortcuts import redirect, render
from django.utils.html import escape
from django.utils.safestring import mark_safe
from markdown_it import MarkdownIt

GITHUB = "https://github.com/RKJO/tunnel.lab/blob/main/"
CONTENTS = "docs/README.md"
ITEM = re.compile(r"^- \[(?P<title>[^\]]+)\]\((?P<href>[^)\s]+)\)(?::\s*(?P<text>.*))?$")
# Znacznik na początku wiersza (punkt listy, cytat) i wiersz bez treści (kreska, linia tabeli).
MARKS = re.compile(r"^\s*(?:(?:[-*+>]|\d+\.)\s+)+|^[\s|:-]+$")
# Wielkie litery i ogonki nie mają znaczenia w szukaniu; długość tekstu się nie zmienia.
FOLD = str.maketrans("ąćęłńóśźż", "acelnoszz")
HITS = 40

# Bez HTML-a w treści: `<film>` w dokumencie to miejsce do wypełnienia, nie znacznik.
md = MarkdownIt("commonmark", {"html": False, "linkify": True})
md.enable(["table", "strikethrough", "linkify"])
# Szeroka tabela przewija się sama, a nie cała strona.
md.renderer.rules["table_open"] = lambda *a: '<div class="tab"><table>\n'
md.renderer.rules["table_close"] = lambda *a: "</table></div>\n"


def read(path):
    return (settings.DOCS_DIR / path).read_text(encoding="utf-8")


def fold(text):
    return text.lower().translate(FOLD)


def anchor(title, used):
    """Kotwica nagłówka jak na GitHubie: małe litery, bez interpunkcji, spacje na myślniki."""
    slug = re.sub(r"[^\w\- ]", "", title.lower()).replace(" ", "-")
    n = used.get(slug, -1) + 1
    used[slug] = n
    return f"{slug}-{n}" if n else slug


def plain(token):
    return "".join(t.content for t in token.children if t.type in ("text", "code_inline"))


def quotable(lines):
    """Treść rozdziału jako jeden wiersz tekstu, bez znaczników Markdownu."""
    text = " ".join(MARKS.sub("", line) for line in lines)
    return re.sub(r"\]\([^)]*\)|[*`#|\[\]<>]|\s+", " ", text).strip()


def contents():
    """Działy ze spisu treści: `{title, items: [{title, path, text}]}`; ścieżki od korzenia repo."""
    sections = []
    for line in read(CONTENTS).splitlines():
        if line.startswith("## "):
            sections.append({"title": line[3:].strip(), "items": []})
        elif sections and (m := ITEM.match(line)):
            sections[-1]["items"].append({
                "title": m["title"], "text": m["text"] or "",
                "path": normpath(f"docs/{unquote(m['href'])}")})
    return sections


@lru_cache(maxsize=512)
def _page(path, changed):
    """Strona: tytuł, HTML, nagłówki do spisu na boku i kawałki tekstu do szukania."""
    source = read(path)
    # `- [ ]` GitHub pokazuje jako pole do odhaczenia.
    source = re.sub(r"^(\s*(?:[-*+]|\d+\.) )\[([ xX])\] ",
                    lambda m: m[1] + ("☐ " if m[2] == " " else "☑ "), source, flags=re.M)
    tokens, used, headings = md.parse(source), {}, []
    lines, cuts = source.splitlines(), []
    for token, inline in zip(tokens, tokens[1:], strict=False):
        if token.type != "heading_open":
            continue
        title = plain(inline)
        token.attrSet("id", anchor(title, used))
        headings.append({"level": int(token.tag[1]), "title": title, "id": token.attrGet("id")})
        cuts.append(token.map)
    ends = [start for start, _ in cuts[1:]] + [len(lines)]
    parts = [{"id": h["id"], "title": h["title"], "text": quotable(lines[a:b])}
             for h, (_, a), b in zip(headings, cuts, ends, strict=True)]
    if not parts:
        parts = [{"id": "", "title": "", "text": quotable(lines)}]
    title = next((h["title"] for h in headings if h["level"] == 1), Path(path).name)
    return {"path": path, "title": title, "parts": parts,
            "html": mark_safe(md.renderer.render(tokens, md.options, {})),  # noqa: S308
            "headings": [h for h in headings if h["level"] in (2, 3)]}


def page(path):
    return _page(path, (settings.DOCS_DIR / path).stat().st_mtime_ns)


def documents(sections):
    """Wszystkie pliki `.md`: najpierw po kolei ze spisu treści, potem reszta `docs/` (archiwum)."""
    listed = [i["path"] for s in sections for i in s["items"] if i["path"].endswith(".md")]
    rest = sorted(p.relative_to(settings.DOCS_DIR).as_posix()
                  for p in (settings.DOCS_DIR / "docs").rglob("*.md"))
    return list(dict.fromkeys([*listed, *(p for p in rest if p != CONTENTS)]))


def snippet(text, words):
    """Kawałek tekstu wokół trafienia, od początku słowa, ze znalezionymi słowami w `<mark>`."""
    text = re.sub(r"\s{2,}", " ", text)
    at = min((i for i in (fold(text).find(w) for w in words) if i >= 0), default=0)
    start = text.find(" ", at - 70) + 1 if at > 70 else 0
    cut = text[start:start + 220]
    more = len(text) > start + len(cut)
    if more:
        cut = cut.rsplit(" ", 1)[0]
    out, last = [], 0
    for m in re.finditer("|".join(re.escape(w) for w in words), fold(cut)):
        out += [escape(cut[last:m.start()]), "<mark>", escape(cut[m.start():m.end()]), "</mark>"]
        last = m.end()
    out.append(escape(cut[last:]))
    return mark_safe(("… " if start else "") + "".join(out) + (" …" if more else ""))  # noqa: S308


def search(query, sections):
    """Rozdziały, w których są wszystkie słowa; trafienia w nagłówku pierwsze."""
    words = fold(query).split()
    hits = []
    for path in documents(sections):
        found = page(path)
        for part in found["parts"]:
            title = fold(part["title"])
            if words and all(w in title or w in fold(part["text"]) for w in words):
                hits.append((not all(w in title for w in words), len(hits), {
                    "path": path, "doc": found["title"], "title": part["title"], "id": part["id"],
                    "snippet": snippet(part["text"], words)}))
    return [hit for _, _, hit in sorted(hits, key=lambda h: h[:2])]


def dokumentacja(request, path=""):
    if not request.user.is_authenticated:
        return redirect(f"/login/?next={quote(request.get_full_path())}")
    # W dokumentach są plany i wyceny: tylko admin, jak przy `/wycena/`.
    if not request.user.is_superuser:
        raise PermissionDenied
    if not (settings.DOCS_DIR / CONTENTS).is_file():
        raise Http404(f"Brak plików dokumentacji: {settings.DOCS_DIR / CONTENTS}")
    sections = contents()
    # Wersja z daty zmiany: przeglądarka nie trzyma starego stylu po wdrożeniu.
    version = int(Path(finders.find("www/dokumentacja.css")).stat().st_mtime)
    context = {"sections": sections, "path": path, "v": version}
    if not path:
        query = request.GET.get("q", "").strip()
        hits = search(query, sections) if query else []
        # Wstęp spisu treści: to, co stoi przed pierwszym działem. Jego linki liczą się od `docs/`.
        intro = md.render(read(CONTENTS).split("\n## ")[0].partition("\n")[2])
        intro = re.sub(r'(href|src)="(?!\w+:|[/#])', r'\1="docs/', intro)
        return render(request, "www/dokumentacja.html", context | {
            "title": "Dokumentacja", "query": query, "hits": hits[:HITS], "found": len(hits),
            "intro": mark_safe(intro)})  # noqa: S308

    path = normpath(path)
    titles = {i["path"]: i["title"] for s in sections for i in s["items"]}
    file = (settings.DOCS_DIR / path).resolve()
    # Poza `docs/` oddajemy tylko pliki ze spisu: w devie obok leżą kod, `.env` i baza.
    inside = file.is_relative_to((settings.DOCS_DIR / "docs").resolve())
    if not file.exists() or not (inside or (path in titles and file.suffix == ".md")):
        if path.startswith(("..", "/", ".env")):
            raise Http404
        return redirect(GITHUB + quote(path))
    if file.is_dir():
        if (file / "README.md").is_file():
            return redirect("dokument", path=f"{path}/README.md")
        files = [page(f"{path}/{p.name}") for p in sorted(file.glob("*.md"), reverse=True)]
        return render(request, "www/dokumentacja.html", context | {
            "title": titles.get(path, path), "files": files})
    if path == CONTENTS:
        return redirect("dokumentacja")
    if file.suffix != ".md":
        return FileResponse(file.open("rb"))
    doc = page(path)
    # Poprzednia i następna strona według spisu.
    order = [None, *({"path": p, "title": t} for p, t in titles.items()), None]
    at = next((n for n, i in enumerate(order) if i and i["path"] == path), None)
    return render(request, "www/dokumentacja.html", context | {
        "title": doc["title"], "doc": doc, "github": GITHUB + quote(path),
        "before": order[at - 1] if at else None, "after": order[at + 1] if at else None})
