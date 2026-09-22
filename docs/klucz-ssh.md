# Klucz SSH do wdrożenia — krok po kroku

Robisz to **raz**. Potem GitHub sam wchodzi na serwer przy każdym wdrożeniu
i nie musisz o tym pamiętać.

Komendy są dla **Linuksa**. Wszystko dzieje się w terminalu na Twojej
maszynie, poza krokiem 6, który jest w przeglądarce.

## Mapa — co właściwie produkujemy

Całe to ćwiczenie ma na końcu **dwie wartości do wklejenia w GitHubie**
i nic poza tym. Jeśli zgubisz się w środku, wróć tutaj:

| Krok | Co powstaje | Dokąd to idzie |
|---|---|---|
| 1–2 | klucz **publiczny** | `~/.ssh/authorized_keys` na serwerze |
| 3 | (sprawdzenie, nic nie powstaje) | — |
| 4 | odcisk serwera | sekret **`MYDEVIL_KNOWN_HOSTS`** |
| 5 | klucz **prywatny** | sekret **`MYDEVIL_SSH_KEY`** |
| 6 | (wklejanie, nic nie powstaje) | — |

Kroki 4 i 5 **kończą się wypisaniem znaków na ekran**. To nie jest błąd ani
półprodukt — to jest dokładnie ta wartość, którą wklejasz w kroku 6.

---

## 0. Co to w ogóle jest

`ssh-keygen` robi **parę** plików:

| Plik | Co to | Gdzie trafia |
|---|---|---|
| `tunnel-lab-deploy.pub` | klucz **publiczny** | na serwer MyDevil — mówi „wpuść tego, kto ma drugą połowę” |
| `tunnel-lab-deploy` | klucz **prywatny** | do sekretu w GitHubie i nigdzie więcej |

Publiczny możesz wkleić choćby na forum — nic z nim nie zrobią. Prywatny
**nie idzie do repozytorium, nie idzie na czat, nie idzie mailem**. Kto go ma,
ten ma prawo zapisu do katalogu produkcji.

Jeśli kiedykolwiek wycieknie: usuwasz jego linijkę z `~/.ssh/authorized_keys`
na serwerze i robisz nową parę. To wszystko — żadnej paniki.

---

## 1. Wygeneruj parę

```sh
ssh-keygen -t ed25519 -C "github-actions deploy tunnel.lab" -f ~/.ssh/tunnel-lab-deploy -N ""
```

- `-f` — nazwa pliku. **Osobny klucz tylko do wdrożeń**, nie Twój codzienny:
  jak trzeba go będzie odciąć, odcinasz jedną rzecz, a nie sobie dostęp.
- `-N ""` — bez hasła. Świadomie: na runnerze GitHuba nie ma nikogo, kto by
  je wpisał.
- `-t ed25519` — krótki i nowoczesny; RSA tu nie jest potrzebny.

**Ma się pojawić:** ramka `The key's randomart image is:` i dwa nowe pliki.
Sprawdź:

```sh
ls -l ~/.ssh/tunnel-lab-deploy ~/.ssh/tunnel-lab-deploy.pub
```

Jeśli pyta `Overwrite (y/n)?` — taki klucz już masz. Albo użyj tamtego, albo
daj inną nazwę w `-f`.

---

## 2. Wrzuć klucz publiczny na serwer

```sh
ssh-copy-id -i ~/.ssh/tunnel-lab-deploy.pub rkjo@s84.mydevil.net
```

Zapyta o **hasło do konta MyDevil** — to normalne, ten jeden raz. Potem
hasło nie będzie już potrzebne.

**Ma się pojawić:** `Number of key(s) added: 1`.

<details>
<summary>Gdyby <code>ssh-copy-id</code> nie było w systemie</summary>

```sh
cat ~/.ssh/tunnel-lab-deploy.pub | ssh rkjo@s84.mydevil.net \
  "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

Prawa dostępu (`700` na katalog, `600` na plik) nie są ozdobą — przy zbyt
szerokich uprawnieniach serwer **po cichu ignoruje** klucz i dalej pyta
o hasło, nie mówiąc dlaczego.
</details>

---

## 3. Sprawdź, że działa

```sh
ssh -i ~/.ssh/tunnel-lab-deploy rkjo@s84.mydevil.net 'devil --version; devil www list'
```

**Ma wejść bez pytania o hasło** i wypisać wersję `devil` oraz listę stron.

Jeśli dalej pyta o hasło — krok 2 nie wyszedł. Zobacz, co mówi:

```sh
ssh -v -i ~/.ssh/tunnel-lab-deploy rkjo@s84.mydevil.net true 2>&1 | grep -i "offering\|denied\|accepted"
```

Szukasz linii `Server accepts key`. Jeśli jest `Permission denied (publickey)`,
klucz publiczny nie dojechał do `authorized_keys` albo ma złe prawa.

Przy okazji zapisz, co wypisało `devil www list` — będzie potrzebne przy
podmianie wpisu WWW dla `made4.pl` (`docs/deploy-mydevil.md`, sekcja 1).

---

## 4. Odcisk palca serwera

```sh
ssh-keyscan -t rsa,ecdsa,ed25519 s84.mydevil.net
```

**Ma się pojawić:** trzy linie zaczynające się od `s84.mydevil.net ssh-rsa …`
(plus kilka linii `#` na początku — te są komentarzem, mogą zostać).

> **To wyjście JEST wartością sekretu `MYDEVIL_KNOWN_HOSTS`.** Nic z nim nie
> robisz poza wklejeniem do GitHuba w kroku 6 — nie zapisujesz na stałe, nie
> przerabiasz, nie wysyłasz na serwer. Ten krok jest tu skończony.

