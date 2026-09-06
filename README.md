# Moss & Minutes

Moss & Minutes is a focus timer that grows one detailed, explorable storybook continent while you work. It is a standalone Vinext/React and Three.js application hosted on Cloudflare Workers; it does not depend on OpenAI Sites or a `chatgpt.site` runtime.

- Live Worker: https://moss-and-minutes.ezwhallway.workers.dev
- Source hosting: designed for a private GitHub repository
- World: one connected, bounded continent roughly 440 metres across
- Exploration: responsive desktop and touch controls, walk/run movement, first person, and a living day/night cycle
- Living systems: persistent town projects, resources, neighborhood blueprints, Continental Works, resident commissions, expeditions, discovery hotspots, ecology, festivals, seasons, wildlife, transit, decorating, photo mode, build replay, and optional local spirits
- Persistence: Cloudflare D1 for signed-in accounts; a full local yearbook, XP profile, recent memories, and world state in browser `localStorage` for guests; automatic guest import and an offline retry outbox protect completed work
- Authentication: private Google OpenID Connect flow, configured on the production Worker

The repository can be private while the Worker URL remains reachable on the web. Repository privacy does not make the website itself private. The current application limits saved accounts with `ALLOWED_EMAILS`; use Cloudflare Access as an additional front-door login if the entire page must be hidden from the public.

## The current experience

The earlier infinite-world experiment has been replaced by a deliberately bounded continent. Ten authored districts occupy permanent positions on one continuous terrain surface, with blended terrain transitions, physical territory borders, biome-specific height rules, materials, ecology, atmosphere, and staged landmarks. The expanded terrain is roughly 440 metres across and adds 25–50 metre mountain massing, linked ridge chains, deep basins, ravines, waterways, cliffs, islands, dunes, and a volcanic caldera. Pip can walk or run between districts; selecting a district from the atlas starts the view there.

The interface has been polished for narrow phones through wide desktop screens. The main layout avoids horizontal overflow, scene tools collapse at smaller breakpoints, and primary buttons, movement controls, camera controls, and timer adjustments use enlarged, touch-friendly targets. Keyboard, mouse, touch, and pointer-lock paths remain available without requiring a separate mobile build.

A real timer session advances only the selected district. Each district has an independent twelve-chapter visual construction arc, for 120 visual chapters across the continent. Session and minute totals continue to accumulate after a district reaches chapter twelve, while its visual construction remains complete.

The visual chapter and the Living Town simulation advance together but describe different scales. The chapter reveals fine-grained 3D construction; the simulation turns focused minutes into materials, project work, resident bonds, ecological recovery, quest progress, neighborhood micro-pieces, expedition fragments, and a dated town chronicle. Each of the ten districts has five long-form civic projects, three neighborhood branches, three named residents, three authored quests, two discovery hotspots, and one expedition chain. Five larger Continental Works connect pairs of biomes.

During a timer:

- The interface divides the session into 24 readable construction actions: eight shared building steps, ten district-specific steps, and six finishing steps.
- The Three.js renderer schedules dozens of smaller primitive reveals during one chapter and hundreds across a complete district: footings, planks, wall sections, plants, bridges, machines, coral branches, crystals, lanterns, and landmark components.
- Pip walks toward the selected district's next construction target and animates while that part of the continent grows.
- Completing a real session saves 24 chapter actions, focused minutes, XP, streak activity, yearbook activity, and one visual chapter for the selected district.

The timer includes 5, 15, 25, and 45 minute presets plus a custom range of 1–180 minutes.

An unobtrusive four-step first-run guide explains timers, Pip's construction, exploration controls, and saving. The Focus Observatory adds editable daily and weekly targets, 7-day/30-day/year views, period-over-period trends, personal records, session search, biome filters, and CSV/JSON export without expanding the default page layout.

### Preview modes

- **One-minute build** animates the selected district's complete construction sequence in sixty seconds. It is a tour and does not save a session or grant XP.
- **Finished preview** immediately reveals the selected district at full visual completion. It does not save progress or grant XP.
- **Explore today's additions** dismisses the completion card after a partial real chapter. **Explore the finished district** appears for a full preview or chapter-twelve district and leaves the world available to walk around.

## The connected atlas and minimap

A compact, clickable minimap stays over the 3D scene. The full continent atlas shows all ten authored regions, their stable locations and boundaries, the selected district, chapter progress, focused minutes, and details built. The atlas uses authored territory silhouettes rather than generic circles: each region has its own color and ecology motif, dark shared border lines, a gold selected border, route marks, and readable biome labels in both compact and full views.

