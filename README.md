# Dubai Municipality – Water Infrastructure Intelligence (PoC)

Frontend-only proof of concept, powered by the Astrikos platform. Scope: Sewage Management and Irrigation (TSE).
All data is simulated and labelled "Simulated data for demonstration". The platform is advisory only: crews and operators make changes in SCADA.

## Run
- **Standalone:** open `dist/index.html` in a browser (single self-contained file, works offline).
- **Dev:** `npm install` then `npm run dev`.
- **Rebuild the standalone file:** `npm run build`.

## Login (hardcoded for the PoC only)
`admin` / `Astrikos2026`

## Where things live
- `src/theme.css`, `src/additions.css` – Astrikos UI theme v2.0 tokens (dark and light) and product patterns.
- `src/lib/kpis.ts` – one config object per KPI (`normal`, `critical`, `dir`), live values, forecast, advisory templates.
- `src/data/` – simulated assets, advisories, work orders and audit seed.
- `src/lib/twin.ts`, `src/lib/tse.ts` – hydraulic twin and TSE zone models.
- `src/components/` – shell, KPI card and drawer, attention strip, map, advisory drawer, AI chat, Document Studio.
- `src/pages/` – the seven pages.

## AI Advisory Centre (six use cases)

On the Navigation Hub, below the map, the use-case strip opens one shared seven-section view
(observation, prediction, root cause, impact with map, intervention, benefit, approval and verification).

| # | Use case | Advisory | Model |
|---|----------|----------|-------|
| 1 | Plant-to-irrigation balancing | ADV-3040 (rebuilt from the model) | `src/lib/tse.ts`, `src/lib/balance.ts` |
| 2 | Sewer blockage | ADV-3002 | Hydraulic twin segments (`src/lib/twin.ts`) |
| 3 | Pump failure | ADV-3003 | Equipment table (`src/data/sim.ts`) |
| 4 | STP and energy optimisation | ADV-3005 | `src/lib/usecases.ts` |
| 5 | Weather-adjusted irrigation | ADV-3041 | FAO-56 Penman–Monteith ET₀ (`et0()` in `src/lib/usecases.ts`) |
| 6 | TSE pressure anomaly | ADV-3042 | Zone pressure grid (`pressureGrid()`) |

All six are ordinary advisories in the shared store, so Accept, Assign, Escalate, Reject and Verify update the tracker,
audit log, Attention required, KPIs, map colours and the chat together.

The **STP TSE output slider** (store `stpOutput`, default 70 % of nominal so the demo opens on a visible problem) drives the zone supply model. It is available in
use case 1 and on the TSE page. It changes zone shortfalls, the TSE coverage KPIs on both pages, Attention required and the
irrigation stations on the Hub map. Approving ADV-3040 puts the combined plan into effect: (a) reallocate TSE between zones, (b) shift non-critical irrigation windows (the ADV-3007 schedule change), (c) a capped potable top-up for the highest-priority zones. All three are computed from the same zone model in `src/lib/tse.ts`, and the advisory text is generated from those numbers in `src/lib/balance.ts`.

Counts: every count (AI Advisory badge, sidebar, Hub tab) means *awaiting decision* (open and not yet accepted). The badge covers all pages and sectors; the sidebar and Hub tab cover that page and the selected sector. Severity is one scale: S1 Critical, S2 High, S3 Medium.

### Media slots
Each use case looks for `assets/uc-<name>.jpg` and `assets/uc-<name>.mp4` next to `index.html` (source: `public/assets/`,
see the README there). If a file exists it is shown over the built-in animation, otherwise the inline SVG animation is shown.

## Real map (Leaflet)

The Navigation Hub map and the use-case Impact maps use one component (`src/components/MapPanel.tsx` + `src/components/RealMap.tsx`).

