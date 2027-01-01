import type { Sample } from "../offers.ts";
export const recordings = {
  remix: {
    service: "Usage detection review",
    title: "Which matches need a rights review?",
    decision:
      "A monitoring tool produces three possible matches. A similarity score alone cannot establish use, ownership or permission.",
    rows: [
      [
        "Match A · 00:12",
        "Licensed",
        "A manual listen and usage log match an approved use.",
      ],
      [
        "Match B · 00:28",
        "Review",
        "The excerpt appears related. Territory is unknown.",
      ],
      [
        "Match C · 01:03",
        "Unclear",
        "A short shared rhythm needs more evidence.",
      ],
    ],
    result:
      "Archive A with the authorization reference. Route B and C for review. No claim or automated notice follows from a score.",
    owner:
      "The reviewer keeps the timestamp, source link, permission history and rationale together. A rights lead clears any next action.",
    pilot:
      "Review twenty detected matches against the catalog and permission records. Measure the unresolved cases and time to a documented decision.",
  },
  library: {
    service: "Commercial library delivery",
    title: "Did every cleared track reach the library?",
    decision:
      "A label sends a batch of twenty recordings for commercial use. Reconcile the delivery receipt with what the platform actually made available.",
    rows: [
      ["Delivery file", "20 sent", "One stable recording ID per row"],
      [
        "Platform receipt",
        "19 accepted",
        "One file rejected for a missing field",
      ],
      [
        "Live availability",
        "17 visible",
        "Two accepted recordings are pending.",
      ],
      ["Open list", "3 records", "One correction and two status checks"],
    ],
    result:
      "Seventeen are visible. Reconcile the remaining three separately before comparing usage. The accepted count and the live count answer different questions.",
    owner:
      "Delivery operations corrects the rejected file. The partner manager checks effective dates and territory for the two pending tracks.",
    pilot:
      "Follow one batch from permission through delivery to the first usage report. Produce a row-level exception list with the next action for each title.",
  },
} satisfies Record<string, Sample>;