- Press `M` anywhere outside a text field to open or close the full atlas.
- Select a region in the minimap or full atlas to travel there. District changes are disabled while the timer is running.
- The gold progress treatment shows how much of each district's twelve-chapter build has been saved. A separate live Pip marker follows the avatar across the minimap and full atlas, including while crossing biome borders.
- Matching borders exist inside the 3D world as colored ground lines, paired territory posts, selected-border highlights, and physical arrival signboards. Nearby signs reveal the district name and signature, while the location pill reports the territory Pip is currently crossing.
- The Atlas Lab changes the selected district, camera composition, ecology density, time, weather, and deterministic variation seed without erasing progress.

The Atlas Lab provides:

- Camera composition: diorama or explore
- Ecology density: quiet, lush, or untamed
- Time: day, golden hour, twilight, or night
- Atmosphere: clear, fireflies, rain, or snow

Across ten districts, those controls produce 960 selectable district/ambience combinations. A seed varies the continuous terrain and small placements; it does not create an infinite map or a separate save slot. Progress is keyed to the district, not to the seed. The selected time chooses the sky cycle's starting phase; the automatic cycle then continues smoothly unless it is paused.

## Living light and large-scale geography

The renderer runs a continuous eight-minute day/night loop without rebuilding the terrain, ecology, buildings, or saved construction state. It interpolates the sky and fog, hemisphere and directional light, exposure, moving sun and moon, star visibility, glowing windows, water color, and cloud opacity through night, dawn, daylight, golden hour, and twilight. The on-scene sky control shows the current phase and can pause or resume the cycle at any moment.

If the operating system requests reduced motion, the automatic sky movement starts paused and the control reports a static sky. CSS animation and transition durations are also collapsed, while the scene, timer, controls, construction state, and selected starting light remain usable.

The continent's silhouette is reinforced by several authored mountain systems rather than terrain noise alone. Cloudstep Peaks has a multi-summit alpine chain; Cinderheart has volcanic massing around its caldera; Prismfall and Starfall gain crystal and moonlit ridges. These large forms sit on top of each district's smaller terrain rules, cliffs, terraces, waterways, vegetation, and landmark geometry.

## Living Town and world systems

Press `T` to open the Living Town console. It has six responsive sections—Town Square, Build Yard, Quest Board, Neighbors, Town Wilds, and Chronicle—and turns the timer into a persistent town-building loop:

- **Five shared resources:** Heartwood, Foundry Stone, Provisions, Town Lore, and Wonderlight are earned from real sessions and quest rewards. Each biome favors two resource types.
- **Fifty staged civic projects:** every biome town progresses through five authored stages with its own work target, story, and unlock list. A session contributes work in proportion to its focused minutes; several stages can finish in one unusually long session without skipping their chronicle entries.
- **Thirty residents and relationships:** each town has three named residents with a role, home, arrival stage, daily conversation, and persistent bond XP. Walk near a rendered resident and press `E`, or talk from the Neighbors section. One bond reward can be earned per resident per calendar day.
- **Thirty quests:** session, minute, settlement, ecology, and relationship goals can be pinned, tracked, completed, and claimed for materials. The selected focus task appears on the quest board and is attached to the completed session's town memory.
- **Thirty neighborhood blueprints:** choose one of three authored development branches in every district, spend real stored materials once, and watch Pip record one named micro-piece per later focus session.
- **Five Continental Works:** cross-biome routes and civic works unlock after neighborhood progress, consume shared stores, and advance only from their participating districts.
- **Ten resident commissions:** accepted requests track sessions, minutes, or neighborhood completion and pay their material and collection rewards exactly once.
- **Ten expeditions and twenty hotspots:** expeditions reveal one map fragment per session and finish with a permanent atlas micro-landmark; hotspots provide short interior or landmark interactions with a bounded first-visit reward.
- **Ecology and events:** flora, fauna, and harmony improve gradually rather than appearing all at once. A deterministic four-day world event or festival highlights one biome and grants a clear session bonus there.
- **Chronicle:** the most recent 48 project completions, focus sessions, conversations, and claimed quests form a readable local history. Duplicate session IDs are ignored so a retried save does not build twice.

Living Town state is bounded and normalized before it is saved. Signed-in state syncs through D1; guest state remains in this browser. Town resources cap at 9,999, and old or malformed saves are safely filled with the current ten-town defaults.

