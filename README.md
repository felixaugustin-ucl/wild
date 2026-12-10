# Single-page signup

Run locally:

```sh
bundle install
ruby server.rb
```

Open `http://127.0.0.1:8000`.

## Cloudflare Pages build

Set the Cloudflare Pages build command to:

```sh
npm run build
```

Set the build output directory to `dist`. No Node dependencies or Ruby gems are required.

## Registrations

Signup records are stored in `registrations.csv`. Copy `.env.example` to `.env`,
set `FELIX_ADMIN_PASSWORD`, and optionally configure Twilio:

- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_PHONE` for SMS
- `TWILIO_WHATSAPP_FROM` for WhatsApp
- `CONFIRMATION_SMS_TEMPLATE`

The 21:30 slot is confirmed and notified immediately. The 19:30 slot remains
pending until confirmed through `POST /api/admin/confirm` with an admin password
and registration ID.
