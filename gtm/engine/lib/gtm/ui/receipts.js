import { box, table, safe, cash, fee, sub } from "./format.js";
import { report } from "./state.js";
function cashResults(funnel) {
  return (
    box(
      "Collected and refunded",
      table(
        ["Product", "Currency", "Collected", "Refunded", "Net"],
        funnel.net.map((amount) => [
          safe(amount.product),
          safe(amount.currency),
          cash(amount.collected, amount.currency, 100),
          cash(amount.refunded, amount.currency, 100),
          cash(amount.net, amount.currency, 100),
        ]),
        "No verified receipt linked to a win. Cash return is unknown.",
      ),
      funnel.events +
        " linked events · " +
        funnel.uniqueWon +
        " distinct wins · " +
        funnel.exceptions.length +
        " events needing reconciliation",
    ) +
    box(
      "Payment detail",
      table(
        ["Date", "Product", "Kind", "Amount", "Campaign evidence"],
        funnel.paths.flatMap((p) =>
          p.events
            .filter((receipt) => ["payment", "refund"].includes(receipt.kind))
            .map((receipt) => [
              safe(receipt.at.slice(0, 10)),
              safe(receipt.product),
              safe(receipt.kind),
              fee(receipt.amount, receipt.currency),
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
        funnel.paths.map((journey) => [
          safe(journey.id),
          safe(journey.first?.creative || "Unknown") +
            sub(journey.first?.basis),
          safe(journey.assists.map((a) => a.creative).join(", ")),
          safe(journey.stages.join(" → ")),
        ]),
        "No linked sales journeys imported.",
      ) +
        funnel.exceptions
          .map((receipt) => sub(receipt.id + " · " + receipt.reason))
          .join(""),
    ) +
    box(
      "Historical funnel register",
      table(
        ["Funnel", "Owner", "Primary outcome", "Next step", "Review"],
        report.portfolio.map((stream) => [
          safe(stream.id + " · " + stream.name) + sub(stream.state),
          safe(stream.owner),
          safe(stream.measure),
          safe(stream.next),
          safe(stream.review) + sub(stream.verified),
        ]),
        "No private funnel register loaded.",
      ),
      "The register shows the last recorded plan. Verify outdated dates before taking action.",
    )
  );
}

export { cashResults };
