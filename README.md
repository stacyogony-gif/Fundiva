# Fundiva

Service marketplace for Kenya. Django REST API + React (Vite) + Bootstrap 5 + SQLite.

## Run
Backend:
    cd backend && python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    python manage.py migrate && python manage.py seed_categories && python manage.py createsuperuser
    python manage.py runserver        # http://localhost:8000

Frontend:
    cd frontend && npm install && npm run dev   # http://localhost:5173

## Auth API (`/api/auth/`)
- POST `register/` – customer or provider only
- POST `login/` – email + password, returns access, refresh, user
- POST `refresh/` – new access token
- GET `me/` – current user

Roles: `customer`, `provider`, `admin` (admins created via `createsuperuser` only).
Guard views with `permissions.IsCustomer / IsProvider / IsAdminRole`.

## Providers API (`/api/providers/`)
- GET `` – verified providers (filters: `category` slug, `county`, `q`, `page`)
- GET `<id>/` – public profile (never exposes ID details)
- GET `categories/`, `counties/`
- GET/PATCH `me/` – provider's own profile + ID upload (multipart)
- POST `me/submit/` – send for verification
- GET `admin/?status=pending`, POST `admin/<id>/review/` – admin only (`action`: verify | reject + `reason`)

Verification flow: unverified -> pending -> verified | rejected (resubmit allowed).
Providers can choose the `Other` category and enter a custom service name; it appears on public listings and is searchable.
Note: uploaded IDs are served from `/media/` in DEBUG only; use protected storage in production.

## Booking requests and notifications
- Customers can request a booking with a preferred date/time from a verified provider's page.
- Providers can accept or decline requests from their dashboard; customers see the updated status there.
- In-app notifications appear in the navbar for new requests and provider responses.
- Booking emails use Django's configured email backend. In development, messages are printed to the backend console.

For SMTP delivery, set `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`,
`DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_HOST_USER`,
`DJANGO_EMAIL_HOST_PASSWORD`, `DJANGO_EMAIL_USE_TLS`, and `DJANGO_DEFAULT_FROM_EMAIL`
in the backend environment. Keep credentials out of source control. Email failures are logged and do not prevent booking requests or responses from being saved.
