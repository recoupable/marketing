import type { Sample } from "../offers.ts";
export const distribution = {
  usage: {
    service: "Partner reporting audit",
    title: "Is the track missing or named differently?",
    decision:
      "Four delivered recordings appear under three partner IDs. Check a small batch before treating the difference as lost usage.",
    rows: [
      ["R-11 · partner 81", "Matched", "Same recording identifier and version"],
      [
        "R-12 · partner 82",
        "Alias",
        "The partner crosswalk confirms the new ID.",
      ],
      [
        "R-13 · partner 83",
        "Check",
        "A title matches but the version differs.",
      ],
      ["R-14 · no row", "Open", "No partner ID or reporting row found."],
    ],
    result:
      "Two mappings are supported. One needs version evidence and one needs a delivery check. Neither open row proves a missed payment.",
    owner:
      "Partner operations requests the version reference and the receipt for R-14, then records the response against each original row.",
    pilot:
      "Compare a delivery manifest with the first partner report. Return confirmed mappings, unresolved identifiers and a reproducible check.",
  },
  partnership: {
    service: "Artist partnership review",
    title: "What should the next artist meeting resolve?",
    decision:
      "An artist team is considering a catalog partnership. Identify the unanswered questions before asking for a full diligence package.",
    rows: [
      [
        "Artist priority",
        "Archive release",
        "Confirm which sessions the artist wants considered.",
      ],
      [
        "Master inventory",
        "12 recordings",
        "Nine final mixes and three working versions",
      ],
      [
        "Rights evidence",
        "7 confirmed",
        "Five files still need a source agreement.",
      ],
      [
        "Next decision",
        "Scope",
        "Choose a review batch and agree who can see it.",
      ],
    ],
    result:
      "Start the discussion with the artist’s goal and the seven supported recordings. Keep the five unresolved files visible and out of the cleared batch.",
    owner:
      "Artist relations confirms the intended use. Rights operations requests the missing references before circulation.",
    pilot:
      "Build a reusable meeting brief for one proposed partnership, with the goal, available evidence, unanswered questions and next decision.",
  },
  rollout: {
    service: "Portfolio operating review",
    title: "Which catalog project needs a decision?",
    decision:
      "Commercial and catalog teams report progress differently. Compare each project against its own approval gate.",
    rows: [
      [
        "Archive edition",
        "Ready",
        "The artist approved artwork and the tracklist.",
      ],
      [
        "Immersive show",
        "Hold",
        "Two recordings still need venue permissions.",
      ],
      [
        "Brand campaign",
        "Check",
        "The media plan adds a territory after sign-off.",
      ],
    ],
    result:
      "The archive edition can move to scheduling. The other projects each have a specific unresolved permission rather than a generic delay.",
    owner:
      "Production requests the venue permissions. The commercial lead removes the extra territory or obtains approval before the next review.",
    pilot:
      "Prepare a weekly portfolio brief for three projects. Show source evidence for each change and one decision per open issue.",
  },
} satisfies Record<string, Sample>;
