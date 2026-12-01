# Open Creche Network (demo portal)

Concept prototype of the **Open Creche Network**: one portal where States publish where creches are needed, NGOs run them,
CSR funders pay for them, listed audit agencies check them, and the Ministry sets common rules. The portal records and supports;
it never receives or holds money. All data in it is made up.

## Users and screens

| User | Main screens |
| --- | --- |
| Public and parents (no login) | Public page, grievance with a mobile code, tracking by acknowledgement number |
| Ministry Administrator | Compliance queue, guidelines, rate card, matching rules, creche presets, audit agency list, users, national dashboard, record of changes |
| State Government | Hotspots and needs, distance limits, NGO requests, agreement signing, start confirmation, reports, payment disputes, grievances, action steps, Tier moves, moving creches |
| NGO | Sign-up, registration, onboarding, open needs, funding requests, choices, agreements, creches, payments, reports, fix plans, closing, Tier and score |
| Creche worker (one login for each NGO) | Daily record and monthly measurements, in the local language of the State |
| CSR Funder | Sign-up and onboarding, "ask the system" filters, funding basket, choices, agreements, payments, report builder and CSR download, impact and credit |
| Audit Agency | Sign-up, declaration of no personal interest, quarterly audits, second audits, payment matching, final report |

The flow runs end to end: need, choice, acceptance within 5 days, agreement with three signatures, payments in parts
(30%, 40%, 25% and 5% held), daily records, reports, quarterly audit, closing and renewal. Time limits, reminders, expiry and
late flags follow the demo date.

## Run locally

```bash
npm install
npm run dev        # API on :4001, web on http://localhost:5174
```

Production-style run (single port):

```bash
npm run build
npm start          # http://localhost:4001
```

Check types: `npm run typecheck`.

## Trying it

- The sign-in page has one-click **demo accounts** for every user type. The State of Jharkhand account shows the first-login password change.
- **Ministry → Records and demo** moves the demo date forward (to see reminders and deadlines) and resets the sample data.
- Languages: English, Hindi, Odia, Marathi, Bengali and Tamil.

## Layout

```
shared/    types, fixed lists, time limits and form definitions (frs.ts), places (geo.ts)
server/    Express API: store.ts (data), rules.ts (matching, scores, deadlines), view.ts (who sees what), actions/, seed.ts
src/       React screens and components
api/       Vercel serverless entry (same Express app)
```

The API has one filtered read (`GET /api/state`), a public read (`GET /api/public`), sign-in (`POST /api/login`) and named
actions (`POST /api/act/:name`). Matching uses fixed rules and shows its reasons; no AI decides where money goes.

Stack: React 18, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Highcharts, Leaflet, Express 5 (run with `tsx`).

## What is simulated

- **Do not enter real personal details.** Sign-in is for demonstration only: the API trusts the account id sent by the browser. A live portal needs proper sessions and server-side security.
- One-time codes are shown on screen. Digital signatures, emails, text messages, virus scans, identity checks, government record checks and bank checks are not connected.
- Only the name of an uploaded file is kept.
- Offline use is basic and not yet tested on low-cost phones.
- Data is held in memory. It returns to the sample data when the server restarts, and on the hosted demo it can reset or differ between visits.
- Translations cover navigation, sign-in, the public grievance page and the creche worker screens; other text stays in English. They need review by native speakers.

## Also covered

- **Organisation users:** the signing person adds users with Programme, Finance or View only access; only the signing person signs. The Ministry edits Ministry and State users.
- **Bank account changes** wait for a Ministry check with a (simulated) test transfer; the old account stays in use until then.
- **Checked experience:** creches run that are not yet checked, and capacity not yet confirmed at an audit, count half in matching.
- **Score and Tier:** the last four quarters carry 40, 30, 20 and 10%; Tier moves follow the quarterly rules.
- **Funding that stops midway:** dues are recorded and stay payable, and the creches reopen to other funders.
- **Restricted data** (documents, money figures, contacts, bank details) is sent only when opened, and each view is shown to the party concerned.
- **Weak connectivity:** on the built site the creche worker's screen opens from the last copy and entries wait on the phone until the network returns.

## Choices made where the FRS leaves room

- A quarter without any proof is left out of the score and its weight is shared among the others.
- Views are recorded when details or a connection record are opened; the income ranges shown in matching are not recorded.
- No contingency fund (to be confirmed).

## Not built yet

- A removed NGO applying again after 12 months.

## Next steps

1. A database behind the same API, with real sign-in, sessions and a permanent record of every change.
2. Connect one-time codes, digital signature, email, text messages, file storage and government data links.
3. Review translations and extend them to every screen.

Partner logos (`public/partners/`) show only if files exist; add them only with written permission.
