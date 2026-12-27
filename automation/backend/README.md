# Backend automation (API tests)

Drives the **real backend** from the outside, over HTTP, with **Cypress** (`cy.request`, no browser
page): the Express app, the routes, the middleware, Mongoose and the models all run for real, on an
**in-memory MongoDB** (`mongodb-memory-server`). No `.env`, Atlas, Gemini or Gmail is needed.

This is different from `backend/__tests__` (unit tests with the database layer mocked) and from
[`../web`](../web/README.md) (a browser, with the backend mocked): here a register -> confirm -> login ->
save trip -> check in -> ranking flow goes through every layer of the API.

## How it works

`scripts/run.mjs` starts the backend on `http://localhost:5175`, runs Cypress against it and stops
everything. Two things are not real, because they leave the machine, and are answered by the stubs in
[`stubs/`](stubs): the e-mail sender, the AI (Gemini), the place / route lookup (HERE), the weather provider (Open-Meteo) and the exchange-rate provider (ExchangeRate-API). A module loader
hook (`scripts/hooks.mjs`) swaps just those four files; nothing else of `backend/src` is replaced.

A spec steers the stubs and does what a user cannot through test-only endpoints mounted in front of the
backend under `/__test` (`scripts/control.mjs`; they do not exist in the backend itself): create an account
or an administrator straight in the database, read what was stored (the e-mailed code), forge a token,
set the AI answer, switch the rate limits on, take the database away.

| Spec | Covers |
|---|---|
| `auth.cy.ts` | health, sign-up + e-mail code, login rules (unverified / suspended / deleted), password reset, tokens and their refresh |
| `trips.cy.ts` | save / list / detail / delete a trip, ownership between users, check-in distance, points awarded once, rankings |
| `content.cy.ts` | public content, reports, profile, account delete, image upload and download |
| `ai-geo.cy.ts` | chat with the assistant, trip generation, province / route lookup |
| `admin.cy.ts` | 401 / 403 / 200 per admin route, users (create, suspend, bulk, edit), trips, challenges, announcements, videos, settings, logs, moderation, showcase |
| `trip-split.cy.ts` | group expense splitting (TRIP-003) on the real database: equal and custom split (rounding), balances and debts, mark paid / partial / undo, history, who may edit or settle, outsiders get 404, admin view / remove / void / stats |
| `trip-currency.cy.ts` | multi-currency and the converter (TRIP-006) on the real database with the rate provider stubbed (`stubs/currencyProvider.js`, steered through `external.currency`: `rates`, `updatedAt`, `error`): no hard-coded rate, cross rates, rounding to the smallest unit, one provider call for many requests, provider failures (503 / 502 codes), the rate saved with each expense never changing afterwards (also when edited), reports and AI budget shown in another currency, trip currency roles, admin overview and cache clearing |
| `trip-weather.cy.ts` | trip weather forecast (TRIP-005) on the real database with the weather provider stubbed (`stubs/weatherProvider.js`, steered through `external.weather`: `rainy`, `code`, `days`, `error`): forecast per day, the real forecast range, `beyond_range` / `past` days without invented weather, warnings, cache (one provider call), provider failures (503 / 502 codes), AI suggestion is only a proposal with a reason (nothing saved until applied; 409 and no AI call for a day without forecast), roles (view-only 403, stranger 404), admin overview and cache clearing |
| `trip-packing.cy.ts` | packing list and travel checklist (TRIP-004) on the real database: create (idempotent), add / edit / delete an item, duplicate and validation errors, mark / unmark and progress, own categories (limit 10, items move to "other"), AI suggestions on the stubbed AI (prompt content, regenerate keeps manual and packed items, invalid answers save nothing), a personal list per person (owner, edit and view members; strangers get 404), admin sees counts only |
| `travel-assistant.cy.ts` | Live Travel Copilot (AI-008) on the real database with the AI stubbed (`external.ai` / `aiQueue`; what the AI was given is read back through `prompts()` and `chats()`): create / list / open / rename / delete a conversation, the trip outline for the pickers, the answer checked against the trip (real references kept, invented ones dropped, `grounded`, assumptions kept apart, plain text marked `structured: false`), the system instruction holding only this trip, history and JSON mode, message / day / reference validation, provider failures (502 `AI_ERROR` / `AI_NO_ANSWER` / `AI_INVALID_RESPONSE`, nothing saved, retry works, no quota used), isolation (strangers, other members and admins get 404, `TRIP_ACCESS_LOST` after a member is removed, deleted trip), admin counts without any content, settings (validation, log entry), hourly quota 429, switch off 503, the `chatAi` permission |
| `disruption.cy.ts` | travel disruption recovery (AI-009) on the real database with the AI stubbed: report and its validation, impact analysis (invented places dropped), only applicable scenarios with previews, apply / undo only with `confirm: true`, history, stale options (`ITINERARY_CHANGED`), isolation from strangers and admins, admin totals without content, hourly quota and switch off |
| `foodIntelligence.cy.ts` | food and menu intelligence (AI-010) on the real database and file storage with the AI stubbed: upload and analysis, missing / non-image / unreadable photo, guessed ingredients never shown as printed, private photo, preferences and incompatibilities, questions, saved dishes, admin totals, hourly quota and switch off |
| `landmark.cy.ts` | landmark recognition (AI-014) on the real database and file storage with the AI stubbed and Wikipedia off: upload, several candidates, unknown landmark, only sourced facts, private photo, questions, history, saved collection, revoking a source, hourly quota, switch off, admin counts |
| `cultural.cy.ts` | cultural guide (AI-012) with the AI stubbed: source attribution, no "law" without an official source, saved guides, private history, revoking a source, switch off |
| `languageCoach.cy.ts` | language coach (AI-013) with the AI stubbed: start, answer, complete, review, privacy, progress, admin scenarios and switch off |
| `accessibility.cy.ts` | accessibility assistant (AI-011) with the AI stubbed and map data off: private preferences, facts from verified sources only, unknown places, comparison, switch off, admin counts |
| `errors.cy.ts` | error format, CORS, the database going down |
| `limits.cy.ts` | the 429 rate limit of the sign-in routes |
| `activityNotifications.cy.ts` | community activity notifications (COMMUNITY-010): like, comment, reply, mention, follow, save and comment like on the real database; no self-notification, no duplicates, paging, read / unread, ownership, per-kind switches, cleanup when a comment is removed |
| `notifications.cy.ts` | schedule reminders (NOTIFICATION-001): the scheduler run at fixed moments through `POST /__test/reminders/run`, time zones, no duplicates, settings on / off, read / unread / delete, ownership |

