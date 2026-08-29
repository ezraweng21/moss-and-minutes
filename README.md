# Moss & Minutes

Moss & Minutes is a focus timer that grows one detailed, explorable storybook continent while you work. It is a standalone Vinext/React and Three.js application hosted on Cloudflare Workers; it does not depend on OpenAI Sites or a `chatgpt.site` runtime.

- Live Worker: https://moss-and-minutes.ezwhallway.workers.dev
- Source hosting: designed for a private GitHub repository
- World: one connected, bounded continent roughly 150 metres across
- Persistence: Cloudflare D1 for signed-in accounts, browser `localStorage` for guests
- Authentication: private Google OpenID Connect flow, once configured

The repository can be private while the Worker URL remains reachable on the web. Repository privacy does not make the website itself private. The current application limits saved accounts with `ALLOWED_EMAILS`; use Cloudflare Access as an additional front-door login if the entire page must be hidden from the public.

## The current experience

The earlier infinite-world experiment has been replaced by a deliberately bounded continent. Ten authored districts occupy permanent positions on one continuous terrain surface, with blended borders, biome-specific height rules, materials, ecology, atmosphere, and staged landmarks. Pip can walk between districts; selecting a district from the atlas starts the view there.

A real timer session advances only the selected district. Each district has an independent twelve-chapter visual construction arc, for 120 visual chapters across the continent. Session and minute totals continue to accumulate after a district reaches chapter twelve, while its visual construction remains complete.

During a timer:

- The interface divides the session into 24 readable construction actions: eight shared building steps, ten district-specific steps, and six finishing steps.
- The Three.js renderer schedules dozens of smaller primitive reveals during one chapter and hundreds across a complete district: footings, planks, wall sections, plants, bridges, machines, coral branches, crystals, lanterns, and landmark components.
- Pip walks toward the selected district's next construction target and animates while that part of the continent grows.
- Completing a real session saves 24 chapter actions, focused minutes, XP, streak activity, yearbook activity, and one visual chapter for the selected district.

The timer includes 5, 15, 25, and 45 minute presets plus a custom range of 1–180 minutes.

### Preview modes

- **One-minute build** animates the selected district's complete construction sequence in sixty seconds. It is a tour and does not save a session or grant XP.
- **Finished preview** immediately reveals the selected district at full visual completion. It does not save progress or grant XP.
- **Explore today's additions** dismisses the completion card after a partial real chapter. **Explore the finished district** appears for a full preview or chapter-twelve district and leaves the world available to walk around.

## The connected atlas and minimap

A compact, clickable minimap stays over the 3D scene. The full continent atlas shows all ten authored regions, their stable locations and boundaries, the selected district, chapter progress, focused minutes, and details built.

- Press `M` anywhere outside a text field to open or close the full atlas.
- Select a region in the minimap or full atlas to travel there. District changes are disabled while the timer is running.
- The gold progress treatment shows how much of each district's twelve-chapter build has been saved.
- The Atlas Lab changes the selected district, camera composition, ecology density, time, weather, and deterministic variation seed without erasing progress.

The Atlas Lab provides:

- Camera composition: diorama or explore
- Ecology density: quiet, lush, or untamed
- Time: day, golden hour, twilight, or night
- Atmosphere: clear, fireflies, rain, or snow

Across ten districts, those controls produce 960 selectable district/ambience combinations. A seed varies the continuous terrain and small placements; it does not create an infinite map or a separate save slot. Progress is keyed to the district, not to the seed.

## The ten authored districts

All district structures in this table are detailed exterior set pieces. The shared enterable building is documented separately below.

| District | Staged landmark and authored details |
| --- | --- |
| **Mosswick Meadow** | Framed glasshouse, translucent glazing, seed beds, five painted apiaries, kitchen-garden planters, creek bridge, turning windmill, and pocket railway |
| **Cloudstep Peaks** | Thirty-four-slab switchback, tiered stone observatory, snow caps, rotating brass telescope, ringed hot spring, and route poles |
| **Ambervale Wood** | Six-tier hollow-tree library, circular shelves, eighteen-step exterior spiral, canopy reading deck, branching copper crown, and pumpkin ring |
| **Tideglass Coast** | Thirty-plank pier with piles, tapered striped lighthouse, balcony rail, glazed lantern room, rotating beacon, sailboat, and buoys |
| **Starfall Hollow** | Constellation paths, luminous moonwell, twenty-two-stone rim, stargazer pillars, forty-two-crystal garden, rotating armillary, and glowing fungi |
| **Pearlwake Reef** | Lagoon, glass-bottom pier, shell-rib observatory and viewing dome, living coral clusters, kelp garden, five shell homes, and rotating manta ferry |
| **Cinderheart Caldera** | Concentric basalt terraces, molten ring and lava canals, tiered Emberforge, iron arches, rotating forge core, tool circle, and obsidian crown |
| **Sundial Expanse** | Excavated forty-two-tile court, stepped Mirage Archive, ten alcoves, four cooling wind towers, giant working sundial, oasis, and palms |
| **Glowfen Marsh** | Fifty-two-plank stilt boardwalk, luminous pools, giant lilies, six raised houses, root-woven chapel, reed roof, and suspended marsh lights |
| **Prismfall Frontier** | Forty-eight-shard crystal canyon, seven modular research pods, circular refraction walk, seven-tier signal spire, orbital rings, and floating gravity orbs |

