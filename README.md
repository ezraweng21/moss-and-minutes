# Moss & Minutes

Moss & Minutes is a private, independently hosted focus-timer world. It runs as a
Vinext application on Cloudflare Workers, stores progress and login sessions in
Cloudflare D1, and signs the owner in with Google. It has no OpenAI Sites runtime
or `chatgpt.site` dependency.

Live deployment: https://moss-and-minutes.ezwhallway.workers.dev

## What this setup provides

- A normal source repository that can remain private on GitHub.
- Cloudflare Workers hosting with a custom domain or `workers.dev` URL.
- Google OpenID Connect using the authorization-code flow, one-time state, PKCE,
  a nonce, and verified Google ID-token signatures.
- Random login cookies whose raw value never enters the database. D1 stores only
  a SHA-256 hash, plus the account identity and expiry.
- An email allowlist. If `ALLOWED_EMAILS` is omitted, the private MVP defaults to
  `ezraweng21@gmail.com`.
- A manual GitHub Actions deployment workflow that can be switched to automatic
  `main`-branch deploys after the Cloudflare repository secrets are configured.

## 1. Install and connect D1

Requirements: Node.js 22.13 or later and a Cloudflare account.

```bash
npm install
npx wrangler login
npx wrangler d1 list
```

The production `moss-and-minutes` database is already created and bound in
`wrangler.jsonc`. Create a different database and replace that UUID only when
forking the project into another Cloudflare account.

Apply the schema locally and remotely:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

## 2. Create the Google OAuth client

In Google Cloud Console:

1. Configure the OAuth consent screen.
2. Create an OAuth 2.0 Client ID with application type **Web application**.
3. Add `http://localhost:3000/auth/google/callback` as a development authorized
   redirect URI.
4. Add `https://moss-and-minutes.ezwhallway.workers.dev/auth/google/callback`
   as the production authorized redirect URI. The scheme, host, port, and path
   must match exactly.
5. If the consent screen is in testing mode, add the owner email as a test user.

The app requests only `openid email profile`; it does not retain Google access or
refresh tokens.

## 3. Configure local development

Copy `.dev.vars.example` to `.dev.vars` and replace the two Google placeholders:

```bash
cp .dev.vars.example .dev.vars
npm run dev
```

On PowerShell, the copy command is:

```powershell
Copy-Item .dev.vars.example .dev.vars
```

`.dev.vars` is ignored by Git. Never commit the client secret.

`APP_ORIGIN` is optional. Normally the app derives its origin from the incoming
Cloudflare request. Set it only when a reverse proxy changes the public origin.

## 4. Configure production secrets and deploy

Set the two Google values as Worker secrets. They are entered interactively and
are not written to the repository:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npm run deploy
```

`ALLOWED_EMAILS` and `SESSION_TTL_DAYS` are non-secret values in
`wrangler.jsonc`. Multiple allowed addresses are comma-separated. A literal `*`
opens the app to any verified Google account and is not recommended for a private
deployment.

For a custom hostname, connect a Workers custom domain in the Cloudflare
dashboard, add its exact callback URL to the Google OAuth client, and optionally
set `APP_ORIGIN` as a Worker variable to that HTTPS origin.

## 5. Deploy from a private GitHub repository

Create a private GitHub repository and push this directory. In the repository's
Actions secrets, add:

- `CLOUDFLARE_API_TOKEN`: a scoped token that can edit Workers and D1.
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID.

The workflow in `.github/workflows/deploy.yml` builds, applies pending D1
migrations, and deploys when run manually. After the repository secrets are in
place, add a `push` trigger for `main` if automatic deployment is preferred.
Google credentials remain Worker secrets in Cloudflare and are not copied to
GitHub Actions.

## Useful commands

```bash
npm run dev                 # local Workers-compatible development
npm run build               # production build
npm run preview             # preview the built Worker locally
npm run lint                # source lint
npm run db:generate         # generate a Drizzle migration after schema changes
npm run db:migrate:local    # apply D1 migrations to local state
npm run db:migrate:remote   # apply D1 migrations to the configured remote D1
npm run deploy              # build and deploy to Cloudflare Workers
```

## Authentication data model

- `oauth_flows` contains short-lived, one-use state hashes, PKCE verifiers, and
  nonces. Callback rows expire after ten minutes and are consumed with
  `DELETE ... RETURNING`, preventing replay.
- `auth_sessions` contains a hash of the random browser cookie, the Google subject
  identifier, verified email, display name, and expiry.
- `players` and `focus_sessions` contain the saved timer journey. They are keyed
  by the stable Google subject (`google:<sub>`), not by a changeable display name.

Changing `ALLOWED_EMAILS` also affects existing sessions: an account removed from
the allowlist is rejected on its next request.