The expansion console names every queued micro-piece and Pip's next job. The same durable expansion state now drives pooled, low-poly 3D construction around its biome: neighborhood pieces fill a deterministic district site one at a time, Continental Works grow along their cross-biome route, completed landmark rewards appear in the landscape, and visited hotspots gain ground markers. The newest piece rises into place with a short build animation; reduced-motion mode reveals it immediately.

### Adaptive rendering and terrain streaming

The **More session tools** menu includes Auto, High, and Saver world-quality profiles. Auto chooses a starting profile from device memory, CPU, display density, reduced-motion, and data-saver signals, then adjusts WebGL pixel ratio from measured frame rate. The profiles also tune terrain resolution, ecology density, particles, labels, update cadence, and progressive build pacing.

Terrain and procedural ecology now stream in a bounded ring around Pip and the camera instead of eventually retaining the complete 19 × 19 terrain grid. A camera/Pip corridor and synchronous 3 × 3 safety floor avoid holes during walking and transit; a larger hysteresis ring prevents boundary thrash, and unloaded chunk geometry is disposed. Authored buildings and district landmarks remain stable.

Press `P` to open the responsive World Systems console. The systems are intentionally bounded and deterministic so they remain smooth, saveable, and understandable rather than behaving like an unrestricted voxel editor.

- **Seasons and remembered weather:** choose spring, summer, autumn, or winter. Ground color, canopy density, flowers, snow cover, puddles, ecology, and selected atmosphere respond across the continent. Completed sessions update small heat, rain, and snow memory meters, so recent weather leaves a gradual surface trace.
- **Ambient residents and community shelters:** all 30 Living Town residents appear as approachable characters when their project stage unlocks, following short authored walking routes around their home district. Community rooms provide additional readable destinations.
- **Wildlife field guide:** twelve biome-specific species move through their home districts. Walking close enough records a private sighting and fills its field-guide entry.
- **Transit:** the Mossline Railway, Lantern Manta Ferry, Cloudstep Ridge Lift, and Emberwind Sand Skiff are usable fixed routes. A route animates the trip and then changes the selected destination district without awarding a focus session.
- **Decorating plots:** place lanterns, benches, flower boxes, birdhouses, campfires, and waystones in deterministic plots. Each district has twelve bounded slots, and placements sync with a signed-in account or stay in browser storage for a guest.
- **Studio:** Photo Mode removes the normal scene chrome and can save the WebGL view as a full-resolution PNG. Build Replay temporarily scrubs or plays the visible construction progress without changing saved chapter progress.
- **Co-Focus ambience:** an opt-in local simulation adds three gentle spirit figures. They are never real people, presence indicators, or networked multiplayer avatars.

## The ten authored districts

Each district includes a detailed landmark complex plus a smaller, furnished residence or workshop that can be entered and explored. The shared Guildhall is documented separately below.

| District                | Staged landmark and authored details                                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mosswick Meadow**     | Framed glasshouse, translucent glazing, seed beds, five painted apiaries, kitchen-garden planters, creek bridge, turning windmill, and pocket railway      |
| **Cloudstep Peaks**     | Thirty-four-slab switchback, tiered stone observatory, snow caps, rotating brass telescope, ringed hot spring, and route poles                             |
| **Ambervale Wood**      | Six-tier hollow-tree library, circular shelves, eighteen-step exterior spiral, canopy reading deck, branching copper crown, and pumpkin ring               |
| **Tideglass Coast**     | Thirty-plank pier with piles, tapered striped lighthouse, balcony rail, glazed lantern room, rotating beacon, sailboat, and buoys                          |
| **Starfall Hollow**     | Constellation paths, luminous moonwell, twenty-two-stone rim, stargazer pillars, forty-two-crystal garden, rotating armillary, and glowing fungi           |
| **Pearlwake Reef**      | Lagoon, glass-bottom pier, shell-rib observatory and viewing dome, living coral clusters, kelp garden, five shell homes, and rotating manta ferry          |
| **Cinderheart Caldera** | Concentric basalt terraces, molten ring and lava canals, tiered Emberforge, iron arches, rotating forge core, tool circle, and obsidian crown              |
| **Sundial Expanse**     | Excavated forty-two-tile court, stepped Mirage Archive, ten alcoves, four cooling wind towers, giant working sundial, oasis, and palms                     |
| **Glowfen Marsh**       | Fifty-two-plank stilt boardwalk, luminous pools, giant lilies, six raised houses, root-woven chapel, reed roof, and suspended marsh lights                 |
| **Prismfall Frontier**  | Forty-eight-shard crystal canyon, seven modular research pods, circular refraction walk, seven-tier signal spire, orbital rings, and floating gravity orbs |