- **Base layers** (switcher, top-right): Satellite (Esri World Imagery with place names, default), Terrain (Esri World Topo), Street (OpenStreetMap) and Dark (CARTO). Each provider's attribution shows in the corner.
- **Still map:** dragging, scroll-wheel, double-click, touch and keyboard zoom are off. Zoom with + and −. Zoom 10–16, bounds locked to the Dubai region.
- **Coordinates:** all in `src/data/geo.ts` (approximate, illustrative, simulated). Sewer and TSE connection lines are defined there too.
- **Markers:** same shapes and status colours, white outline for imagery, dashed ring for AI-predicted risk, clusters at low zoom (colour = worst status inside).
- **Offline fallback:** if tiles cannot load, the original schematic map is shown with "Offline: showing schematic map." and a Retry link.
- **Street View (optional):** set `VITE_GOOGLE_MAPS_KEY` in `.env.local` (see `.env.example`) to show a Street View button in the asset panel. Without it the button is hidden. Vite inlines env values into the build, so build without the key if you share `dist/index.html`.
- Tiles need internet. Serve the app over http (`npm run dev` or `npm run preview`); some providers, such as OpenStreetMap, refuse requests from `file://` pages that send no referrer, in which case the schematic fallback appears.

## Role views ("View as")

Every role reads the same shared state; only the view and the permissions differ. Scope rules live in `src/lib/scope.ts`.

| Role | Sees | Lands on | Ordering |
|------|------|----------|----------|
| Operator (L1) | Whole network (66 of 66 assets, all pages, all advisories). Their own cluster, Al Quoz and Business Bay, is highlighted on the map and their alarms and advisories are listed first | Navigation Hub | Own cluster first, then newest first |
| Supervisor (L2) | All stations in the shift area, sewage and irrigation (63 of 66; plants excluded) | Governance (approvals queue) | Waiting for L2 first |
| Plant Manager (L3) | Whole network (66 of 66) with cost and impact shown | Navigation Hub | Waiting for L3 first, then cost |
| Director (L4) | Whole network, summary: Attention required shows Critical items and outcomes only | Executive & Energy | Waiting for L4, outcomes and savings first |

- Switching role resets to that role's landing page, shows a toast ("Now viewing as Operator (L1): 2 stations, 5 open advisories") and writes a "Switched view" line to the audit trail. Every action is logged with the acting role.
- Counts (AI Advisory badge, sidebar, Hub tab, fault queue, map title) all mean "awaiting decision" within the role's scope and show "n of total" when scoped.
- Accept and Accept and assign crew appear only for advisories at or below the role's level. Above that, only "Escalate to [next role]" and a lock with "Needs L3" show. Governance and Executive are read-only for the Operator. The Director sees every approval button.
- The Operator's approval authority is unchanged: Accept and Accept and assign crew only for L1 items; everything above shows "Escalate to Supervisor (L2)" and a lock. Approval pop-ups interrupt the Operator only for items in their own cluster.

## Approval pop-ups

`src/components/ApprovalPopup.tsx`. An advisory pops up for the role that must decide now: the higher of its minimum approval level and the level it was escalated to (`approverOf` in `src/store.ts`), inside that role's scope. The Director is interrupted only for Critical and L4 items. Escalation moves it to the next role up.

- One window at a time, with a stacked queue ("N approvals waiting", most severe first). Critical items open as a centred modal, the rest as a corner card. Both can be minimised to a pill.
- It opens when you enter the console as that role, when you switch "View as", and when a new or escalated item arrives.
- Buttons reuse the console's `ActionBar`, so permissions are identical. Plus Remind me later (10 minutes) and View full analysis (use-case view when the advisory has one).
- Decisions go through the same `act()` as the full views, so the tracker, audit log, counts, KPIs, map and Attention required all update.

## AI reasoning panel

Every use-case detail view opens with "How the AI reached this advisory" (`src/components/AiReasoning.tsx`, data in `src/lib/aimeta.ts`): the model and its live inputs, its verified track record, how the confidence is built, the options the AI compared (with the one recommended), a what-if control and the guardrails. The Hub strip shows the overall verified precision. All figures come from the same advisory record and models as the rest of the console.
