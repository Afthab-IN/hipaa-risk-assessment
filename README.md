# HIPAA Security Risk Assessment

A guided wizard that walks a small healthcare IT team through the HIPAA security risk analysis and writes the signed report.

**Live demo:** https://hipaa-risk-assessment.vercel.app

![The overview: Start here panel, progress through the eight steps and the risk heat map](docs/screenshots/overview.png)

Cedarline Health is a fictional outpatient group: 9 clinics across North Carolina, South Carolina, Tennessee and Virginia, a remote revenue-cycle team and 162 staff. Its EHR is the fictional ChartWell EHR. This tool is where its IT team does the yearly security risk assessment, from scope to signatures. Last year's signed assessment is loaded so this year's can be compared with it. All people, vendors, systems and figures are invented, and nothing here is real patient data.

Not legal advice. This is a demonstration of the process; it does not certify HIPAA compliance.

## The problem

The HIPAA Security Rule requires every covered entity and business associate to run "an accurate and thorough assessment of the potential risks and vulnerabilities" to the electronic protected health information (ePHI) it holds, 45 CFR 164.308(a)(1)(ii)(A), and then to reduce those risks to a reasonable and appropriate level, 164.308(a)(1)(ii)(B). A missing or incomplete risk analysis is one of the most common findings in HHS enforcement actions.

At a clinic group the size of Cedarline, the analysis usually lives in a spreadsheet someone inherited. Scope drifts from year to year, ratings have no rationale, nobody can say which risks went up, and the treatment plan has no owners or dates. The result is a document that exists but does not stand up when an auditor asks how a rating was reached.

## What it does

![Rating likelihood and impact: the NIST tables derive the level as you answer](docs/screenshots/likelihood-and-impact.png)

- **Eight steps with progress, validation and resume.** Scope, asset inventory, threats and vulnerabilities, current controls, likelihood and impact, risk determination, treatment plan, report and sign-off. Every step lists exactly what is missing, each item links to the record that needs it, and the assessment reopens at the step you left. Saves happen as you type.
- **Scope.** Locations, the systems that create, receive, maintain or transmit ePHI, and the data flows between them. Unencrypted flows and vendors without a business associate agreement are flagged.
- **Asset inventory** tied to the scoped systems, with record counts, owners and criticality.
- **Threats and vulnerabilities library** in the NIST SP 800-30 Rev. 1 taxonomy: 10 threat sources (adversarial, accidental, structural, environmental), 15 threat events and 20 vulnerabilities and predisposing conditions. A risk scenario pairs a threat event and source with a vulnerability and the assets it touches.
- **Current controls.** 28 controls, each mapped to the Security Rule specifications it supports. A coverage table shows all 30 standards and implementation specifications, and an addressable specification that is not fully implemented needs the documented decision 164.306(d)(3) asks for.
- **Likelihood and impact.** For each scenario: likelihood of initiation (or occurrence, for non-adversarial sources), likelihood of adverse impact given current controls, and impact on confidentiality, integrity and availability. Overall likelihood comes from NIST Table G-5, impact is the highest of C, I and A, and the level of risk comes from Table I-2. A rationale is required for High and Very high.
- **Risk determination.** Choose the NIST matrix or a likelihood x impact score band method, set the treatment threshold and record leadership's risk tolerance. The risk register has a clickable heat map and a CSV export.
- **Year over year.** Every pair is matched to last year's assessment by threat event and vulnerability, so you can see what went up, went down, is new or is no longer assessed. Each year is scored with its own method.
- **Treatment plan.** Every risk at or above the threshold needs a decision: mitigate, transfer, avoid or accept. Mitigation needs a plan, an owner and a due date (with a suggested date by level), plus status, milestones and a target level. Accepting needs a justification and the leader who accepted it, and Cedarline's policy forbids accepting a Very high risk. Overdue, due-soon, blocked and carried-over items are counted and filterable.
- **Report and sign-off.** A multi-page report built from the data: executive summary, scope, methodology, asset inventory, ranked findings, heat map, change since last year, Security Rule coverage, treatment plan and sign-off. It prints cleanly (or saves as PDF), carries a DRAFT mark until final, and lists what is still open. The security official and an executive sponsor sign; editing a signed draft removes the signatures. Finalizing makes the assessment read-only.
- **Next year.** Start next year's assessment from a final one: scope, assets, scenarios and controls carry forward for review, ratings start blank, and open treatment items move across with a note of where they came from.
- **Exports.** Risk register CSV, treatment plan CSV, the full record as JSON, and print.
- **Start here.** A first-visit panel explains the tool in plain language for someone who has never done a risk analysis. It can be hidden, and "Reset demo data" in the header restores everything.

