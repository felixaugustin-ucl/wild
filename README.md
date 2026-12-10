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

For direct CLI deployment:

```sh
npm run build
npm run deploy
```

Do not set the Cloudflare Pages deploy command to `npx wrangler deploy`.
Pages deployments must use `npx wrangler pages deploy dist`.

## Cloudflare D1 and Twilio

Create a D1 database named `wild` and bind it as `DB` in the Cloudflare Pages
project settings, then run:

```sh
npx wrangler d1 execute wild --file=schema.sql --remote
```

Add these environment variables/secrets in Cloudflare Pages:

- `FELIX_ADMIN_PASSWORD`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_PHONE` for SMS
- `TWILIO_WHATSAPP_FROM` for WhatsApp
- `CONFIRMATION_SMS_TEMPLATE`

The deployed Pages Functions under `functions/api/` write registrations to D1.
21:30 confirmations are sent immediately; 19:30 registrations remain pending
until confirmed by `POST /api/admin/confirm`.
