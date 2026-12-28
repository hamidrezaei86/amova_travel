# Amova Travel: Claude handoff (1 Dec 2026)

Read this first if you are a Claude session starting on Amova Travel. It carries over everything from the old cloud project (memory, project files, the state of every thread from 1 Dec 2026), so nothing has to be asked again.

**This repo was public until 27 Dec 2026** and is being made private; its history has been read by anyone who looked, so this folder still holds only what is safe to publish. The full private copy (all project memory word for word, business case and financial models, partner sign-up pack with contact details, email previews) is in Hamid's Google Drive, folder **"Amova Travel – Claude handoff (private)"**: https://drive.google.com/drive/folders/1nTpcXHmNkSFKeOK-1_4p07-QubBPLrwl. Read `amova-private-archive.md` there with the Google Drive connector. Never copy its personal or financial details into this repo.

Files in this folder:
- `README.md` (this file): what Amova is, how Hamid wants you to work, where everything lives, status, open items.
- `FIRST-MESSAGE.md`: the message Hamid pastes into the new project.

---

## 1. How Hamid wants Claude to work (standing rules)

1. **Hand off and walk away.** Hamid gives a task and leaves. Do every step yourself. Exhaust every route (Cloudflare API token, Gmail, GitHub, Google Drive/Docs connectors, the Claude browser, his computer if the project can reach it) before asking him. Keep going on everything else, and batch any unavoidable asks into **one** short message. He gets angry at being asked step by step.
2. **Claude handles secrets and API keys itself** (changed 1 Dec 2026), e.g. copying Stripe keys into Cloudflare secrets. **Never show a secret value** in chat, files, commits or memory.
3. Still only Hamid: typing passwords, one-time codes / passkeys, payments and purchases. Bank and tax details at a partner's first payout.
4. Live Stripe changes and other irreversible steps: get his explicit yes on the specific step first.
5. Revise privacy policy and terms whenever the platform changes.
6. Close browser tabs when done. Be direct and concise.
7. "#N" means the row number in column A of the Launch checklist Sheet (see section 3). New work gets added there; update rows as things finish.
8. No "Safar" anywhere: the old name must be gone from everything Hamid can see.

## 2. What Amova Travel is

Mobile-first trip planner by Amova Solutions Inc. (Canada). Turns saved places into day-by-day plans (opening hours, rain-aware days, book-ahead warnings), then guides the trip (navigation, live transit, offline maps). Names over time: Zigzag → Safar → **Amova Travel** (30 Nov 2026). Brand: "Amova" wordmark with small gold "travel"; logo is the **Compass** (gold ring with ticks, gold-and-teal needle, on navy), chosen 1 Dec. Colours navy #0c1633, teal #0b7d70, gold #d9a441. Fonts SF Pro / Inter.

Plans: Free; **Amova Pro** $29.99/yr or **Trip Pass** $6.99 for 30 days; **Amova Business** $175/yr for up to 10 travellers. Stripe (live), Stripe Tax on. Sign-in: Google and Microsoft OAuth. Languages EN, FR, ES, FA, AR. Website-first launch (app stores later). Marketing launch planned 5 Jan 2027.

## 3. Where everything lives

