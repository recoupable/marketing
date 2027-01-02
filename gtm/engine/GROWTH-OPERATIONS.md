# Campaigns, measurement and operations

Start with [Growth desk setup](GROWTH-DESK.md) for private data connections, account evidence and an offline demo. Commands below run from `gtm/engine`.

## Render and review creative

`creative.json` and `campaigns.csv` carry the monthly campaign ID, individual creative ID, audience, script and tagged URLs for Meta, LinkedIn, Google and organic traffic. Locally rendered videos are silent, 1080 × 1920 and 15 seconds. The renderer uses the repository's brand files, Python 3, Pillow, FontTools, Brotli, `rsvg-convert`, `ffmpeg` and `ffprobe`. Use `--only transfer` for a single concept. A new campaign month, script or destination changes the creative version.

Install the marketing root packages as well as the engine packages for rendering. The root install provides DM Sans and IBM Plex Mono. Use Python 3.12 with the [tested dependencies](scripts/requirements-render.txt). On macOS, `brew install ffmpeg librsvg` provides the three required executables. Run the following from the engine package.

```sh
(cd ../.. && corepack pnpm install --frozen-lockfile)
corepack pnpm install --frozen-lockfile
python3 -m venv "$HOME/.venvs/recoup-creative"
source "$HOME/.venvs/recoup-creative/bin/activate"
python -m pip install -r scripts/requirements-render.txt
command -v ffmpeg && command -v ffprobe && command -v rsvg-convert
python3 scripts/render.py --dir runs/work
pnpm gtm build --dir runs/work
pnpm gtm review --dir runs/work --file /private/path/to/reviews-download.json
```

Studio shows the scripts, drafts, covers and verified local media. Render the cover and video together. The review identifies both files by digest. The twelve `example-*.html` files are printable fictional examples. Review the exact version and use **Save reviews** to download decisions before closing the page. Import that file with `review`. The CLI rejects superseded and conflicting decisions. News acceptance requires the verified fact in the note. The review history in `decisions.json` is distinct from inquiry classification. Editorial acceptance never initiates delivery.

## Measure signed results

- Use [agreement records](lib/gtm/agreements.ts) in `agreements.json`. Set `id`, `deal`, `line`, `kind`, `signed`, `starts`, optional inclusive `ends`, `amount`, optional `conditional`, `currency`, `source`, `terms` and `checked`. Use a reviewed won music deal and integer minor currency units. For each agreement, verify the exact won stage in `focus.json` every 30 days and whenever the stage changes. An expired or conflicting review stops the update to protect the previous report. Close a prior line before starting its replacement. Record the monthly rate for a retainer and total scope for a fixed or one-time project. A conditional amount is part of that total.
- MRR sums active signed retainers by currency. ARR is twelve times MRR. Both are rates. Report new project fees separately even if invoiced monthly. Never add scope, CRM deal value and cash together. Review the line items, date boundaries, changes, evidence gaps and any missing wins. Omit `goal` to leave targets unset. Optional `goal` contains `currency`, `mrr` in minor units and `by`. When configured, the gap applies recorded starts and ends, assuming open terms continue.
- [Journey links](lib/gtm/journeys.ts) in `journeys.json` require an exact `note`, `journey`, `funnel`, `reviewedOn` and `evidence`. A closed `deal` needs a verified `decisionAt` to emit an outcome. The inbox uses the CRM's final form source and checks it against the website event. If known paths disagree, resolve the conflict before assigning a task, admitting the inquiry or linking a journey. First and latest visit tags become a primary source and possible assist. Use `input.events` for independently supported touchpoints and outcomes. A qualified record needs a buyer role, problem, service and next step.
- [Stripe links](lib/gtm/stripe.ts) use `charge`, `deal`, `journey` and `product`. Count a charge once, after a matching win. Deduct only linked, successful refunds. Keep services, software, API receipts and currencies separate. Historical payments without a campaign remain uncredited.
- [Campaign reporting](lib/gtm/attribution.ts) uses matching source, creative and reporting window. Inspect response coverage, stage progression, receipts and margin before increasing spend. The pause and rotation suggestions use explicit heuristics. They never operate an ad. Missing attribution stays unknown. Mixed products and currencies display separate balances and have no combined services return. Use `campaign-results.csv` for costs, tracked sales stages and returns by creative. Blank cells mean unknown. `cost_per_qualified_minor` rounds to the nearest minor unit. Use `revenue.csv` for summarized minor units and `brief.json` for underlying evidence.

