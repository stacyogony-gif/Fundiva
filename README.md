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
- GET `work/` – paginated work photos from verified providers
- GET `categories/`, `counties/`
- GET/PATCH `me/` – provider's own profile + ID upload (multipart)
- GET/PUT `me/availability/` – provider's recurring weekly availability
- GET `<id>/availability/` – public provider hours
- POST `<id>/reports/` – customer report for a verified provider
- POST `bookings/<id>/cancel/` – customer or provider cancels a pending/accepted booking before its appointment
- POST `bookings/<id>/issues/` – participant reports a no-show or files a post-completion dispute
- GET `admin/booking-issues/?status=pending`, POST `admin/booking-issues/<id>/review/` – admin issue moderation
- GET `admin/reports/?status=pending`, POST `admin/reports/<id>/review/` – admin report moderation
- POST `me/submit/` – send for verification
- GET `admin/?status=pending`, POST `admin/<id>/review/` – admin only (`action`: verify | reject + `reason`)

Verification flow: unverified -> pending -> verified | rejected (resubmit allowed).
Providers can choose the `Other` category and enter a custom service name; it appears on public listings and is searchable.
Note: uploaded IDs are served from `/media/` in DEBUG only; use protected storage in production.

## Booking requests and notifications
- Customers can request a booking with a preferred date/time from a verified provider's page.
- Customers can have one active request per provider; the provider page shows its pending or accepted status instead of another request form.
- Providers can define one availability window per weekday. Until a schedule is configured, booking requests remain unrestricted; after setup, new requests and proposed appointment times must fall within the provider's hours.
- The provider dashboard warns when another accepted booking has the exact same start time. It does not block acceptance; appointments have no duration field yet, so overlapping ranges cannot be calculated.
- Either party can propose a new time for an accepted appointment. The other party must accept or decline; the current appointment remains unchanged until acceptance.
- Customer and provider phone numbers remain private until the provider accepts the booking; accepted booking participants can see both numbers in their booking workspace.
- Either party can cancel a pending or accepted booking before its appointment time.
- Either party can report a no-show after an accepted appointment time. The booking is marked as a no-show and the other participant is notified.
- Either party can file a service dispute after a completed booking or no-show. Admins can review and resolve or dismiss no-show reports and disputes from the Booking issues workspace.
- Providers can accept or decline requests, then mark accepted work complete from their dashboard. Booking actions, reschedules, and issue decisions appear in the participant-only booking history.
- Declines require a reason, which is shown to the customer.
- Customers can post one rating and optional comment for each completed booking. Reviews appear on the provider's public profile.
- Customers can report verified providers for admin review. Reports do not automatically suspend providers.
- In-app notifications appear in the workspace sidebar for requests, responses, reschedule proposals, and reminders.
- In-app and email notifications are sent for cancellations, no-show reports, disputes, and admin issue decisions.
- Booking emails use Django's configured email backend. In development, messages are printed to the backend console.
- Run `python manage.py send_booking_reminders` hourly using the hosting platform's scheduler to send email and in-app reminders to both participants within 24 hours of an accepted appointment and again at/after 9:00 AM Nairobi time on the appointment day while the appointment is still upcoming. Each reminder is sent once; after a reschedule is accepted, both reminders can be sent for the new appointment time.

For SMTP delivery, set `DJANGO_EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend`,
`DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_HOST_USER`,
`DJANGO_EMAIL_HOST_PASSWORD`, `DJANGO_EMAIL_USE_TLS`, and `DJANGO_DEFAULT_FROM_EMAIL`
in the backend environment. Keep credentials out of source control. Email failures are logged and do not prevent booking requests or responses from being saved.
