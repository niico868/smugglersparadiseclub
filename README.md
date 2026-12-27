# Smuggler's Paradise Club

Members-only site. Visitors enter the shared site passcode on the password page; the right passcode signs them in and opens `/members/`.

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| Pages | `public/` | Password page, terms, members area and brand assets, served as static files |
| Worker | `src/worker.js` | Runs first for `/api/*` and `/members/*` (see `wrangler.jsonc`) |
| Passcode check | `POST /api/enter` | Sends the passcode to Supabase, sets a signed sign-in cookie (30 days) |
| Members guard | `/members/*` | Sends anyone without a valid cookie back to `/` |
| Sign out | `/api/leave` | Clears the cookie |
| Member card | `GET /api/me` | Returns the sign-in's random member number for the hub card |
| Passcode | `supabase/migrations/002_shared_passcode.sql` | `site_passcode` table (one row, bcrypt hash only), locked; checked only through `check_site_passcode()` |
| Old codes | `supabase/migrations/001_member_codes.sql` | Per-customer `member_codes` table. Kept with its data, but the site no longer checks it |

Passcode rules: one passcode for everyone. Capital letters and spaces at the ends don't matter. Change it any time in the Supabase SQL editor; people already signed in stay signed in until their 30-day cookie runs out.

## One-time setup

### 1. Supabase
1. Open your project's **SQL Editor**, paste the contents of `supabase/migrations/002_shared_passcode.sql`, and run it.
2. Set (or later change) the passcode:
   ```sql
   select public.set_site_passcode('smugpara');
   ```
3. See how many times people have signed in:
   ```sql
   select sign_in_count, last_sign_in_at, updated_at from public.site_passcode;
   ```

### 2. Cloudflare Worker
The Worker `smugglersparadiseclub` deploys from this repo on every push to `main` (`npx wrangler deploy`).

In **Workers & Pages → smugglersparadiseclub → Settings → Variables and Secrets**, add:
- `SUPABASE_URL` (text): e.g. `https://xxxx.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` (text): the `sb_publishable_...` key
- `SESSION_SECRET` (secret): any random string of 32+ characters

Then **Settings → Domains & Routes** → add your custom domain.

Recommended: **Security → WAF → Rate limiting** on `/api/enter` (for example 10 requests per minute per IP) to stop code guessing.

## Local preview
Put the three variables in a `.dev.vars` file (never commit it), then run `npx wrangler dev`.

## Members area

Everything under `public/members/` is only served to signed-in members (the Worker checks the cookie first).

| Page | Path | What's there |
| --- | --- | --- |
| Hub | `/members/` | Paradise Run launcher (a loop of play and the title banner take turns), member pass, links to each room, live board (next Vault unlock, your best run, safes cracked) |
| Paradise Run | `/members/run/` | The full game. Play opens it in a box that fills the screen |
| The Arcade | `/members/arcade/` | Crack the Safe (code breaker) and Tide Match (memory game with the house logos). Scores saved in the browser |
| Night Run | `/members/arcade/night-run/` | Endless runner (this was called Paradise Run before): 3 lanes, dodge rocks and patrol lights, collect crates. Top 5 runs saved in the browser |
| The Vault | `/members/vault/` | Members-only pieces first, then early-access drops. Detail panel with sizes, save for later, calendar reminder (.ics), copy link |

Shared files: `members.css` (look and motion), `members.js` (storage, reveals, parallax), `fonts/smuggler-serif.woff2`.

### Paradise Run
The game is **not** in this repo. `play.js` loads it from its own address (the `GAME` line at the top), so game updates show up here without a deploy. To launch it from any members page, load `play.js` and add `data-play` to a link. The box is what goes full screen, so the leave button always shows; on an upright phone the box turns sideways. The hero's pictures and clips are in `public/assets/game/`.

### Display font
The display face is **Smuggler Serif**, a modified Jack Pirate by Mans Greback. Its own font info says a valid Jack Pirate licence from mansgreback.com is required for use. To swap fonts, change `--display` at the top of `members.css`; Pirata One is already the fallback.

### Adding a piece to The Vault
Edit `public/members/drops.json` and push. Each entry: `id`, `name`, `exclusive` (true = members only, shown first), `status` (`soon`, `live`, `gone`), `date` (when members get it), optional `public_date`, `price`, `sizes`, `blurb`, `image`, `link`, and `sample: true` for placeholders. A `soon` piece goes on sale by itself when its date passes. The current entries are placeholders with free Unsplash photos.