## Enterable homes, workshops, and the Atlas Hearth Guildhall

Every district now has a biome-specific, genuinely enterable two-level residence or workshop. These are assembled from separate foundations, floorboards, framing, wall sections, an open doorway, furniture, tools, warm interior light, stair treads, a loft opening, railings, and layered removable roofs. Their silhouettes and craft details change by biome—for example garden work in Mosswick, expedition equipment in Cloudstep, harbor gear in Tideglass, forge work in Cinderheart, and research equipment in Prismfall. Construction visibility is staged with the district's saved progress, dense lights are capped on smaller devices, and the roof hides while Pip is inside so the floor and loft remain readable.

The largest shared interior is the **Atlas Hearth Guildhall** near the continent's centre. It is a two-storey interior assembled from separate geometry rather than one solid model:

- 28 foundation stones and 24 ground-floor planks
- Split wall geometry around a genuinely open doorway
- Timber posts, rails, jambs, glass, mullions, sills, and an open door leaf
- Twelve traversable stair treads and a real opening in the upper floor
- Ground-floor table, chairs, fireplace, shelves, jars, lamps, and kitchen-like details
- Upstairs bed, desk/map table, wall map, and stair railing
- Layered roof planes, 24 shingle rows, chimney, sign, planters, tools, and barrels

Simple collision boxes stop Pip walking through the Guildhall's main walls and large furniture. Walking along the staircase changes Pip's floor height, allowing travel between the ground floor and upstairs. In third person, its roof hides while Pip is inside so both floors remain readable.

The giant signature landmarks—the mountain observatory, hollow-tree library, lighthouse, reef observatory, Emberforge, Mirage Archive, root chapel, research pods, and glasshouse—remain exterior-first scenic builds. The smaller district residence/workshop beside each landmark supplies the complete walkable interior rather than claiming that every monumental facade is a full building simulation.

### Controls

| Input                                                         | Action                                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `W A S D` or arrow keys                                       | Move Pip                                                                            |
| Hold `Shift` while moving                                     | Run at the faster manual movement speed                                             |
| On-screen **Walk / Run on** toggle                            | Keep running enabled for touch, mouse, or keyboard movement without holding `Shift` |
| On-screen direction pad                                       | Move Pip by touch, pointer, keyboard, or assistive-tech activation                  |
| `M`                                                           | Open or close the full continent atlas outside text fields                          |
| `T`                                                           | Open or close Living Town outside text fields                                       |
| `P`                                                           | Open or close World Systems outside text fields                                     |
| `E` near a named resident                                     | Talk, hear that day's line, and gain the available daily bond XP                    |
| Select a minimap or atlas region                              | Travel to that district while the timer is not running                              |
| Drag in third person                                          | Orbit around Pip                                                                    |
| Wheel/pinch in third person                                   | Zoom within the configured camera limits                                            |
| `[` / `]` while the world is focused                          | Orbit in third person or look left and right in first person                        |
| `Page Up` / `Page Down` while the world is focused            | Tilt the third-person camera or look up and down in first person                    |
| `+` / `-` while the world is focused                          | Zoom the third-person camera                                                        |
| `F` or **Enter first person / Show Pip**                      | Toggle first- and third-person views                                                |
| Click the 3D world in first person on desktop                 | Capture the mouse with pointer lock                                                 |
| Move the mouse while captured                                 | Look left/right and up/down without reaching the screen edge                        |
| `Escape`                                                      | Release captured mouse; press again to leave first person                           |
| Drag in first person on touch or without pointer-lock support | Look left/right and up/down                                                         |
| **Daylight / Dawn / Golden hour / Twilight / Night · auto**   | Pause the automatic sky at its current phase; press again to resume                 |
| Click or tap a highlighted oddity in third person             | Discover one of six secrets                                                         |
| **Photo Mode → Save PNG**                                     | Hide normal scene controls and download the current view                            |
| **Build Replay**                                              | Scrub, play, pause, or release a temporary visualization of saved construction      |
| Full-screen button                                            | Request browser full-screen for the world panel                                     |