## Run

```powershell
cd automation\backend
npm install          # once; also run `yarn install` in ..\..\backend: it is the app under test
npm test             # every spec headless + the coverage of backend/src (gate: see .c8rc.json)
npm run test:run     # the same without the coverage report
npm run test:open    # the Cypress window; the backend stays up while it is open
npm run typecheck
```

The first run downloads a MongoDB binary (~100 MB, cached afterwards). To use a MongoDB that is already
running instead, set `MONGO_URI` (everything goes to the database `aloca_automation`, dropped at the end):

```powershell
$env:MONGO_URI = "mongodb://127.0.0.1:27017"; npm test
```

## Write a test

```ts
import {get, saveTrip, signIn} from '../support/api';

it('lists my trips', () => {
  signIn().then(({token}) => {            // an account, signed in through the API
    saveTrip(token, 'Hue');               // a trip with one challenge
    get('/trip-plan/get-trip', token).then(res => {
      expect(res.body.dataTrip).to.have.length(1);
    });
  });
});
```

Helpers (`cypress/support/api.ts`, all return a Cypress chain): `get` / `post` / `patch` / `put` / `del` /
`call`, `makeUser`, `signIn`, `signInAdmin`, `stored` (the document in the database), `update`, `forge` (a
signed token), `external` / `prompts` / `chats` (the stubs), `saveTrip`, `PLACE`, `NEAR` / `FAR`. Rate limits are off
(`NODE_ENV=test`) except in `limits.cy.ts`. The stubs are reset before every test.
