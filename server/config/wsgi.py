"""
WSGI config for config project.

It exposes the WSGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/wsgi/
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
# Wejście produkcyjne (gunicorn, uvicorn) domyślnie BEZ DEBUG. Ustawienia
# startują z DEBUG=1, żeby `manage.py runserver`/`test` chodziły bez zmiennych
# środowiska — ale serwer uruchomiony z pominięciem compose'a dostawał wtedy
# DEBUG i zastępczy SECRET_KEY naraz. Tu strażnik `SECRET_KEY` odpala.
os.environ.setdefault('DEBUG', '0')

application = get_wsgi_application()
