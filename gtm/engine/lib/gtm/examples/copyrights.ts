import type { Sample } from "../offers.ts";
export const copyrights = {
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
} satisfies Record<string, Sample>;