**To nie jest nic tajnego.** Odcisk serwera możesz pokazać, wysłać mailem,
wkleić na czat — każdy, kto połączy się z `s84.mydevil.net`, i tak go zobaczy.
Tajny jest wyłącznie klucz prywatny z kroku 5. Warto to rozróżniać w obie
strony: inaczej albo traktujesz wszystko jak sekret i nie umiesz poprosić
o pomoc, albo nie traktujesz jak sekretu niczego.

Po co to w ogóle jest: runner musi wiedzieć, z kim rozmawia, **zanim** poda
klucz prywatny. Bez tego jedyną alternatywą byłoby „ufaj każdemu, kto się
odezwie” — a wtedy przy podmianie DNS-u albo IP hostingu oddalibyśmy obcemu
serwerowi klucz z prawem zapisu do produkcji.

Skopiuj całe wyjście do schowka:

```sh
ssh-keyscan -t rsa,ecdsa,ed25519 s84.mydevil.net 2>/dev/null | xclip -selection clipboard
# Wayland zamiast X11:
ssh-keyscan -t rsa,ecdsa,ed25519 s84.mydevil.net 2>/dev/null | wl-copy
```

Gdyby wyszło `command not found` — nie masz tych narzędzi. Zapisz do pliku
i otwórz w edytorze, zaznaczenie myszą tutaj niczego nie zepsuje, bo to nie
jest klucz:

```sh
ssh-keyscan -t rsa,ecdsa,ed25519 s84.mydevil.net 2>/dev/null > ~/known_hosts.txt
```

---

## 5. Skopiuj klucz prywatny do schowka

```sh
xclip -selection clipboard < ~/.ssh/tunnel-lab-deploy
# albo
wl-copy < ~/.ssh/tunnel-lab-deploy
```

Zwróć uwagę: **bez `.pub`**. Plik z `.pub` to ten, który poszedł na serwer
w kroku 2.

> **Zawartość tego pliku JEST wartością sekretu `MYDEVIL_SSH_KEY`.** Idzie
> wyłącznie do pola sekretu w GitHubie — nie do repozytorium, nie na czat,
> nie mailem. Kto go ma, ten ma prawo zapisu do katalogu produkcji.

Przez schowek, **nie** przez zaznaczanie myszą w terminalu — zaznaczenie
lubi zgubić pierwszą albo ostatnią linię i wtedy klucz jest nieważny,
a komunikat błędu o tym nie mówi wprost.

Bez `xclip`/`wl-copy` otwórz plik w edytorze i skopiuj całość razem z liniami
`-----BEGIN…` i `-----END…`:

```sh
${EDITOR:-nano} ~/.ssh/tunnel-lab-deploy
```

Nie rób z niego kopii „na chwilę” w `~/Pobrane` czy `/tmp` — a jeśli już, to
skasuj ją zaraz po wklejeniu (`shred -u plik`).

---

## 6. Wklej oba do GitHuba

W przeglądarce, w repozytorium `RKJO/tunnel.lab`:

1. **Settings** (zakładka na górze repo, nie ustawienia konta)
2. lewa kolumna → **Environments**
3. **New environment** → nazwa dokładnie `production` → **Configure environment**
4. sekcja **Environment secrets** → **Add secret**

Dwa sekrety, nazwy **dokładnie takie** (workflow szuka ich po nazwie):

| Name | Value |
|---|---|
| `MYDEVIL_SSH_KEY` | zawartość schowka z kroku 5 — cały klucz prywatny, **razem** z linią `-----BEGIN OPENSSH PRIVATE KEY-----` i `-----END OPENSSH PRIVATE KEY-----` |
| `MYDEVIL_KNOWN_HOSTS` | wyjście z kroku 4 |

I to wszystko. Domena, login i host siedzą już w `ci.yml` jako wartości
domyślne — nic więcej nie ustawiasz.

Po zapisaniu GitHub nie pokaże Ci już treści sekretu. To normalne; jak coś,
generujesz nowy klucz i powtarzasz kroki 1–6.

---

## 7. Cztery pułapki i po czym je poznasz

| Objaw w logu wdrożenia | Przyczyna | Lek |
|---|---|---|
| `Permission denied (publickey)` | w sekrecie wylądował klucz **publiczny** (`.pub`) zamiast prywatnego | krok 5 jeszcze raz, bez `.pub` w nazwie |
| `error in libcrypto` albo `invalid format` | ucięta pierwsza lub ostatnia linia klucza, albo brak końcowej nowej linii | kopiuj przez `xclip`/`wl-copy`, nie myszą |
| pyta o hasło mimo poprawnego klucza | prawa do `~/.ssh` albo `authorized_keys` na serwerze | `chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys` |
| `Host key verification failed` | `MYDEVIL_KNOWN_HOSTS` z innego hosta albo pusty | krok 4 jeszcze raz, dokładnie dla `s84.mydevil.net` |

---

## 8. Próba generalna, bez wdrażania

Zanim puścisz pierwsze wdrożenie, przećwicz dokładnie to, co zrobi runner:

```sh
ssh -i ~/.ssh/tunnel-lab-deploy \
    -o StrictHostKeyChecking=yes \
    -o BatchMode=yes \
    rkjo@s84.mydevil.net 'echo POŁĄCZENIE OK'
```

`BatchMode=yes` wyłącza wszelkie pytania — czyli zachowuje się jak runner,
który nie ma komu odpowiedzieć. Jeśli tu wychodzi `POŁĄCZENIE OK`, wdrożenie
też wejdzie.

Dalej: `docs/deploy-mydevil.md`.
