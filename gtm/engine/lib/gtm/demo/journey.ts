export function demoJourney(
  date: (days: number) => string,
  timed: (days: number) => string,
) {
  return {
    performance: [
      {
        channel: "linkedin",
        campaign: "fall",
        creative: "transfer",
        from: date(20),
        to: date(7),
        currency: "USD",
        spend: 20000,
        impressions: 6000,
        clicks: 45,
        leads: 1,
        reach: 3900,
        complete: true,
        source: "Fictional campaign report",
      },
    ],
    events: [
      "visit",
      "inquiry",
      "meeting",
      "held",
      "qualified",
      "opportunity",
      "proposal",
      "won",
      "payment",
      "refund",
    ].map((kind, i) => ({
      id: "event-" + i,
      at: timed(15 - i),
      kind,
      journey: "example",
      source: "Fictional ledger",
      deal: "agreement-1",
      ...(i === 0
        ? {
            channel: "linkedin",
            campaign: "fall",
            creative: "transfer",
            funnel: "F01",
            basis: "tracked",
          }
        : {}),
      ...(kind === "qualified"
        ? {
            evidence: {
              role: "COO",
              problem: "Missing titles",
              service: "Reporting",
              nextStep: "Review a sample",
            },
          }
        : {}),
      ...(i >= 8
        ? {
            amount: i === 8 ? 125000 : 25000,
            currency: "USD",
            payment: "receipt-1",
            product: "services",
          }
        : {}),
    })),
  };
}
