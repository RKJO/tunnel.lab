"""
ASGI config for config project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
# Wejście produkcyjne (gunicorn, uvicorn) domyślnie BEZ DEBUG. Ustawienia
# startują z DEBUG=1, żeby `manage.py runserver`/`test` chodziły bez zmiennych
# środowiska — ale serwer uruchomiony z pominięciem compose'a dostawał wtedy
# DEBUG i zastępczy SECRET_KEY naraz. Tu strażnik `SECRET_KEY` odpala.
os.environ.setdefault('DEBUG', '0')

application = get_asgi_application()
