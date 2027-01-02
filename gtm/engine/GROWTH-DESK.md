# Recoup Growth desk

The operator starts with a buyer's request, checks the evidence, and picks a service that fits it. The working audience is music rightsholders and music funds worldwide. The primary result is signed services work. Keep software, API usage and personal audiences separate.


[Prepare creative, report signed work and review an operation](GROWTH-OPERATIONS.md) after the first build.

The [private server guide](hosted/README.md) covers owner access from another device, the sources a refresh can read and how to replace a reviewed input package. An installed snapshot and a verified live refresh have separate labels.

## Try the whole path offline

Use Node 24 or later and pnpm from the marketing checkout. Use a new directory for each demo. The executable needs the parent repository for site configuration, research and brand assets.

```sh
cd gtm/engine
pnpm --ignore-workspace install --frozen-lockfile
pnpm gtm --help
pnpm gtm demo --dir runs/demo
pnpm gtm build --dir runs/demo
pnpm test
pnpm build
```

Open `runs/demo/workbench.html` locally. The demo blocks remote refreshes and execution. Select Accounts to see the identified buyer and excluded customer. Studio includes two emails, a phone opener, a printable example and ten campaign concepts. Results traces a fictional campaign to one qualified buyer, a signed $1,250 monthly fee, $15,000 annualized, a $1,250 payment and a $250 refund. Only the $1,000 net belongs in collections. These are training values.

## Operate a private directory

Use `pnpm gtm init --dir runs/work` once. Then `pnpm gtm build --dir runs/work` reads the checked-in research and private files offline. A shared deployment should give each authorized operator a private working directory. The directory must be ignored by Git when inside a checkout. Use mode 0700. Keep every generated file out of public storage, web roots, issue text, build artifacts and logs. A download folder holding review decisions needs the same care. Never paste tokens into a request, the browser or a report.

A workbench is a dated, local snapshot. The freshness check always uses the real clock, even when replaying a prior reporting date. An old snapshot cannot authorize current outreach. Opening it makes no background requests. Clicking an external source or CRM link opens that service. Keep the directory together so local examples, covers and videos resolve. The browser has no provider keys. The engine bundles its local browser modules with esbuild and authorizes the resulting script by digest. No server is required. Build again after changing inputs. A dated replay with `build --as-of YYYY-MM-DD` uses the supplied files. Use archived inputs for a genuine historical run.

| View | Operating question |
|---|---|
| Today | Who has asked for scope, terms or work? Read the latest thread and calendar before acting. |
| Pipeline | Which deal, lead or weekly account lacks a next step? Check related contact and company tasks before adding a duplicate. |
| Inbox | Is the form receipt in Attio? Is the sender a buyer, creator, vendor, test or unresolved? |
| Accounts | Which company, buyer, signal and source make an offer appropriate now? Inspect fit, timing and holds separately. |
| News | Does the original source verify the actor, event and date? Save the checked fact before using it. |
| Studio | Which example, draft, ad or post would help that buyer? Review the exact words, claim, media and destination. |
| Audiences | Who can be included for this particular purpose? Check related brands and existing relationships first. |
| Results | What was signed, what is recurring, what cleared, and what can be traced to a campaign? |
| Sources | What was read, when, and which checks still prevent action? |

## Connect only the sources you need

The CLI accepts environment variables from the operator process. The independent account importer's `.env` is separate. [Variable names](.env.example) contain no credentials. Include [workspace member read access](https://docs.attio.com/rest-api/endpoint-reference/workspace-members/list-workspace-members) for assignment checks. Use the minimum authorized scopes, pin both Attio slugs and verify that their workspace IDs differ. `refresh` requires one or more explicit flags and stages reads before generating the snapshot.

```sh
pnpm gtm refresh --dir runs/work --attio --web
pnpm gtm refresh --dir runs/work --evidence
pnpm gtm refresh --dir runs/work --jobs --press
pnpm gtm refresh --dir runs/work --payments
```

