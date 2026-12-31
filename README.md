# JATRA

A Next.js App Router prototype for comparing Bangladesh intercity services, seeing a journey from a specific seat, and creating a demo boarding pass. This folder contains the combined code for all three batches. You can run it without a database or API key.

## 1. Extract and run

Use Node.js 24.x with npm and Git. Install them from [Node.js](https://nodejs.org/en/download) and [Git](https://git-scm.com/downloads) if needed.

Open Windows PowerShell in the folder containing the ZIP and run the following once.

```powershell
Expand-Archive -LiteralPath .\JATRA-Final.zip -DestinationPath .\JATRA-Final
Set-Location .\JATRA-Final\jatra
node --version
npm install
npm run typecheck
npm test
npm run build
npm start
```

On macOS or Linux, start in the folder containing the ZIP.

```bash
unzip JATRA-Final.zip -d JATRA-Final
cd JATRA-Final/jatra
node --version
npm install
npm run typecheck
npm test
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Stop the server with Ctrl+C before changing configuration or rebuilding. Run `npm run dev` for live editing. If PowerShell blocks npm.ps1, use `npm.cmd` in place of `npm`. A reproducible clean install is available with `npm ci`.

## 2. Try the demo

1. Pick Air, Rail or Coach. Scroll down for a camera tour, or use Inspect cabin. The search bar opens the station, date, traveller and class controls.
2. Try Khulna to Dhaka by rail tomorrow in Shovan Chair. The base price is ৳505. A rail search supports up to ten days ahead. The maximum booking size is four.
3. Pick a departure. Click a seat or use Seat list. A border marks a window seat, a cross marks a booked seat and a check marks a selection. A booked seat can be previewed.
4. Drag with the mouse or a finger. The arrow keys also work after focusing the canvas. Home recentres the view. Use 180° for a half turn, 360° for free rotation and the three lighting buttons for day, dusk and night. Escape returns to the map.
5. Choose Select and reserve one seat per passenger. A hold lasts four minutes or until departure, whichever comes first. Releasing seats, refreshing the page or leaving checkout clears the simulated hold.
6. Choose Use demo details. The identity check validates the format of the lead traveller's test document. Enter demo OTP **246810**. No SMS is sent.
7. Choose a demo payment method. Press and hold for 1.5 seconds with a pointer, Space or Enter. Releasing early cancels the action.
8. Download the boarding pass as a PNG or select Print / PDF. My trips reopens saved tickets. Route tracker estimates position using Bangladesh time. Refund policy displays hypothetical deductions. No gateway or actual refund is involved.

Use fictional details only. The app stores passenger names, ticket references, dates, route, seat data, fare and payment method in browser history and optionally in Supabase. Identity numbers, OTPs, emails and mobile numbers are excluded from persisted tickets and the QR payload. The QR code contains a demo journey record. These tickets are invalid for travel.

## 3. Optional Supabase history

Leave both variables unset for local mode. Supabase is used for guest ticket history. Schedules, pricing, payment, verification and holds remain simulated. There is no multi-user inventory lock, payment settlement, or proof of identity.

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and create a project, choose the organization and region, generate a database password, and keep that password in a password manager. The app never needs it.
2. In Authentication, enable **Anonymous Sign-Ins** under the sign-in providers or authentication settings, then save. The first ticket saved in cloud mode creates an anonymous Auth user. The demo OTP screen is independent of Supabase Auth.
3. In SQL Editor, open a new query. Paste the entire contents of [supabase/schema.sql](supabase/schema.sql), then choose Run. This creates public.jatra_tickets, the primary key, foreign key, grants and row-level security policies. On a new project you can copy the SQL with PowerShell.

```powershell
Get-Content -Raw .\supabase\schema.sql | Set-Clipboard
```

4. Verify that the Data API is enabled and that public.jatra_tickets is available to it. Copy the project URL and the **publishable** key from Connect or Settings → API Keys.
5. From the folder containing package.json, run this PowerShell block for the first setup. It writes only the two public values.

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Fill the two values in the file, save, and close the editor. On macOS or Linux use `cp .env.example .env.local`, then edit it. Never put a database password, Supabase secret or service_role key in a NEXT_PUBLIC variable.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

6. Restart with `npm run dev` or rebuild with `npm run build` and run `npm start`. Create a fresh demo ticket. Check Table Editor → jatra_tickets for its PNR and refresh My trips. Existing browser-only tickets are not uploaded retroactively.
7. Open a separate private session. Its history should be empty. Supabase anonymous Auth users get the authenticated database role. The SELECT and INSERT policies require the signed-in user's ID to match owner_id. The unauthenticated anon role has no table access. There are no client update or delete grants.

A guest account belongs to its browser session. Clearing site data loses access to it. Cloud errors leave local history available if the browser permits storage. Keep the demo private if you use guest sign-ins. Review Supabase rate limits, anti-abuse controls, data retention and account recovery before opening it to the public. A real booking service also needs server-authoritative fares, shared inventory, verified payment callbacks, secure ticket validation and an approved identity service.

Official documentation includes [Next.js setup](https://supabase.com/docs/guides/getting-started/quickstarts/nextjs), [guest authentication](https://supabase.com/docs/guides/auth/auth-anonymous), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

## 4. Push to GitHub

Create an empty repository at [github.com/new](https://github.com/new). Name it jatra and use Private if desired. Leave README, .gitignore and license unchecked. Copy its HTTPS URL. Run these commands inside the extracted jatra folder.

```powershell
git init -b main
git check-ignore .env.local node_modules .next
git add .
git status --short
```

Check the staged files. Only .env.example should be staged among environment files. If Git needs an identity, use your chosen account details when prompted in these optional commands.

```powershell
git config user.name (Read-Host "Git author name")
git config user.email (Read-Host "Git author email")
```

```powershell
git commit -m "Build JATRA travel booking demo"
git remote add origin (Read-Host "Paste the empty GitHub repository HTTPS URL")
git remote -v
git push -u origin main
```

On macOS or Linux, after committing, use the following equivalent remote and push commands.

```bash
read -r -p "GitHub HTTPS URL: " repo
git remote add origin "$repo"
git push -u origin main
```

Authenticate with GitHub when prompted. See the [GitHub guide](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github).

## 5. Deploy on Vercel

1. Visit [vercel.com/new](https://vercel.com/new) and connect GitHub. Allow access to the jatra repository and select Import.
2. Choose Next.js, the repository root containing package.json, node 24.x, and main as the production branch. Use the default Next.js output directory and install settings. The build is `npm run build`.
3. For browser-only history, leave the variables blank. For cloud history, add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY with the same values from .env.local. Choose Production and optionally Preview. Use separate test data for shared preview environments.
4. Click Deploy and check the build logs. Open the production URL and test all three modes, Khulna → Dhaka, the seat view, demo checkout, QR download, and reopening My trips. Check the Supabase table if cloud history is enabled.
5. After changing variables, choose Deployments → the latest deployment → Redeploy. Public values are bundled during the build. An existing deployment keeps the previous values.
6. For future edits, run the following from the repo root.

```bash
npm run typecheck
npm test
npm run build
git add .
git status --short
git commit -m "Update JATRA"
git push origin main
```

Check that the new production deployment uses the latest commit. See [Vercel Git deployments](https://vercel.com/docs/git) and [environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables).

## Implementation notes

- The catalogue and fare matrix are in lib/catalog.ts. Schedules, non-matrix prices, VAT and extras are sample data. The Khulna air option uses Jashore as its airport. The app uses UTC+06:00 throughout.
- lib/seats.ts provides a deterministic seat map per service and date. lib/booking.ts handles validation, fees, the hold, OTP, checkout and refund estimates. lib/history.ts manages browser and optional Supabase storage.
- components/scene/Cabin.tsx dynamically loads the renderer and scroll controller on the client. The GPU renderer uses React Three Fiber, Drei, shared Three.js geometry, a scene camera and optional postprocessing. The same buffers feed a lower-resolution software rasterizer without WebGL. Depth of field requires a compatible GPU. Reduced motion disables the scroll tour and animated scenery, and switches views directly.
- The three vehicles are procedural concept models, not surveyed replicas of specific operators. Window and camera locations use the same row data. There are no downloaded models or external HDR environments. Fonts are served from the installed packages.
- The automated suite in tests/jatra.test.ts checks catalogue consistency, booking limits, simulated checkout, expiry, price calculations, camera position, window clearance and look-around limits.