## Atlas Hearth Guildhall and exploration

The continent has one shared, fully enterable building: the **Atlas Hearth Guildhall** near its centre. It is a two-storey interior assembled from separate geometry rather than one solid model:

- 28 foundation stones and 24 ground-floor planks
- Split wall geometry around a genuinely open doorway
- Timber posts, rails, jambs, glass, mullions, sills, and an open door leaf
- Twelve traversable stair treads and a real opening in the upper floor
- Ground-floor table, chairs, fireplace, shelves, jars, lamps, and kitchen-like details
- Upstairs bed, desk/map table, wall map, and stair railing
- Layered roof planes, 24 shingle rows, chimney, sign, planters, tools, and barrels

Simple collision boxes stop Pip walking through the Guildhall's main walls and large furniture. Walking along the staircase changes Pip's floor height, allowing travel between the ground floor and upstairs. In third person, its roof hides while Pip is inside so both floors remain readable.

The district homes, observatories, library, lighthouse, forge, archive, stilt houses, research pods, greenhouse, station, and other landmark structures are currently exterior set pieces; they do not contain complete walkable rooms.

### Controls

| Input | Action |
| --- | --- |
| `W A S D` or arrow keys | Move Pip |
| On-screen direction pad | Move Pip on touch or with a pointer |
| `M` | Open or close the full continent atlas outside text fields |
| Select a minimap or atlas region | Travel to that district while the timer is not running |
| Drag in third person | Orbit around Pip |
| Wheel/pinch in third person | Zoom within the configured camera limits |
| `F` or **Enter first person / Show Pip** | Toggle first- and third-person views |
| Click the 3D world in first person on desktop | Capture the mouse with pointer lock |
| Move the mouse while captured | Look left/right and up/down without reaching the screen edge |
| `Escape` | Release captured mouse; press again to leave first person |
| Drag in first person on touch or without pointer-lock support | Look left/right and up/down |
| Click or tap a highlighted oddity in third person | Discover one of six secrets |
| Full-screen button | Request browser full-screen for the world panel |

First person places the camera at Pip's eye height and displays a crosshair. Desktop browsers use pointer lock after a click; touch and browsers without pointer-lock support keep drag-to-look as a fallback.

## Progress and saving

### Signed-in accounts

Cloudflare D1 stores:

- Total sessions, minutes, details, XP, level, current streak, longest streak, and discoveries
- A 365-day activity yearbook and recent session history
- Independent `{ sessions, minutes, details }` totals for `meadow`, `alpine`, `autumn`, `coastal`, `moonlit`, `coral`, `volcanic`, `desert`, `marsh`, and `crystal`
- Hashed login sessions keyed to Google's stable subject identifier

The `/api/progress` dashboard response always zero-fills all ten district records. A completed session sends its selected `biome`; older clients that omit it remain compatible and are recorded as `meadow`. The focus-session insert, overall player update, and per-district upsert are submitted together in one transactional D1 batch.

### Guests

The timer, atlas, previews, first-person exploration, and per-district chapters work without signing in. Guest district totals are saved in that browser's `localStorage`. Guest state does not sync across browsers or devices, and clearing site data removes it.

## Local development

Requirements: Node.js 22.13 or later and a Cloudflare account for D1/OAuth integration.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Run `npx wrangler login` before using remote D1 or deployment commands on a new machine. The production `moss-and-minutes` database is already bound in `wrangler.jsonc`; create a new D1 database and replace its UUID only when moving the project to another Cloudflare account.

Vinext uses Vite for local development. Use the exact origin printed by `npm run dev` when configuring OAuth; the normal first choice is `http://localhost:5173`.

Copy the development-variable template before testing Google sign-in:

```powershell
Copy-Item .dev.vars.example .dev.vars
```

On macOS or Linux:

```bash
cp .dev.vars.example .dev.vars
```

Then replace the Google placeholders in `.dev.vars`. The file is ignored by Git and must never be committed.

`APP_ORIGIN` is optional. Leave it unset when the incoming request has the correct public origin; set it only when a reverse proxy changes that origin.

## D1 schema and migrations

The configured database is bound as `DB` in `wrangler.jsonc`. The tables are:

- `players`: account-wide progression and streak state
- `focus_sessions`: immutable completed-session records
- `biome_progress`: per-user biome totals, with composite primary key `(user_id, biome)`
- `oauth_flows`: short-lived OAuth state, PKCE verifier, nonce, return path, and expiry
- `auth_sessions`: SHA-256 hashes of random login cookies plus account identity and expiry

Apply committed migrations with:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

After changing `db/schema.ts`, generate and inspect a new migration:

```bash
npm run db:generate
```

The progress endpoint also has additive `CREATE TABLE IF NOT EXISTS` guards so a missing application table can be initialized safely at runtime. Committed Drizzle migrations remain the canonical deployment path.