| Flag | Input and behavior |
|---|---|
| `--attio` | `GTM_TEAM_WORKSPACE` and `GTM_TEAM_TOKEN` for companies, people, agency leads, valuation, success, weekly queue, tasks and typed receipts. `GTM_SALES_WORKSPACE` and `GTM_SALES_TOKEN` for target accounts, warm leads, customers, active accounts, tasks and deals. Exclude personal-list members when present. See [Attio](lib/gtm/attio.ts) and [snapshot validation](lib/gtm/snapshots.ts). |
| `--web` | Existing Vercel CLI read access with `GTM_VERCEL_PROJECT_ID` and `GTM_VERCEL_TEAM_ID`. Read the preceding 30 complete UTC days. Verify daily and per-form counts against totals. Keep failure details separate from page counts. A historical rejection alone has no known cause. |
| `--evidence` | Recheck only approved HTTPS URLs from the public music ledger. Renew a dated company fact only on a normalized visible-text match. New wording, different domains, holds and fetch failures need review. Independent role and permission checks remain in force. |
| `--jobs` | `watchlist.json` is an array of mapped Greenhouse boards. Each row includes `domain`, `board`, `employer`, `terms` and `verifiedOn`. Use first publication dates. Recheck the board mapping after 30 days and refresh the jobs within seven days. |
| `--press` | `press-config.json` holds `hosts`, optional `days` and `aliases` with `domain` and `terms`. The [publisher allowlist](lib/gtm/press.ts) restricts network calls. Only a single in-scope match can enter signal review. Carry durable facts into the private signal ledger before an article leaves the rolling window. |
| `--graphed` | Hosted TAM Map team reads require a trusted `https://<app>.graphed.cloud` origin, workspace slug and a scoped TAM read key. The CLI account itself supplies none of these. Research candidates still require independent evidence and identity review. |
| `--payments` | Read only Stripe charges named in `charges.json` and all their refunds with `GTM_STRIPE_READ_TOKEN`. Verify the customer, product, deal and journey before adding an ID. This is a selected register. It cannot establish complete account cash flow. |
| `--insights` | `GTM_META_READ_TOKEN` and `ads.json` containing Graph `version` and `ads`. Each row identifies `account`, ad `id`, `campaign`, `creative`, `from` and `to`. Use closed, non-overlapping dates per ad in the account timezone. For a shared campaign and creative, overlapping ads in the same account and currency form one reporting window. Spend and impressions add together. Clicks require complete counts. Combined reach and frequency remain unknown. Use distinct campaign tags across accounts or currencies. |
| `--posts` | Pinned `GTM_POSTBRIDGE_COMPANY_ID` and `GTM_POSTBRIDGE_READ_TOKEN`. Recheck only local post receipts. Compare the caption and company and require a public result URL for confirmed publication. |

Keep `CRM_IMPORT_EXCLUSIONS_FILE` pointed at the maintained private registry, or put it in `exclusions.json`. See [its format](lib/readCrmImportExclusions.ts). Both CRM reads must be less than 24 hours old. A matching CRM or personal exclusion is a reason to stop or check ownership. A missing task alone says nothing about the last email or calendar event.

### Use the native Graphed kit locally