First person places the camera at Pip's eye height and displays a crosshair. Desktop browsers use pointer lock after a click; touch and browsers without pointer-lock support keep drag-to-look as a fallback. On phones and tablets, use the direction pad, run toggle, drag-to-look, camera button, atlas button, and full-screen control. On desktop, the same on-screen controls remain available alongside keyboard movement, hold-`Shift` running, mouse orbit, wheel zoom, and pointer-lock look. Running affects manual exploration only; Pip's automatic walk toward the next build target keeps its normal pace.

## Progress and saving

### Signed-in accounts

Cloudflare D1 stores:

- Total sessions, minutes, details, XP, level, current streak, longest streak, and discoveries
- A 365-day activity yearbook and recent session history
- Independent `{ sessions, minutes, details }` totals for `meadow`, `alpine`, `autumn`, `coastal`, `moonlit`, `coral`, `volcanic`, `desert`, `marsh`, and `crystal`
- Private world-system state: season, remembered weather, wildlife sightings, decorations, and the local Co-Focus preference
- Persistent Living Town state: resources, 50 project stages, resident bonds, quests, ecology, recent session IDs, and the 48-entry chronicle
- Persistent expansion state: chosen neighborhoods, Continental Works, commissions, hotspot visits, expedition fragments, and collection unlocks
- One imported guest progress/world snapshot per browser source and monotonic revision. World import is additive: it can add earned resources and richer town progress, but cannot replace signed-in settings or propagate guest decoration removals.
- A permanent per-account world-mutation ledger, used to make lost-response retries exactly once and to evolve one pending offline mutation without replaying its earlier resource delta
- Hashed login sessions keyed to Google's stable subject identifier

The `/api/progress` dashboard response always zero-fills all ten district records. A completed session sends its selected `biome`, actual `completedAt`, and stable session ID; older queued clients without a timestamp recover a deterministic historical timestamp from their date key. An idempotent session insert triggers atomic XP, level, streak, total, and per-biome updates. Living Town then syncs through the revisioned world endpoint. Missing session-built town work is reconstructed from immutable session rows before another world edit is sent.

### Guests

The timer, atlas, previews, first-person exploration, per-district chapters, Living Town, seasons, sightings, and decorations work without signing in. A guest's district totals, XP and level, streak activity, 365-day yearbook, discoveries, sixty recent focus memories, and world-system state are saved in that browser's `localStorage`. Older biome-only guest saves migrate into the complete local profile automatically. Guest sessions and discoveries are idempotent and size-bounded. When that browser later signs in, its eligible snapshot is imported with a stable source ID and monotonic revision; repeated or stale retries cannot duplicate it. Guest state still does not independently sync across browsers, and clearing site data removes the local copy.

Running and paused real timers persist under an exact guest/account scope with their stable session ID, duration, selected biome, intention, district-session baseline, remaining time, and wall-clock deadline. A timer started by one account cannot restore or finish under another. A reload restores the timer; an expired timer waits for account progress and world hydration before performing its idempotent completion once.

Signed session, discovery, and guest-import writes enter an account-scoped local retry outbox when the network is unavailable and flush after reconnection, reload, or returning to the tab. Routine overflow keeps 96 direct session records and folds only never-attempted older entries into a cumulative, idempotent browser checkpoint. A request that may already have reached D1 is never compacted: it remains an exact-session-ID retry, even if that temporarily exceeds the normal bound. There is no 45-day expiry or silent age-based deletion.

Signed world edits are written to a scoped local pending mutation before network sync. The API compares world revisions, rebases resource deltas over concurrent earnings, retains monotonic session-derived progress, rejects ambiguous duplicate purchases, and records each mutation ID permanently. A lost response therefore cannot charge or reward the same world action twice. If an account world cannot be loaded and no known pending base exists, manual world actions stay locked instead of editing a disposable default snapshot.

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
- `world_state`: normalized private JSON for persistent living-world systems
- `guest_progress_imports`: latest bounded guest snapshot for each signed-in user and browser source
- `world_mutations`: permanent exactly-once ledger for revisioned world mutation IDs and their latest desired snapshots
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

Migration `0002_sturdy_daredevil.sql` adds the current `biome_progress` table without replacing existing player or session data. Migration `0003_mature_pyro.sql` adds private per-user `world_state` storage. Migration `0007_sour_baron_strucker.sql` adds world revisions, additive guest-world snapshots, and the permanent exactly-once mutation ledger; apply it after `0006` before deploying this build.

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

The scheme, hostname, port, and callback path must match exactly. The production Worker currently has its Google client credentials stored as Worker secrets and presents **Sign in with Google**. Other deployments deliberately show **Google setup pending** when either secret is absent, instead of presenting a broken sign-in button.

