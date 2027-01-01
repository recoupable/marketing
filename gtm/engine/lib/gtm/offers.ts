import type { Ranked } from "./mapAccounts.ts";

export const offerCodes = [
  "timing",
  "clearance",
  "intake",
  "spike",
  "usage",
  "handoff",
  "aliases",
  "remix",
  "partnership",
  "library",
  "rollout",
  "totals",
] as const;
export type Offer = (typeof offerCodes)[number];
type Sample = {
  service: string;
  title: string;
  decision: string;
  rows: [string, string, string][];
  result: string;
  owner: string;
  pilot: string;
};
export const offers: Record<Offer, Sample> = {
  timing: {
    service: "Post-close cash reconciliation",
    title: "What happened to the missing $8,000?",
    decision:
      "Before revising a catalog forecast, compare the period the music earned money with the date the cash arrived.",
    rows: [
      ["Model · October", "$24,000", "Expected earnings, all territories"],
      ["Statement · line 18", "$16,000", "October earnings paid in December"],
      ["Statement · line 43", "$8,000", "October earnings due in January"],
      ["Bank · December", "$16,000", "Matched to line 18"],
    ],
    result:
      "The statement supports $24,000 of earnings. The $8,000 cash gap is still open. A scheduled payment is insufficient evidence of receipt.",
    owner:
      "Finance checks January deposits against line 43. If it remains unpaid after the due date, request a remittance reference.",
    pilot:
      "Match one period across the model, statement and remittance. Deliver a dated list of timing differences and unresolved amounts.",
  },
  clearance: {
    service: "Creative and rights brief",
    title: "Can we put this song in the pitch?",
    decision:
      "A supervisor wants a song for a UK series trailer. Keep the creative idea and permission to use it in separate fields.",
    rows: [
      [
        "Brief · UK trailer",
        "July launch",
        "Streaming promotion for twelve months",
      ],
      ["Creative idea", "Blue Steps", "Instrumental version fits the edit"],
      ["Recording · master", "Open", "Existing permission ends in June"],
      ["Composition · work", "Open", "Two publishers listed. One has replied."],
    ],
    result:
      "Discuss the creative fit internally. Hold external use while the master term and outstanding publishing response are unresolved.",
    owner:
      "The clearance lead requests the master extension and second response. The producer sees the reason for the hold on the same page.",
    pilot:
      "Turn ten pitch ideas into review briefs. Include the request, the source for each permission, open questions and the person who can answer them.",
  },
  intake: {
    service: "Publishing intake check",
    title: "Which songs can administration take over?",
    decision:
      "An A&R team hands off three songs from one release. Check writer identity and the same share basis for every work.",
    rows: [
      ["W01 · Harbor", "Ready", "Two verified IDs. Shares 60% + 40%."],
      ["W02 · Daymark", "Hold", "One writer identifier is missing."],
      ["W03 · Headland", "Hold", "Two claims total 110% for the same right."],
    ],
    result:
      "One work meets the intake checks. Keep two on the exception list. Do not rescale disputed shares to force them to 100%.",
    owner:
      "A&R requests the missing identifier by Tuesday. Rights administration compares the two signed split sheets by Thursday.",
    pilot:
      "Review one new release from deal memo to intake. Deliver one register of ready works and exceptions with due dates.",
  },
  spike: {
    service: "Catalog diligence review",
    title: "What changes if the release spike fades?",
    decision:
      "Two reviewers have the same three royalty statements. Only one assumes the launch uplift will repeat.",
    rows: [
      ["April · row 8", "$4,000", "Ordinary catalog income"],
      ["May · row 8", "$10,000", "Includes $6,000 of launch income"],
      ["June · row 8", "$4,000", "Back at the April level"],
      [
        "Review A vs B",
        "$6,000 vs $4,000",
        "Monthly average with and without the uplift",
      ],
    ],
    result:
      "The $2,000 monthly difference comes entirely from one assumption. The statements alone cannot establish which view will hold.",
    owner:
      "The analyst keeps the original row intact and records the adjustment separately. Check the next statement against both cases.",
    pilot:
      "Rebuild two scenarios for one catalog. Hand over a source-linked adjustment log with the assumptions that need approval.",
  },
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
  handoff: {
    service: "Acquisition handoff",
    title: "What should the first statement test?",
    decision:
      "A catalog changes hands on July 1. Carry the assumptions that affected the purchase model into the first reporting cycle.",
    rows: [
      ["Model · track R-7", "$3,000", "Expected monthly earnings after close"],
      [
        "April–June review",
        "$5,000 average",
        "Temporary campaign added $2,000 per month.",
      ],
      ["July statement", "$3,400", "First full earning period after transfer"],
      ["Variance", "+$400", "Compare against the adjusted expectation."],
    ],
    result:
      "The first month is $400 above the adjusted model and $1,600 below the earlier average. Both comparisons have a traceable explanation.",
    owner:
      "Catalog operations checks the July earning period on the first October statement. The deal analyst reviews the next two months before revising the assumption.",
    pilot:
      "Take the five assumptions that most affected a deal and pair each with an owner, an evidence source and the first check date.",
  },
  aliases: {
    service: "Catalog identity review",
    title: "Two titles, one work?",
    decision:
      "The first statement after a transfer contains spelling changes. Preserve the source titles while deciding which rows can be joined.",
    rows: [
      ["Delivery · W-14", "North Window", "Writers A17 and B48, shares 60/40"],
      [
        "Statement · 21",
        "The North Window",
        "Same work ID, writers and shares",
      ],
      ["Statement · 22", "North Window", "No work ID. Writers A17 and C99."],
      ["Statement · 23", "Window North", "W-14 appears with different shares."],
    ],
    result:
      "Keep row 21 as a supported alias. Hold 22 for identity evidence and 23 for a share review. Keep the original three rows intact.",
    owner:
      "Publishing administration verifies the missing work ID and the effective dates of the disputed shares.",
    pilot:
      "Review aliases in a transferred batch. Deliver accepted mappings with source rows and a separate queue for uncertain matches.",
  },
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
  totals: {
    service: "Royalty reconciliation",
    title: "Why is the imported total different?",
    decision:
      "Check the same earning period and currency before comparing a statement with an import.",
    rows: [
      ["Source · USD", "$8,400", "42 source rows"],
      ["Import · USD", "$8,250", "41 imported rows"],
      ["Exception · line 14", "$150", "Recording ID contains a leading zero."],
    ],
    result:
      "The one missing row explains the full difference. Keep its original text ID and verify the import again before signing off.",
    owner:
      "The royalty lead confirms the mapping and reruns the control total. Keep other currencies in separate checks.",
    pilot:
      "Reconcile one period and return source totals, imported totals, and a traceable exception list.",
  },
};

export function chooseOffer(a: Ranked): Offer | undefined {
  const s = a.signal;
  if (!a.music || !s || !a.draftable || !a.buyer) return;
  const text = s.fact.toLowerCase();
  if (s.kind === "acquisition") return "handoff";
  if (/remix|unauthorized sampl/.test(text)) return "remix";
  if (/commercial music library/.test(text)) return "library";
  if (/licens|clearance|sync /.test(text)) return "clearance";
  if (/writer|songwriter|publishing.*sign/.test(text)) return "intake";
  if (
    /reporting|accounting|royalt(y|ies) (manager|statement|analyst)/.test(text)
  )
    return "totals";
  if (/distribution|partner delivery|partner usage/.test(text)) return "usage";
  if (a.segment === "funds" && ["funding", "mandate"].includes(s.kind))
    return "spike";
  if (/new catalog|catalog transfer/.test(text)) return "aliases";
  // Weak news, unrelated hires and social activity warrant research only.
}
