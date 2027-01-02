# Private Growth Desk service

One owner can open a dated report and choose **Refresh now** from a browser. A configured server reads its own inputs, runs the engine, verifies the results and saves the next report. The owner's computer can be off.

The server is separate from the public marketing site. The repository contains reusable code and synthetic tests. It has no hosting subscription, schedule, public route to a report, customer data, outreach action or ad account connection. Run the [local desk](../GROWTH-DESK.md) for the complete operating workflow.

## What changes on refresh

| Source               | What the server checks                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Two Attio workspaces | The expected slug, immutable workspace ID and read scopes for each token before reading records. Team notes support the inquiry check.                                         |
| Website              | The approved project's Web Analytics events for the last 30 complete UTC days. HTTP response totals are a separate aggregate. Missing totals display a warning.                |
| Public sources       | Jobs on the reviewed boards and articles from the approved publishers.                                                                                                         |
| Services             | The reviewed agreement lines establish active monthly fees. ARR is twelve times MRR. Only listed charges and their refunds are read for collections.                           |
| Map and scorecard    | Recompute account rankings using the installed Graphed scoring functions. Rebuild the report, reconcile signed rates and bind the scorecard's 18 queries to the verified data. |

A saved snapshot is labeled separately from a live refresh. The map in this service is a company research view. It does not write to a Graphed workspace. A new contract, new payment match, change to the exclusion registry or change in the approved creative library needs an updated input package. The owner reviews signed deal stages every 30 days. The desk warns before expiry and keeps the last good copy visible if a new run is blocked. The revenue target stays blank. The approved scorecard requires signed service lines in USD. Other currencies are tracked separately and never converted to USD by the server.

## Stage a private release

Use Node 24, the engine lockfile and a clean checkout. The website build does not run this step. Run these commands from `gtm/engine`.

```sh
corepack pnpm --ignore-workspace install --frozen-lockfile
corepack pnpm build
corepack pnpm test
node hosted/assemble.mjs --resources "$REVIEWED_ADAPTERS" --output "$PRIVATE_RELEASES"
```

The two paths must be real, private directories with mode `0700`. Use an output location outside Git or an ignored engine run folder. Each build gets a new directory under the output path. The build reads exactly two trusted adapter files from the operator workspace. Review them as executable code before packaging.

- `graphed-tam/lib/score.mjs` supplies the approved `quadrant` and `priorityOf` functions.
- `measures.mjs` generates the scorecard projection from the current run. It receives the reviewed analysis metadata and uses the included inquiry helper.

The assembler stages the server modules, reachable engine code, two browser bundles, styles, three published-source research tables, site configuration, adapter code, a dependency manifest and a hashed inventory. It does not copy the operator's folder. Keep that output private. The assembler includes the reviewed dependency lock. Use `npm ci --omit=dev --ignore-scripts` inside the new directory and verify the release before accepting traffic. The separate private operator tools wrap that directory as a prebuilt Node function, compare it with the reviewed report and prepare an encrypted snapshot. The public assembler does not perform those three steps. Never use the website's root, the raw CRM export or the operator workspace as the deployment directory.

## Runtime configuration

Use a dedicated server with HTTPS, Node 24, writable temporary space, child processes and enough time for the eight-minute compute limit plus storage I/O. Run `node service/serve.mjs` behind an HTTPS proxy that preserves the original Host header, or use its default handler in the prebuilt function. Keep one approved origin and keep preview environments disconnected. Supply settings from the host's secret manager.

| Variable                                 | Required value                                                                                                                                                                                                                    |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DESK_ORIGIN`                            | Exact HTTPS origin without a trailing slash.                                                                                                                                                                                      |
| `DESK_LOGIN_HASH`                        | Lowercase hexadecimal SHA-256 of the owner's random login key, a 32-byte value encoded as unpadded base64url. Keep the original only in the owner's password manager.                                                             |
| `DESK_SESSION_KEY`                       | Independent 32 random bytes encoded as 64 lowercase hexadecimal digits. Rotating the session key expires all sessions without changing the data key.                                                                              |
| `DESK_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | A dedicated private Vercel Blob store ID and its matching read/write token. Validate the project, team, access mode and region before transfer.                                                                                   |
| `GTM_TEAM_TOKEN`, `GTM_SALES_TOKEN`      | Separate Attio read-only tokens. Both need read access to list configuration, list entries, object configuration, records, tasks and workspace members. The team token also needs note reads. Any write scope blocks the refresh. |
| `GTM_STRIPE_READ_TOKEN`                  | Restricted live key with only the necessary charge and refund reads. Check the restrictions with the provider. The key prefix alone cannot prove permissions.                                                                     |
| `GTM_VERCEL_READ_TOKEN`                  | Dedicated read access to the reviewed website's event and request metrics.                                                                                                                                                        |

Without the last four connection values, the owner can still open an installed snapshot. Browser requests cannot supply new tokens, data locations, workspace IDs, reviewed inputs or a recipient. Keep the function's host, reporting and deployment credentials separate. Do not put keys in CLI arguments, build artifacts, browser storage, logs or Git.

## Who can read reports

The deployed application accepts a single high-entropy owner key. Vercel team administrators can manage the project and change its code. A team role, access to the Blob store or a replacement sign-in hash alone cannot decrypt an existing report. Keep the owner key in a private password manager. Before using it, verify the production origin, deployment identity and expected operator.

The independent installer and the authenticated handler both call `ownerDataKey(ownerKey, storeId)`. The server derives this key only after the owner's HTTPS sign-in. The browser holds a short-lived encrypted, HttpOnly session cookie tied to the exact origin, store, login verifier and expiration. The server unwraps the key for that request. A warm process retains no unlocked store between requests. Cookies, form bodies, login keys and report data must stay out of logs. The production handler rejects a standing `DESK_DATA_KEY` environment variable.

Keep a private recovery copy of the owner key. Changing it requires re-encrypting the objects or importing a reviewed snapshot to a new, empty private store. Sign-out clears the browser cookie. Rotate the session key and redeploy to invalidate previously copied cookies.

## First install and operations

1. Confirm the owner, host, storage and approved data scope. Check the exact release checksum and reproduce the reviewed outputs in a private rehearsal. Keep the one-time transfer tools on the operator side.
2. In the approved store, `install` verifies the inputs and dated report, writes authenticated encrypted objects, reads them back and creates the first state pointer only if absent. Use `replaceReviewed` for a later approved package. It requires the current report ID, matching sources, a newer review and no active lease. Neither method is an HTTP endpoint.
3. Before relying on the service, verify the production domain, unsigned report denial, login, logout, media playback, source dates, report version and signed-fee totals. A successful `GET /health` checks the handler only. Reopen the report after a cold start. Check the live provider results separately.
4. An owner refresh uses a same-origin form, an authenticated, encrypted eight-hour session, a form token and a conditional lease. A duplicate request may return 409. Allow an interrupted lease to expire before retrying. A failed run leaves the prior report available. Verify the current timestamp after an ambiguous response.
5. Publication uses encrypted objects, a conditional state update and independent readback. The prior readable report is retained. A stale or damaged copy produces a visible warning. After an interruption inspect the current pointer before removing any unused objects. Preserve the reviewed inputs and data key.

## Verification boundary

The tests cover private packaging, read permissions, partial sources, storage conflicts, interrupted runs, owner access, stale reviews, media requests and the approved-input replacement path. The private rehearsal compares the assembled release with the operating desk, including map bytes and scorecard query data. In production check the deployed handler against an empty private store before transfer, then test the actual report and asset paths. An installed snapshot does not prove live source access or recurring execution.