Use the installed [Graphed TAM Map](https://www.graphed.com/skills/tam-map) application and its lockfile in a private, trusted location. Install its dependencies there. The kit supplies the database, scoring and view modules. Do not add the kit, PGlite files or tokens to this repository.

```sh
env -u DATABASE_URL GTM_TAM_APP="$HOME/private/tam-map" pnpm gtm project --dir runs/work
```

This creates a fresh local PGlite directory with the two target segments, company-level fit and selected public signal records. It excludes held and suppressed accounts. Owner review and outbound permission remain separate. Company research excludes sources with fragments or query strings except a simple language selector. A fact that identifies a buyer stays private. Public signal points determine heat and priority within the map. Its order can differ from the private desk, which also considers replies and inquiries. The adapter verifies each account, rank and score, a detail from each page, signals, contacts, jobs and spend and writes `graphed-local.json`. Zero contacts, jobs and credits are required. Open `graphed-map.html` for company search, evidence filters, group selection, and links back to the private desk. The company map has its own file digest in `graphed-local.json`. This is a separate snapshot. Keep the prior directory until the new one verifies. The command does not deploy a hosted service.

## Build the account and sales records

[Input schemas](lib/gtm/schema.ts), [the fictional example](lib/gtm/demo.ts) and [the offline fixtures](tests/gtmFixture.ts) are the field references. All dates without times are ISO calendar dates. Use UTC for desk cutoffs. Prefer stable provider IDs over names and never join people from name similarity.

- `input.json` holds reviewed accounts, contacts, dated signals, offer edits, blocked addresses and domains, permissions, events and performance. `priority` is `music`. `includeResearch` loads the public ledger. Optional `relationships.csv` and `portfolio.csv` use the headers in [research](lib/gtm/research.ts) and [sources](lib/gtm/sources.ts). Referral paths only suggest who could make an introduction.
- The [score](lib/gtm/score.ts) combines 55% fit and 45% current signal strength. It caps each, discounts dated signals with a 30-day half-life, expires them after 120 days and avoids repeating a fact, source or signal type. The weights are transparent starting assumptions. Review wins and losses before changing `weights`. Existing buyer requests rank separately from cold account research.
- Check `accounts.csv` for account IDs and owner-review versions. Keep a dated `ownerReviews` entry containing `domain`, `version`, `checked`, `reviewer`, `source` and `state` of `clear` or `hold`. The latest review date controls. A hold or conflicting version on that date takes precedence. A clearance expires after seven days or a changed relationship. Other holds survive. Resolve shared owners, group conflicts and recent engagement at the source.
- [Contact resolution](lib/gtm/contacts.ts) prefers first-party evidence, then CRM, public and provider sources. A current buying role requires separate confirmation within 60 days. Verify professional addresses on the company domain within 30 days. Add verified research to `enriched.json` using the contact schema. A provider candidate alone cannot verify itself. A name and title are insufficient to merge records. Without an exact profile, address or CRM identity, separate same-name candidates stay held. Resolve the evidence upstream.
- A separate first-party grant must cover the exact address, domain, channel, evidence, confirmation, verification and expiry. Refresh `suppressionsChecked` within one day. Record withdrawals promptly. A withdrawal blocks the address on that channel across company aliases. An unsubscribe blocks the affected contact. Signups, vendor lists and public profiles supply no permission by themselves. Match files are sensitive even when hashed.
- [Offers](lib/gtm/offers.ts) pair observed events with a question, test, example and scope. For custom copy, `edits` selects one current buyer per domain and binds `source` and `at` to the evidence. A changed or expired source requires another check. Separate a customer request from a hypothesis about their operations.
- `reviews.json` holds local inquiry classifications keyed by note, with date, rationale, optional draft reply and confirmed music market. Compare the exact submission ID to a unique CRM note. Confirm the original message and record owner. Only reviewed new services, setup or build requests are eligible for admission. With website metrics loaded, admission or a task based on an inquiry also requires exactly one event and one CRM note sharing the same submission ID. An older inquiry outside the observation window stays available for human review. Existing agency entries and open deals can have independent tasks. Resolve direct or related open tasks before adding a new one.
- `focus.json` records the [reviewed sales context](lib/gtm/market.ts) for each music deal, including company ID, stage, interest, evidence, suggested service and next step. Recheck a changed stage or a review older than 30 days. Resolve ownership across both workspaces before proposing tasks. The private `attention.csv` includes the follow-up queue.

## Verification boundary

As of 2027-01-01 UTC, company rechecks, news and job reads, both CRM reads, website reconciliation, selected payment reads, native local Graphed readback and local media were exercised against operator-authorized sources. Hosted TAM import, paid lookups, writing to Attio, sending, posting, ad operations and conversion after a live release still require separate provider verification. No recurring process is installed.
