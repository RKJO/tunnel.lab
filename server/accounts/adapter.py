"""
Allowlista instruktorów, bez osobnego modelu zaproszeń.

Konto zakłada się w /admin z adresem Gmail instruktora. Logowanie przez Google
tylko ŁĄCZY się z takim kontem — nigdy nie tworzy nowego.
"""
from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.contrib.auth.models import User
from django.shortcuts import render


def instructor_for(extra_data):
    """
    Użytkownik, któremu wolno wejść, albo `None`.

    Czysta decyzja, bez sieci i bez stanu allauth — dzięki temu warunek
    `email_verified` da się przetestować wprost, a nie przez pełny przepływ OAuth.
    """
    data = extra_data or {}
    if not data.get("email_verified"):
        return None
    email = (data.get("email") or "").strip().lower()
    if not email:
        return None
    # User.email nie ma unikalności w Django. `.first()` na nieposortowanym
    # querysecie wybrałby po PK w sposób przypadkowy — przy dwóch kontach na
    # ten sam adres logowanie Google trafiłoby losowo w jedno z nich. Zamiast
    # zgadywać, odmawiamy: niejednoznaczny adres nie wpuszcza nikogo.
    matches = list(User.objects.filter(email__iexact=email, is_active=True)[:2])
    if len(matches) != 1:
        return None
    return matches[0]


class InstructorAdapter(DefaultSocialAccountAdapter):
    def is_open_for_signup(self, request, sociallogin):
        # Google nie zakłada kont. Nigdy.
        return False

    def pre_social_login(self, request, sociallogin):
        if sociallogin.is_existing:
            return
        user = instructor_for(sociallogin.account.extra_data)
        if user is None:
            raise ImmediateHttpResponse(
                render(request, "accounts/access-denied.html", status=403)
            )
        sociallogin.connect(request, user)
