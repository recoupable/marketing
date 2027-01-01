# Recoup go-to-market workspace

This is the shared home for the research, business context, working methods, and software that power Recoup's go-to-market engine. Start an agent in this directory and have it read [AGENTS.md](AGENTS.md).

The first audience is **executives at music rightsholders and music funds, worldwide**. The job is to turn useful research into relevant conversations, qualified opportunities, and customers—and learn which work produces those results.

## Start here

1. [Business and buyers](context/business-and-buyers.md): who we serve, what we can say, and what still needs validation.
2. [What we learned in the research conversation](context/conversation-decisions.md): strategic conclusions and product experiments.
3. [Inventory](context/inventory.md): what came from the old GTM repo, consulting, and this research.
4. [Music-rights research](research/music-rights/README.md): company lists, interviews, guest notes, and principles.
5. The [Growth desk runbook](engine/GROWTH-DESK.md) covers the offline walkthrough, source connections, local Graphed TAM Map, campaign reviews and signed services reporting.
6. The [build plan](BUILD_PLAN.md) tracks coverage and remaining provider verification. See [account tools](engine/README.md) for existing app users.

## Run a safe example

From the marketing root with Node 24 or newer, use a fresh demo directory.

```sh
cd gtm/engine
pnpm --ignore-workspace install --frozen-lockfile
pnpm gtm demo --dir runs/demo
```

Open `runs/demo/workbench.html` locally. Trace the selected account to the sourced offer and inspect the fictional campaign, signed service, charge and partial refund in Results. Use a separate working directory for real data. Opening this page has no network effects.

## Where work belongs

| Folder | Purpose |
|---|---|
| `context/` | Business decisions, scope, and inventory |
| `playbooks/` | Methods for research, content, discovery, and follow-up |
| `research/` | Public evidence and dated research snapshots |
| `engine/` | Operator commands, offline review, tests and provider adapters |

This is a **public repository**. Keep live contact exports, CRM snapshots, account credentials, private conversations, and customer financial details in approved private storage. The software can work with that storage without checking its contents into Git.

Consulting remains Sidney's personal practice workspace. Its originals remain there. The imported research is a dated snapshot; the adapted playbooks are complete enough to use without consulting access. New shared GTM work belongs here. There is no automatic synchronization between the repositories. See [sources and update ownership](SOURCES.md).