![The treatment plan: decisions, owners, dates, overdue and carried items](docs/screenshots/treatment-plan.png)

## How it works

```mermaid
flowchart LR
  UI[React pages and wizard steps] -->|edit| Store[Store: edit and run]
  Store -->|transaction| Repo[Repository]
  Repo -->|applyEdit, sign, finalize| Domain[Pure domain: risk, validation, compare, treatment, report]
  Repo --> DB[(IndexedDB via Dexie)]
  DB -->|liveQuery| Store
  Domain -->|validateAll, buildReport| UI
```

The domain layer in `src/domain` is plain TypeScript with no React and no storage. The UI calls `edit(id, fn)`, the repository applies the change inside an IndexedDB transaction through the domain's `applyEdit` (which refuses to touch a final assessment and drops signatures when content changes), and `liveQuery` pushes the new state back to every open tab. Validation, comparison and the report are recomputed from the stored assessment on each render; nothing derived is stored.

### The rules

- **Overall likelihood** is NIST SP 800-30 Rev. 1 Table G-5: likelihood of initiation or occurrence by likelihood of adverse impact.
- **Impact** is the high-water mark across confidentiality, integrity and availability. A dimension can be marked as not affected; at least one must be rated.
- **Level of risk, NIST method** is Table I-2: overall likelihood by impact. It is asymmetric on purpose: a very likely event with very low impact stays Very low.
- **Level of risk, score bands** multiplies likelihood and impact into 1 to 25: 1 to 3 Very low, 4 to 6 Low, 7 to 12 Moderate, 13 to 19 High, 20 to 25 Very high.
- **Ranking** is by level, then score, then impact.
- **Threshold.** Risks at or above the threshold (Moderate in the demo) need a treatment decision.
- **Timing.** A mitigation is overdue the day after its due date, due soon within 14 days, done when every milestone is ticked. Suggested due dates are 30 days for Very high, 60 for High, 120 for Moderate.
- **Sign-off** opens when steps one to seven are complete. Finalizing needs both signatures.

### Project layout

```
src/domain      pure logic: risk scoring, validation, comparison, treatment, report model, CSV, lifecycle
src/data        Dexie database, repository and the seeded demo assessments
src/app         store: IndexedDB subscription, edits, notices
src/pages       overview, assessments list, library, and the wizard steps
src/report      the printable report document
src/ui          shell, form kit, matrix chart
e2e             Playwright smoke tests and the screenshot script
```

## Framework mapping

| Requirement or guidance                         | Where it shows up                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| 45 CFR 164.308(a)(1)(ii)(A) risk analysis       | Steps 1 to 6: scope, assets, threats, controls, ratings and levels                   |
| 45 CFR 164.308(a)(1)(ii)(B) risk management     | Step 7: decisions, owners, dates, milestones, target levels                          |
| 45 CFR 164.306(d)(3) addressable specifications | Documented decision for each addressable spec not fully implemented                  |
| 45 CFR 164.316(b) documentation and retention   | The signed, final report and JSON record                                             |
| NIST SP 800-30 Rev. 1                           | Threat sources, events, vulnerabilities, predisposing conditions, Tables G-5 and I-2 |
| NIST SP 800-66 Rev. 2 (2024)                    | The overall process and the mapping of controls to Security Rule specifications      |
| HHS OCR Guidance on Risk Analysis (2010)        | Scope covering all ePHI, documented rationale, periodic review                       |

![The report: cover, contents and executive summary](docs/screenshots/report.png)

## Run it locally

Requires Node 22 and pnpm.

```bash
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 pnpm install
pnpm dev            # http://localhost:5401
```

Other scripts:

```bash
pnpm build          # typecheck and production build into dist/
pnpm preview        # serve dist/ on port 5401 with the production security headers
pnpm lint           # ESLint, zero warnings allowed
pnpm typecheck      # TypeScript strict mode
pnpm test           # Vitest unit and repository tests
pnpm test:e2e       # Playwright smoke tests against the production build (uses installed Google Chrome)
pnpm screenshots    # regenerate docs/screenshots at 1440x900
```

Things to try:

1. Open the treatment plan. Two items block it: a risk with no decision and one with no owner. Click each message to jump to the record and fix it.
2. Go to Report and sign-off, sign as the security official and as the executive sponsor, and finalize. The DRAFT mark goes and every step becomes read-only.
3. Change a likelihood on any scenario and watch Table G-5 and Table I-2 work out the level as you click.
4. On Risk determination, switch to score bands and see which risks change level. Then open "Change since 2025".
5. Press Print or save as PDF on the report step.
6. On All assessments, start next year's assessment from the final one and see what carries forward.

## Tests

- **Unit and repository tests (Vitest), `src/**/*.test.ts`: 98 tests in 8 files.**
  - `risk` (15): Table G-5 and Table I-2 cell by cell, both grids monotonic, the NIST matrix's asymmetry, score band edges for every product from 1 to 25, rejection of out-of-range scores, high-water impact, ranking and heat map counts.
  - `validation` (24): completeness rules for every step, impossible dates, unencrypted flows and missing BAAs as warnings, orphaned assets, duplicate pairs, control evidence, addressable decisions under 164.306(d)(3), rationale for High and above, treatment decisions only above the threshold, the ban on accepting Very high, sign-off gating, and progress never reaching 100% while anything is open.
  - `treatment` (13): overdue and due-soon math including the due date itself, the 14-day edge, a daylight saving change and a leap day; status transitions with milestones, completion dates and blocked reasons; suggested dates; the plan summary.
  - `compare` (6): pairs matched by content not id, each change class, level counts and the High-or-above delta, each year scored with its own method, sort order.
  - `report` (12): every section in order, the comparison section left out for a first assessment, executive summary sentences, ranked findings, heat map, treatment rows with timing and acceptance, methodology and references, coverage, draft open items.
  - `lifecycle` (13): signing, finalizing, reopening, read-only final, signatures dropped on content change and kept when only the step moved, no mutation, carry forward to next year, CSV escaping and the formula-injection guard, date helpers.
  - `data/seed` (7), `data/repo` (8): the seed is deterministic and consistent, last year passes every check, this year has exactly the planted gaps; the repository against an in-memory IndexedDB: seeding once when two tabs race, resume from a fresh connection, two tabs saving at once, refusals, the full sign-off and carry-forward path, reset.
- **End-to-end (Playwright), `e2e/smoke.spec.ts`: 9 tests** against the production build, served with the same security headers as production: the Start here panel, rating a scenario and switching methods, closing both treatment gaps then signing and finalizing, the year-over-year view, the print report rendering all ten sections under print media, deleting a draft then carrying forward and resetting, two tabs in sync, phone width (375 px) on every page with the menu, and a pass through every page asserting the CSP and other headers with no console errors or CSP violations.

## Security notes

- **No data leaves the browser.** No backend, no analytics, no third-party requests, no cookies. Data lives in this browser's IndexedDB; "Reset demo data" or clearing site data removes it.
- **Strict headers** (see `vercel.json`):
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; ... object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'`. No inline scripts or styles and no `unsafe-eval`. The build never inlines assets as data URIs.
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`
  - `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`
  - `Permissions-Policy` disabling camera, microphone, geolocation, payment, USB and similar features.
- **CSV export guards against formula injection**: cells starting with `=`, `+`, `-`, `@`, tab or carriage return are prefixed so spreadsheet apps treat them as text.
- **Fonts are self-hosted** (Atkinson Hyperlegible Next and Mono via Fontsource). No font CDN.
- **Honest limits.** Signatures are typed names with an attestation box, not identity-verified e-signatures, and anyone with the page can sign. A real deployment would put sign-off behind authentication and keep an audit trail on a server.

## Built by

Built by [Syed Afthab](https://afthab-in.github.io/).

MIT licensed. See [LICENSE](LICENSE).
