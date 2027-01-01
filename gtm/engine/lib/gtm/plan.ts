import { postOrigin } from "./posts.ts";
import { fresh, csv, hash, key, validate } from "./normalize.ts";
import { requestSchema, type Receipt } from "./operations.ts";
import type { Brief } from "./brief.ts";
import type { Sources } from "./sources.ts";

// A plan is recomputed from current facts on apply. Never execute JSON, URLs or recipient lists supplied by a review file.
export function plan(
  raw: unknown,
  b: Brief,
  src: Sources,
  log: Receipt[],
  now = new Date(),
) {
  const req = validate(requestSchema, raw, "Requested operation");
  const blockers: string[] = [];
  const block = (ok: unknown, message: string) => {
    if (!ok) blockers.push(message);
  };
  let destination = "",
    target = "",
    tag = "",
    method = "POST",
    file = "",
    content = "";
  let payload: Record<string, unknown> = {};
  const context: Record<string, string> = {};
  const prior = (type: string, who: string, version?: string) =>
    log
      .filter(
        (r) =>
          r.action === type &&
          r.target === who &&
          r.state === "accepted" &&
          (!version || r.content === version),
      )
      .at(-1);
  function accepted(id: string, version: string) {
    const decision = b.reviews.find(
      (d) => d.id === id && d.version === version && d.state === "accepted",
    );
    block(decision, "Review the exact version of " + id + " first");
    if (decision) context["review-" + id] = hash(decision);
  }
  block(!b.health.demo, "Demo workspaces cannot perform live operations");
  block(
    b.asOf === now.toISOString().slice(0, 10),
    "Build with the current UTC date",
  );
  if (!["meta-pause"].includes(req.action))
    block(b.health.crmCurrent, "Refresh both CRM sources and exclusions");
  if (req.action === "task" || req.action === "admit") {
    const kind = req.action === "task" ? req.workspace : "team";
    const current = src.snapshots.find((s) => s.kind === kind);
    if (!current) throw Error("No matching CRM snapshot");
    context.workspace = current.workspace;
    context.workspaceId = current.workspaceId;
    const owner = [
      {
        referenced_actor_type: "workspace-member",
        referenced_actor_id: req.owner,
      },
    ];
    if (req.action === "task") {
      const record =
        req.object === "deals"
          ? b.book
              .find((s) => s.kind === kind)
              ?.deals.find((d) => d.id === req.record && d.open && !d.stale)
          : b.inbox.queue.find(
              (r) =>
                kind === "team" &&
                r.person === req.record &&
                r.actionable &&
                r.market &&
                fresh(b.asOf, r.checked, 30),
            ) ||
            b.book
              .find((s) => s.kind === kind)
              ?.agency.find((a) => a.record === req.record && a.open);
      block(
        record,
        "Choose an active deal, an open agency record or an eligible inquiry",
      );
      block(
        !(record && "related" in record && record.related.length),
        "Review open tasks linked to the company or deal contacts",
      );
      block(
        !current.tasks.some((t) => t.linked.includes(req.record)),
        "Check the existing open task before scheduling another",
      );
      block(Date.parse(req.deadline) > now.valueOf(), "Use a future deadline");
      destination = "https://api.attio.com/v2/tasks";
      target = current.workspaceId + "/" + req.object + "/" + req.record;
      tag = req.deadline;
      payload = {
        data: {
          content: req.content,
          format: "plaintext",
          deadline_at: req.deadline,
          is_completed: false,
          linked_records: [
            { target_object: req.object, target_record_id: req.record },
          ],
          assignees: owner,
        },
      };
    } else {
      const note = b.inbox.queue.find((r) => r.id === req.note);
      block(
        note?.market && fresh(b.asOf, note.checked, 30),
        "Confirm a rightsholder or fund with a current review",
      );
      block(
        note?.actionable &&
          ["services", "setup", "build"].includes(note.disposition),
        "Confirm a new services, setup or build inquiry before admission",
      );
      const p = current.people.find((a) => a.id === note?.person);
      block(
        p &&
          !p.unsubscribed &&
          !p.emails.some(
            (e) => src.exclusions.has(e) || src.input.blockedEmails.includes(e),
          ),
        "Resolve the person and preferences",
      );
      block(
        note &&
          !current.lists.agency_leads.some((e) => e.record === note.person),
        "Existing agency lead or missing person",
      );
      destination = "https://api.attio.com/v2/lists/agency_leads/entries";
      target = current.workspaceId + "/people/" + (p?.id || "unresolved");
      tag = "agency_leads";
      payload = {
        data: {
          parent_object: "people",
          parent_record_id: p?.id,
          entry_values: { stage: [{ status: "New" }], owner },
        },
      };
    }
  } else if (req.action === "enrich") {
    const a = b.map.accounts.find((x) => x.id === req.account);
    const person = a?.buyers.find((x) => key(x.name) === key(req.name));
    if (!a || !person)
      throw Error("Select a reviewed account and exact public buyer");
    block(
      a.ready &&
        ["A", "B"].includes(a.tier) &&
        ["buyer", "champion"].includes(person.role),
      "Resolve fit, evidence, identity and relationship before spending a credit",
    );
    block(
      !person.workEmail && person.reason === "Verify work email",
      "Skip already resolved and held contacts",
    );
    const profile = person.profile;
    const parts = person.name.trim().split(/\s+/);
    const byProfile =
      profile &&
      /^https:\/\/(www\.)?linkedin\.com\/in\/[a-z0-9%_-]+\/?$/i.test(profile);
    if (!byProfile)
      block(
        parts.length === 2,
        "Provide a verified professional profile for ambiguous names",
      );
    const path = byProfile ? "from-linkedin" : "from-person";
    destination = "https://app.getleads.io/api/v1/enrich/" + path;
    payload = byProfile
      ? { items: [{ linkedin_url: profile }], limit_per_item: 1 }
      : {
          items: [
            {
              first_name: parts[0],
              last_name: parts[1],
              email_domain: a.domain,
              company_name: a.name,
            },
          ],
        };
    target = a.domain;
    tag = hash([person.name, path]);
    content = hash([person.source, person.title, person.checked]);
    context.limit = "1 plan credit";
  } else if (req.action === "post") {
    const asset = b.assets.find((a) => a.id === req.concept);
    if (!asset) throw Error("Choose an existing concept");
    accepted(asset.id, asset.reviewVersion);
    target = String(req.account);
    content = hash(asset.post);
    tag = content;
    context.concept = asset.id;
    context.username = req.username;
    context.funnel = "F11";
    context.platform = "linkedin";
    context.mode = req.mode;
    destination = postOrigin + "posts";
    payload = {
      caption: asset.post,
      social_accounts: [req.account],
      is_draft: req.mode === "draft",
      use_queue: false,
    };
  } else if (req.action === "email") {
    const draft = b.drafts.find((d) => d.id === req.draft);
    if (!draft) throw Error("No current draft");
    accepted(draft.id, draft.version);
    block(
      draft.eligible && draft.recipient && draft.sender,
      "Confirm sender, work address, contact preferences and account",
    );
    const checked = now.valueOf() - Date.parse(req.inboxChecked);
    block(
      checked >= 0 && checked <= 3600000,
      "Confirm the latest inbox and no-reply check within one hour",
    );
    target = draft.recipient || "unresolved";
    tag = req.step;
    content = draft.version;
    destination = "https://api.resend.com/emails";
    const first = log.find(
      (l) =>
        l.action === "email" &&
        l.target === target &&
        l.tag === "first" &&
        l.state === "accepted",
    );
    if (req.step === "second") {
      block(
        first?.reference &&
          first.content === draft.version &&
          now.valueOf() - Date.parse(first.at) >= 5 * 86400000,
        "Follow-up requires the same reviewed version and a first send at least five days ago",
      );
      if (first?.reference) context.firstSend = first.reference;
    }
    block(
      !src.input.events.some(
        (e) =>
          !e.test &&
          e.journey === draft.account &&
          [
            "reply",
            "meeting",
            "qualified",
            "opportunity",
            "won",
            "lost",
          ].includes(e.kind),
      ),
      "A recorded response or sales outcome stops this sequence",
    );
    payload = {
      from: draft.sender,
      to: [draft.recipient],
      subject: draft.subject,
      text: draft[req.step],
    };
  } else if (req.action === "export" || req.action === "meta-match") {
    const id = req.action === "export" ? req.audience : "match-meta";
    const match = b.lists.matches.find((m) => "match-" + m.channel === id);
    content = match ? match.version : b.lists.companyVersion;
    accepted(id, content);
    target = id;
    tag = content;
    block(
      !!(match ? match.count : b.lists.selected.length),
      "No eligible audience",
    );
    if (req.action === "export") {
      method = "LOCAL";
      file = id + "-" + content.slice(0, 12) + ".csv";
      destination = file;
      payload = {
        csv: match
          ? csv([
              [match.channel === "google" ? "Email" : "email"],
              ...match.digests.map((d) => [d]),
            ])
          : csv([
              ["companyname", "companywebsite"],
              ...b.lists.selected.map((c) => [c.name, "https://" + c.domain]),
            ]),
      };
    } else {
      target = req.account + "/" + req.audience;
      block(
        !log.some(
          (l) =>
            l.action === "meta-match" &&
            l.target === target &&
            l.state !== "confirmed_no_effect",
        ),
        "Use a new empty audience. Appending would retain withdrawn members.",
      );
      context.origin = "first-party";
      context.exclusive = "true";
      block(
        match && match.count <= 10000,
        "Review audience size. Split lists above 10,000.",
      );
      destination =
        "https://graph.facebook.com/" +
        req.version +
        "/" +
        req.audience +
        "/users";
      payload = {
        payload: {
          schema: "EMAIL_SHA256",
          data: match?.digests.map((d) => [d]),
        },
      };
    }
  } else {
    const root = "https://graph.facebook.com/" + req.version + "/";
    if (req.action === "meta-pause" || req.action === "meta-launch") {
      target = req.account + "/" + req.ad;
      tag = req.ad;
      destination = root + req.ad;
      payload = { status: req.action === "meta-pause" ? "PAUSED" : "ACTIVE" };
      if (req.action === "meta-launch") {
        const ad = log.find(
          (l) =>
            l.action === "meta-ad" &&
            l.state === "accepted" &&
            l.reference === req.ad &&
            l.context?.adset === req.adset &&
            l.context?.account === req.account,
        );
        const asset = b.assets.find((a) => a.reviewVersion === ad?.content);
        block(
          ad && asset && ["rights", "funds"].includes(asset.audience),
          "Launch only the reviewed, previously staged music ad",
        );
        if (asset) accepted(asset.id, asset.reviewVersion);
        const matched = b.lists.matches.find((x) => x.channel === "meta")!;
        accepted("match-meta", matched.version);
        const uploads = log.filter(
          (l) =>
            l.action === "meta-match" &&
            l.target === req.account + "/" + req.audience &&
            l.state !== "confirmed_no_effect",
        );
        const source = uploads[0];
        block(
          matched.count > 0 &&
            uploads.length === 1 &&
            source.state === "accepted" &&
            source.content === matched.version &&
            source.reference === req.audience &&
            source.context?.exclusive === "true",
          "One exclusive upload receipt required for the exact current audience",
        );
        block(
          Date.parse(req.endsAt) > now.valueOf() &&
            Date.parse(req.endsAt) - now.valueOf() <= 31 * 86400000,
          "Limit the approved lifetime to 31 days",
        );
        content = ad?.content || "";
        context.creative = ad?.context?.creative || "";
      }
    } else {
      const asset = b.assets.find((a) => a.id === req.concept);
      const media = b.media.find((m) => m.id === req.concept);
      if (!asset) throw Error("Unknown creative");
      accepted(asset.id, asset.reviewVersion);
      block(
        media && ["rights", "funds"].includes(asset.audience),
        "Paid placement requires reviewed music creative and current video",
      );
      content = asset.reviewVersion;
      target = req.account + "/" + req.concept;
      tag = content;
      context.account = req.account;
      const account = root + "act_" + req.account + "/";
      if (req.action === "meta-video" || req.action === "meta-poster") {
        const video = req.action === "meta-video";
        destination = account + (video ? "advideos" : "adimages");
        file = asset.id + (video ? ".mp4" : ".png");
        payload = { sha256: video ? media?.sha256 : media?.poster };
      } else if (req.action === "meta-creative") {
        const video = prior("meta-video", target, content),
          poster = prior("meta-poster", target, content);
        block(
          video?.reference && poster?.reference,
          "Upload this reviewed video and cover first",
        );
        tag = hash([req.page, content]);
        context.page = req.page;
        destination = account + "adcreatives";
        payload = {
          name: asset.campaign + "-" + asset.id,
          object_story_spec: {
            page_id: req.page,
            video_data: {
              video_id: video?.reference,
              image_hash: poster?.reference,
              title: asset.headline,
              message: asset.description,
              call_to_action: {
                type: "LEARN_MORE",
                value: { link: asset.urls.meta },
              },
            },
          },
        };
      } else {
        const creative = log.find(
          (l) =>
            l.action === "meta-creative" &&
            l.target === target &&
            l.context?.page === req.page &&
            l.content === content &&
            l.state === "accepted",
        );
        block(creative?.reference, "Create the reviewed page creative first");
        tag = hash([req.adset, req.page, content]);
        context.creative = creative?.reference || "";
        context.adset = req.adset;
        destination = account + "ads";
        payload = {
          name: asset.campaign + "-" + asset.id,
          adset_id: req.adset,
          creative: { creative_id: creative?.reference },
          status: "PAUSED",
        };
      }
    }
  }
  const idempotency = hash([req.action, target, tag]);
  block(
    !log.some(
      (r) => r.key === idempotency && r.state !== "confirmed_no_effect",
    ),
    "Already attempted. Reconcile the provider receipt before doing anything else.",
  );
  const operation = {
    request: req,
    asOf: b.asOf,
    destination,
    target,
    tag,
    method,
    file,
    payload,
    content,
    context,
    key: idempotency,
  };
  return { ...operation, blockers, version: hash(operation) };
}
export type Plan = ReturnType<typeof plan>;
