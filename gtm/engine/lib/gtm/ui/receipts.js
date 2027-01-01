import { box, table, safe, cash, fee, sub } from "./format.js";
import { d } from "./state.js";
function cashResults(r) {
  return (
    box(
      "Collected and refunded",
      table(
        ["Product", "Currency", "Collected", "Refunded", "Net"],
        r.net.map((m) => [
          safe(m.product),
          safe(m.currency),
          cash(m.collected, m.currency, 100),
          cash(m.refunded, m.currency, 100),
          cash(m.net, m.currency, 100),
        ]),
        "No verified receipt linked to a win. Cash return is unknown.",
      ),
      r.events +
        " linked events · " +
        r.uniqueWon +
        " distinct wins · " +
        r.exceptions.length +
        " events needing reconciliation",
    ) +
    box(
      "Payment detail",
      table(
        ["Date", "Product", "Kind", "Amount", "Campaign evidence"],
        r.paths.flatMap((p) =>
          p.events
            .filter((e) => ["payment", "refund"].includes(e.kind))
            .map((e) => [
              safe(e.at.slice(0, 10)),
              safe(e.product),
              safe(e.kind),
              fee(e.amount, e.currency),
              safe(p.first?.campaign || "Unattributed"),
            ]),
        ),
        "No linked payments.",
      ),
      "Only reviewed charge IDs and verified refunds are included. This may cover part of the business.",
    ) +
    box(
      "Journey ledger",
      table(
        ["Journey", "First evidence", "Assists", "Stages"],
        r.paths.map((j) => [
          safe(j.id),
          safe(j.first?.creative || "Unknown") + sub(j.first?.basis),
          safe(j.assists.map((a) => a.creative).join(", ")),
          safe(j.stages.join(" → ")),
        ]),
        "No linked sales journeys imported.",
      ) + r.exceptions.map((e) => sub(e.id + " · " + e.reason)).join(""),
    ) +
    box(
      "Historical funnel register",
      table(
        ["Funnel", "Owner", "Primary outcome", "Next step", "Review"],
        d.portfolio.map((f) => [
          safe(f.id + " · " + f.name) + sub(f.state),
          safe(f.owner),
          safe(f.measure),
          safe(f.next),
          safe(f.review) + sub(f.verified),
        ]),
        "No private funnel register loaded.",
      ),
      "The register shows the last recorded plan. Verify outdated dates before taking action.",
    )
  );
}

export { cashResults };