Migration `0002_sturdy_daredevil.sql` adds the current `biome_progress` table without replacing existing player or session data.

## Google OAuth setup

The application implements Google OpenID Connect with the authorization-code flow, one-time state, PKCE, a nonce, and RS256 ID-token signature verification against Google's published keys. It requests only `openid email profile` and does not retain Google access or refresh tokens.

In Google Cloud Console:

1. Configure the OAuth consent screen.
2. Create an OAuth 2.0 Client ID with application type **Web application**.
3. Add the local callback matching the origin printed by the dev server, normally `http://localhost:5173/auth/google/callback`.
4. Add the production callback exactly as `https://moss-and-minutes.ezwhallway.workers.dev/auth/google/callback`.
5. If the consent screen is in testing mode, add the owner email as a test user.
6. Store the client ID and secret as Worker secrets:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

If Google Cloud redirects the account to an MFA-enablement page, two-step verification must be enabled on that Google account before the OAuth client can be finished.

The scheme, hostname, port, and callback path must match exactly. The production UI deliberately shows **Google setup pending** when either secret is absent, instead of presenting a broken sign-in button. At the time of this README update, Google sign-in on the live Worker is still pending credential setup; guest mode remains usable.

`ALLOWED_EMAILS` and `SESSION_TTL_DAYS` are non-secret Worker variables. The current allowlist defaults to `ezraweng21@gmail.com`; multiple addresses are comma-separated. A literal `*` accepts any verified Google email and is not recommended for a private deployment. Removing an email from the allowlist invalidates access on its next request.

Raw login-cookie values never enter D1. Only a SHA-256 token hash is stored. OAuth flow records expire after ten minutes and are consumed with `DELETE ... RETURNING` to prevent replay.

## Build and deploy

Deploy directly from the checked-out repository:

```bash
npm run build
npm run db:migrate:remote
npx wrangler deploy
```

Or run the combined project command after migrations are current:

```bash
npm run deploy
```

For deployment from the private GitHub repository, add these Actions secrets:

- `CLOUDFLARE_API_TOKEN`: a scoped token that can edit Workers and D1
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID

`.github/workflows/deploy.yml` currently uses `workflow_dispatch`, builds the application, applies pending remote D1 migrations, and deploys the Worker. It does not automatically deploy on every push until a `push` trigger is intentionally added. Google credentials stay in Cloudflare Worker secrets and are not copied into GitHub Actions.

The workflow remains manual until `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` have been added to the private repository.

For a custom hostname, add a Workers custom domain in Cloudflare, register its exact `/auth/google/callback` URL in Google Cloud, and optionally set `APP_ORIGIN` to that HTTPS origin.

## Useful commands

```bash
npm run dev                 # Workers-compatible local development
npm run build               # production build
npm run preview             # preview the built Worker locally
npm run lint                # source lint
npm run db:generate         # generate a Drizzle migration
npm run db:migrate:local    # apply migrations to local D1 state
npm run db:migrate:remote   # apply migrations to the configured remote D1
npm run deploy              # build and deploy to Cloudflare Workers
```

## Honest current limitations

- The continent is finite by design. It is not an infinite Minecraft-style voxel world, and users cannot dig, place arbitrary blocks, or permanently rearrange terrain.
- Only the shared Atlas Hearth Guildhall is currently enterable and two storeys tall. District cottages, shell homes, stilt houses, research pods, the station, lighthouse, observatory, greenhouse, tree library, forge, archive, and other structures are exterior set pieces rather than complete interiors.
- Interior collision uses hand-authored axis-aligned boxes and stair-zone floor tracking, not a general physics engine. There is no jumping, crouching, door interaction, object pickup, or furniture interaction.
- Desktop first person uses browser pointer lock after the user clicks the world. Pointer lock can be unavailable or restricted by a browser or embedding context; touch and unsupported browsers fall back to drag-to-look. Secrets are clicked in third person, not with the first-person crosshair.
- The minimap and full atlas show authored district locations and saved progress, not Pip's live position or a turn-by-turn navigation route.
- All ten districts share one renderer and continuous terrain system. Their height rules, materials, palettes, landmark kits, atmosphere, and ecology regions differ, but they are not ten unrelated AAA game levels.
- The visual style is procedural, low-poly storybook 3D. It is intentionally detailed at miniature scale, not photorealistic.
- Seeds vary deterministic terrain and placements across the whole continent, but custom seeds are not separate save slots and are not currently persisted as independent worlds.
- The twelve-chapter cap applies independently to each district's visual construction progress. Account totals continue beyond twelve sessions in a district.
- Signed-in progress depends on D1 and correctly configured Google OAuth. Guest progress is local to one browser and is not a substitute for account sync.
- WebGL and a reasonably modern GPU/browser are required. Dense ecology, shadows, weather particles, and antialiasing are capped on smaller screens, but low-end devices may still need the **Quiet** density setting.
- There are no NPC schedules, dialogue systems, multiplayer, combat, economy simulation, or freeform town editor yet.

These boundaries are intentional for the current version: they keep every visible construction component deterministic, smooth, inspectable, and deployable as a normal website while leaving clear room for additional interiors and deeper world simulation later.