## Prepare one operation

Start from the [strict request schemas](lib/gtm/operations.ts). Put one JSON request in the private directory. Use only its base filename. For example, this local-only company export request still requires review.

```json
{"action":"export","actor":"Example operator","reason":"Review the selected company audience","audience":"company-list"}
```

```sh
pnpm gtm plan --dir runs/work --file request.json
```

Read `preview.json` privately. Check the actual recipient or list, sender, exact text, media, destination, account, money limit, timing and blockers. A changed field requires a new preview. The request file does not store credentials. The provider actions below require independent authorization.

| Operation | Controls and evidence |
|---|---|
| `task` / `admit` | Confirm record ID, assigned workspace member, stage, pending tasks and existing membership. Supply the corresponding team or sales write token. Recheck the write identity. |
| `enrich` | One A/B account and one verified buyer or champion. GetLeads is limited to one item. Review the returned professional address and company independently before entering it. |
| `email` | A reviewed draft, permission, verified address, approved sender, postal address, working opt-out link and an inbox check within the previous hour. Second touch requires the same version at least five days after the first. A response or later sales stage stops the sequence. |
| `post` | Pin the LinkedIn company identity and review the exact caption. The receipt keeps F11 as the distribution source and the asset's F10 or F12 conversion path. Choose a PostBridge draft or publication explicitly. A provider acknowledgement is distinct from a public URL. |
| `export` | Company names and websites for LinkedIn or SHA-256 work-address files for the specific matching destination. Check platform templates, eligibility, privacy terms and actual match volume before use. The operator handles Google and LinkedIn uploads separately. |
| `meta-match` | Use one verified, dedicated empty customer audience. Review the exact matched list, account, purpose and terms. Never append to a prior upload after withdrawals. |
| `meta-video` / `meta-poster` / `meta-creative` / `meta-ad` | Stage in order using reviewed media and prior accepted IDs. New ads start paused. Use an independently approved existing campaign, page and ad set. |
| `meta-launch` / `meta-pause` | Inspect the placement with `pnpm gtm inspect --dir runs/work --file request.json`. Review the exact target hash, exclusive uploaded audience, expansion settings, creative, currency, lifetime cap and end date. Launch is separate from staging. Each subsequent transition binds a new approval to the previous receipt. Check for an active ad before pausing. Resolve uncertain writes before another transition. Pause does not depend on current CRM availability. |

Only after a human authorizes that specific preview can the operator supply `--apply --approve <preview-version>` to the same plan command with the relevant write credential. All live execution except a pause rereads both CRMs. Provider responses are checked and the operation is recorded privately. These controls supplement provider permissions and operator judgment.

## Recover without duplicate sends or charges

A successful build ends with `status.json` marked complete. Its `files` entries are SHA-256 digests of the exact published bytes. If a read or build fails, inspect source freshness and rerun the smallest relevant read. An incomplete build needs a clean rebuild. If a process died holding `operation.lock`, confirm that process has ended before removing its lock.

The builder keeps `operation-<version>.json` and a write-ahead entry in `operations.json`. A timeout, crash or ambiguous receipt requires checking the destination first. Do not replay a started, uncertain or already accepted action. Record the verified provider result privately. Only use `confirmed_no_effect` after confirming there was no external effect and preserving the original evidence. Review again before another attempt. A provider acknowledgement alone cannot prove the prospect received a message or signed an agreement.
