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

## Cloudflare D1 and manual confirmation

Create a D1 database named `wild` and bind it as `DB` in the Cloudflare Pages
project settings, then run:

```sh
npx wrangler d1 execute wild --file=schema.sql --remote
```

Add this environment variable/secret in Cloudflare Pages:

- `FELIX_ADMIN_PASSWORD`

The deployed Pages Functions under `functions/api/` write registrations to D1.
21:30 registrations are confirmed immediately. 19:30 registrations remain
pending until confirmed through `POST /api/admin/confirm`. Each response returns
a `manualConfirmationUrl` for opening WhatsApp and sending the confirmation yourself.