| What | Where |
|---|---|
| Site | https://amovatravel.com (Cloudflare Worker **amova-travel-website**, `wrangler.toml` at the root; Workers Builds deploys it from `main`. The address is a Worker route set in Cloudflare, `amovatravel.com/*`. Staging at /staging/, private link only) |
| App source | `src/app.html` → `python3 build.py staging` (staging only) or `python3 build.py` (staging + live `index.html`) |
| Server | Cloudflare Worker **amova-travel-api** (`server/worker.js`, `server/mcp.js`, `server/emails.js`, `server/partners.js`), URL api.amovatravel.com (also amova-travel-api.hamid-ebb.workers.dev). Workers Builds deploys it from `main`. KV binding `AMOVA` (namespace amova-travel-data). |
| Old worker | **safar-api**: deleted 2 Dec 2026 (Hamid's go). Only amova-travel-api remains. |
| Owner dashboard | /admin.html (Partner codes → KV `cfg:partners`, loaded by the app at /partners, no rebuild) |
| AI connector (MCP) | /mcp on the worker: plan_trip, find_sights, find_hotels, find_tours, find_car_rentals, search, fetch. Works in Claude and ChatGPT. |
| Tests | `cd tests && npm ci && npx playwright test --trace off`; server: `node server/mcp.test.mjs`, `node server/passending.test.mjs` (CI job `server`) |
| Brand files | `brand/` (`make_logo.py` + `render.js` regenerate every icon, splash and og image from one SVG) |
| Email | Resend, domain amovatravel.com verified. Templates in `server/emails.js`. Test sends only to support@amovatravel.com. All @amovatravel.com mail lands in Gmail label **"Amova Travel"** (read approvals there). |
| Launch checklist | claude.ai Sheet https://claude.ai/artifact/RDnLmJ8u7hUZHA554bh3ot (rev 130+). Other docs (Launch and Marketing Plan, Business Case, Google verification pack, legal brief): links in the private archive, "artifacts index" section. |
| Google Cloud | Project ID `safar-515422` (permanent, Google won't rename it). |
| Domain | amovatravel.com at Name.com. Cloudflare zone created but **pending** until nameservers change. |

Notes for code work:
- A privacy hook blocks Bash commands that touch `server/worker.js` (it contains owner emails). Edit it with the Read/Edit tools only.
- The "Workers Builds: safar-api" / `wrangler preview` check on PR branches is a stray, not a real failure; only `main` deploys.
- Commit on `claude/*` branches with PRs. Hamid has approved Claude merging its own PRs once CI passes in some threads; ask if unsure for production-affecting changes.

## 4. Environment the new project needs

- **`CLOUDFLARE_API_TOKEN`** must be re-added as an environment variable in the new project's environment (the old cloud environment had it; the value is not written anywhere here). It is Hamid's "Amova Claude" token. It can manage Workers, secrets and Workers Builds, but **cannot read zone DNS**: Hamid was asked to add **Zone → DNS → Edit** and **Workers Routes → Edit** for amovatravel.com.
- Network hosts the old environment allowed: api.stripe.com, api.cloudflare.com, amovatravel.com, *.amovatravel.com, *.workers.dev.
- Connectors used: Gmail, Google Drive/Docs/Sheets, Stripe, Resend, Cloudflare, GitHub (repo `hamidrezaei86/amova_travel`).
- Cloudflare account id ebb451cce8a1ce4d745b22b6bc7f9898. Worker tag amova-travel-api b20c585952e6493cbdeadf5f80db2c63 (Builds API uses the tag, not the name).
- Worker secrets set on amova-travel-api: RESEND_KEY, STRIPE_WHSEC, TRANSIENT_KEY. **Not set yet**: STRIPE_KEY, VIATOR_KEY, GYG_KEY, LITEAPI_KEY.
- Stripe: live webhook we_1UhlrX2ZaGvtISUkPVXIAaiy → amova-travel-api (6 events), live since 1 Dec 17:12 UTC. Old we_1UhlVU2ZaGvtISUkDGCr64W5 disabled (re-enable to roll back). Old "Safar Pro/Business" payment links deactivated; new Amova links in code.

## 5. Status of every thread on 1 Dec 2026

| Thread | State | Outcome |
|---|---|---|
| Complete the Amova Travel launch / Finish and ship all open launch work | Done | PRs #7, #9–#15, #17 shipped to main via #18. Site, both workers healthy. Hourly Cloudflare cron watch emails support@ on outage. Trip costs (#66) merged but **staging only** until Hamid says publish. Only PR still open: **#8** (API → api.amovatravel.com), merge after the nameserver switch + custom domain. |
| Remove the Safar name everywhere (rename) | Done | Repo renamed to amova_travel; worker amova-travel-api live; app ID com.amova.travel; iOS/widget classes renamed. Left: Microsoft redirect (see open items), retire safar-api later. |
| Connect Stripe payments end to end / Add the Stripe keys to Cloudflare | Done except key | /pay/portal, webhooks (renew, failed, cancel, refund), payment emails, new webhook live. **STRIPE_KEY waits on Hamid's restricted key** (Stripe has no API to create keys). |
| Design and roll out the Amova logo | Done | Compass logo live on site, favicon, emails, app icons. |
| Set up Resend and design email templates | Done | Welcome, purchases, renewal, cancellation, account deleted, Business emails wired. |
| Send Trip Pass ending emails | Done | PR #20 live: daily cron emails passes ending within 3 days, once each. |
| Integrate / Finish hotel, tour and car partners | Done | PR #13 + #21 live: partner codes from dashboard, Ask Amova and MCP recommend hotels/tours/cars with partner links. Earns automatically once codes/keys are set. |
| Set up Amova partner program accounts | Waiting on Hamid | **Discover Cars approved** (aid `amovatravel`, saved to KV). **GetYourGuide** account created, profile steps 2–3 unfinished. Travelpayouts (Trip.com inside it), Viator, Expedia, Awin (Booking.com), LiteAPI blocked by bot checks for automated sign-up. Hamid will sign up himself with "Sign up with Google". Then Claude reads approval emails in Gmail and saves codes (KV `cfg:partners`) and keys (worker secrets). Sign-up pack with all form answers: private archive, `partners/partner-signups.md`. |
| Answer Google's verification email | Waiting on Hamid | PR #19 live (precise privacy wording, `?review=` link unlocking calendar sync for reviewers). Reply to Google drafted in Gmail thread, not sent. Old demo video (youtu.be/qa_p5i2uCW0) shows "Safar", so it must be **re-recorded**. |
| Add Sign in with Apple | Deferred | Needs the $99/yr Apple Developer Program. Hamid: not now (when the iOS app goes to the App Store). Code half there (AUTH_CFG.apple, hidden button). |
| Verify Cloudflare access for new tasks | Done | Token worked for Workers; not for DNS. |

## 6. Open items that need Hamid (one list)

1. **Stripe restricted key** (rk_live): create in the Stripe dashboard and give it to Claude; Claude stores it as STRIPE_KEY on amova-travel-api.
2. **Name.com nameservers** → `jay.ns.cloudflare.com`, `zariyah.ns.cloudflare.com` (needs his Name.com sign-in). Then Claude adds custom domain api.amovatravel.com, checks DNS, merges PR #8.
3. **Cloudflare token permissions**: add Zone DNS Edit + Workers Routes Edit for amovatravel.com (or give a new token).
4. **Partner sign-ups**: Travelpayouts, Viator, Expedia Group, Awin → Booking.com, LiteAPI; finish the GetYourGuide profile (log in via Forgot password). In a desktop-app project Claude can drive his browser and he only clicks Google sign-in and captchas.
5. **Google verification**: check Google Auth Platform → Branding shows "Amova Travel", re-record the ~3-minute demo video (sign in on amovatravel.com, full consent screen, calendar read, Add to calendar, events visible in Google Calendar), upload unlisted to YouTube, then Claude swaps the link into the drafted reply and sends it.
6. **Microsoft Entra**: add redirect `msauth.com.amova.travel://auth` to the app registration; then Claude switches AUTH_CFG.msRedirect and the iOS/Android scheme. Also Microsoft identity re-check (support request 2611300010000370; legal name must match ID).
7. Pick the 90-day marketing budget (#82). Publish trip costs to live when ready (#66).

## 7. Still old by necessity
Google Cloud project ID safar-515422; Microsoft callback scheme msauth.com.amova.safar://auth until item 6 is done.