`ALLOWED_EMAILS` and `SESSION_TTL_DAYS` are non-secret Worker variables. This deployment explicitly sets `ALLOWED_EMAILS` to `ezraweng21@gmail.com` in `wrangler.jsonc`; multiple addresses are comma-separated. A missing or blank allowlist denies every account, while a literal `*` accepts any verified Google email and is not recommended for a private deployment. Removing an email from the allowlist invalidates access on its next request. Sign-in and sign-out are same-origin `POST` actions rather than navigable `GET` links.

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
npm test                    # core progression and world-state invariants
npm run lint                # source lint
npm run db:generate         # generate a Drizzle migration
npm run db:migrate:local    # apply migrations to local D1 state
npm run db:migrate:remote   # apply migrations to the configured remote D1
npm run deploy              # build and deploy to Cloudflare Workers
```

## Honest current limitations

- The continent is finite by design. It is not an infinite Minecraft-style voxel world, and users cannot dig, place arbitrary blocks, or permanently rearrange terrain.
- The shared Guildhall and ten smaller biome residence/workshops are furnished, enterable two-level spaces. Giant signature landmarks still prioritize detailed exteriors; this is not a promise that every visible window belongs to a separately simulated room.
- Interior collision uses hand-authored axis-aligned boxes and stair-zone floor tracking, not a general physics engine. There is no jumping, crouching, door interaction, object pickup, or furniture interaction.
- Desktop first person uses browser pointer lock after the user clicks the world. Pointer lock can be unavailable or restricted by a browser or embedding context; touch and unsupported browsers fall back to drag-to-look. Secrets are clicked in third person, not with the first-person crosshair.
- The minimap and full atlas show Pip's live approximate position, authored district locations, and saved progress; they do not provide a turn-by-turn route or indoor floor plan.
- Territory lines, posts, and arrival signs are navigation cues, not invisible walls; Pip can cross between every adjoining district on foot.
- All ten districts share one renderer and continuous terrain system. Their height rules, materials, palettes, landmark kits, atmosphere, and ecology regions differ, but they are not ten unrelated AAA game levels.
- The visual style is procedural, low-poly storybook 3D. It is intentionally detailed at miniature scale, not photorealistic.
- Seasons and recent-weather memory affect color, foliage, snow patches, and puddles, but this is a lightweight visual state rather than fluid simulation, changing shorelines, agricultural ecology, or a meteorological model.
- Seeds vary deterministic terrain and placements across the whole continent, but custom seeds are not separate save slots and are not currently persisted as independent worlds.
- The twelve-chapter cap applies independently to each district's visual construction progress. Account totals continue beyond twelve sessions in a district.
- Signed-in progress depends on D1 and correctly configured Google OAuth. Guest progress is local to one browser and is not a substitute for account sync.
- Guest progress imports automatically after Google sign-in, but the import is intentionally additive: signing back out does not turn the browser into a complete offline copy of every later account session.
- Completed signed-in sessions are idempotent, retained for long offline retries, and recoverable into Living Town if a world write omits one. Concurrent world edits use revisioned delta rebasing rather than a general CRDT: independent earnings and spending converge, while an ambiguous duplicate purchase is retained as an explicit conflict instead of being applied twice.
- WebGL and a reasonably modern GPU/browser are required. Auto streams nearby terrain and adapts render resolution, while Saver reduces detail further; extremely old integrated GPUs can still need Saver plus the **Quiet** ecology setting.
- Residents now have persistent bonds, daily conversations, authored homes, stage-based arrivals, and quest relationships. They do not yet have free-form branching dialogue, personal inventories, autonomous household economies, or a fully simulated social network. Transit follows four fixed routes rather than a general routing network.
- Decorating is limited to safe fixed plots and six prop families. It is not freeform terrain editing, arbitrary building placement, or a town editor.
- Neighborhood, commission, hotspot, Continental Work, and expedition progress is fully persisted and mechanically affects resources and collection unlocks. Active projects, cross-biome works, completed landmarks, and visited hotspots also appear as bounded, pooled 3D forms. These are stylized modular visualizations of project progress, not bespoke explorable interiors for every named micro-piece.
- Co-Focus spirits are explicitly local simulated ambience. There is no real-time presence, friends list, chat, shared world, competitive multiplayer, combat, or remote player tracking.

These boundaries are intentional for the current version: they keep every visible construction component deterministic, smooth, inspectable, and deployable as a normal website while leaving clear room for additional interiors and deeper world simulation later.
