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

The repository is now configured as a Worker with static assets. Keep the build
command as `npm run build` and the deploy command as `npx wrangler deploy`.

## Cloudflare D1 and manual confirmation

Create a D1 database named `wild` and bind it as `DB` in the Cloudflare Pages
project settings, then run:

```sh
npx wrangler d1 execute wild --file=schema.sql --remote
```

Add this environment variable/secret in Cloudflare Pages:

- `FELIX_ADMIN_PASSWORD`

The deployed Pages Functions under `functions/api/` write registrations to D1.
Analytics fixed costs are shared through D1 and saved automatically. Running
`schema.sql` creates the fixed-cost table and seeds the initial list only if it
does not already exist. Existing browser-local lists are not imported.
If another session changes the list at the same time, reload before editing again.
21:30 registrations are confirmed immediately. 19:30 registrations remain
pending until confirmed through `POST /api/admin/confirm`. Each response returns
a `manualConfirmationUrl` for opening WhatsApp and sending the confirmation yourself.
