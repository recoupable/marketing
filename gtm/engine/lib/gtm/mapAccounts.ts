import {
  accountSchema,
  contactSchema,
  type Account,
  type Contact,
  type Input,
} from "./schema.ts";
import { hash, key, fresh } from "./normalize.ts";
import { score } from "./score.ts";
import { allowed, waterfall } from "./contacts.ts";
import type { Crm } from "./attio.ts";
import type { Research } from "./research.ts";

const stop =
  /client|customer|irrelevant|do not|do.?not.?contact|unsubscribe|identity review|closed|lost|active engagement|paying|product.user|disqualified/i;
const buying = ["funds", "rightsholders"];
const profileUrl = (s: string) => s.toLowerCase().replace(/\/+$/, "");
const candidateRole =
  /CEO|President|Founder|Vice President|Director|Chief |Chair|Head of|Partner|C[FOIT]O\b|Royalt|Catalog|Chief Executive/i;

export function mapAccounts(
  input: Input,
  research: Research,
  snapshots: Crm[],
  asOf: string,
  crmCurrent: boolean,
  exclusions: Set<string>,
) {
  const accounts = [...research.accounts, ...input.accounts];
  const contacts = [...research.contacts, ...input.contacts];
  const blocked = new Set([...input.blockedEmails, ...exclusions]);
  const blockedDomains = new Set(input.blockedDomains);
  const crm = new Map<
    string,
    {
      link: string;
      name: string;
      kind?: string;
      stage?: string;
      next?: string;
      owner: boolean;
      due?: string;
      weekly: boolean;
      flags: string[];
    }[]
  >();
  const hardStop = new Set<string>();
  const links = new Map<string, string[]>();
  const priorProfiles = new Set<string>();
  const priorNames = new Set<string>();
  const activeDomains = new Set<string>();
  const allNames = new Map<string, Set<string>>();
  const groupsByDomain = new Map<string, Set<string>>();
  const nameMatch = (name: string, host: string) => {
    const hosts = allNames.get(key(name)) || new Set<string>();
    hosts.add(host);
    allNames.set(key(name), hosts);
  };
  const missing: string[] = [];
  const accountDomains = new Set(accounts.map((a) => a.domain));
  for (const s of snapshots) {
    for (const c of s.companies)
      for (const h of c.domains) {
        if (c.name) nameMatch(c.name, h);
        if (c.group) {
          const id = s.workspace + "/" + c.group;
          const domains = groupsByDomain.get(id) || new Set<string>();
          domains.add(h);
          groupsByDomain.set(id, domains);
        }
      }
    for (const email of s.personalExclusions) blocked.add(email);
    const ids = (...lists: string[]) =>
      new Set(lists.flatMap((l) => (s.lists[l] || []).map((x) => x.record)));
    const current = ids("customer_success", "active_accounts"),
      target = ids("target_accounts", "recoup_weekly_account_queue");
    const customers = ids("customers"),
      agency = ids("agency_leads"),
      warm = ids("warm_leads"),
      valuation = ids("valuation_leads");
    const dealt = new Set(
        s.deals.flatMap((d) => (d.company ? [d.company] : [])),
      ),
      dealtPeople = new Set(s.deals.flatMap((d) => d.people));
    const inquired = new Set(
      s.website.filter((w) => w.type === "inquiry").map((w) => w.person),
    );
    const people = new Map<string, Crm["people"]>();
    for (const p of s.people) {
      const suppressed =
        p.emails.some((e) => blocked.has(e)) ||
        p.unsubscribed ||
        stop.test([p.relation, p.stage, p.review].join(" ")) ||
        warm.has(p.id) ||
        customers.has(p.id) ||
        agency.has(p.id) ||
        valuation.has(p.id) ||
        dealtPeople.has(p.id) ||
        inquired.has(p.id) ||
        fresh(asOf, p.last, 30);
      if (suppressed) {
        p.emails.forEach((e) => {
          blocked.add(e);
          if (
            dealtPeople.has(p.id) ||
            customers.has(p.id) ||
            warm.has(p.id) ||
            agency.has(p.id) ||
            fresh(asOf, p.last, 30)
          ) {
            const host = e.split("@")[1];
            if (host) activeDomains.add(host);
          }
        });
        if (p.name && p.company)
          priorNames.add(s.workspace + "/" + p.company + "/" + key(p.name));
        if (p.profile) priorProfiles.add(profileUrl(p.profile));
      }
      if (p.company) {
        const group = people.get(p.company) || [];
        group.push(p);
        people.set(p.company, group);
      }
    }
    for (const c of s.companies) {
      const relevant = target.has(c.id) || dealt.has(c.id);
      if (!c.domains.length && relevant) missing.push(c.name || c.id);
      const list = people.get(c.id) || [];
      const hard =
        current.has(c.id) ||
        dealt.has(c.id) ||
        stop.test([c.kind, c.stage, c.review].join(" ")) ||
        list.some(
          (p) =>
            warm.has(p.id) ||
            customers.has(p.id) ||
            agency.has(p.id) ||
            dealtPeople.has(p.id) ||
            inquired.has(p.id) ||
            p.relation === "customer",
        );
      const recent =
        (!!c.last &&
          (!Number.isFinite(Date.parse(c.last)) ||
            c.last.slice(0, 10) > asOf ||
            fresh(asOf, c.last, 30))) ||
        list.some(
          (p) =>
            !!p.last && (p.last.slice(0, 10) > asOf || fresh(asOf, p.last, 30)),
        );
      const link =
        "https://app.attio.com/" +
        s.workspace +
        "/company/" +
        c.id +
        "/overview";
      for (const host of c.domains) {
        if (hard || recent) hardStop.add(host);
        if (!relevant && !accountDomains.has(host)) continue;
        if (!accountDomains.has(host) && c.name && relevant) {
          const company = accountSchema.safeParse({
            domain: host,
            name: c.name,
            source: link,
            checked: c.reviewed?.slice(0, 10) || asOf,
            segment:
              c.fit === "Music rightsholder"
                ? "rightsholders"
                : c.fit === "Fund / music finance"
                  ? "funds"
                  : "research",
            fact: "CRM research queue. Confirm current employer, fit and role.",
            status: "research",
            country: c.country || undefined,
          });
          if (company.success) {
            accounts.push(company.data);
            accountDomains.add(host);
          } else missing.push(c.name);
        }
        const flags: string[] = [];
        if (hard)
          flags.push(
            dealt.has(c.id) ? "Existing deal" : "CRM relationship or exclusion",
          );
        if (recent) flags.push("Recent interaction");
        if (c.domains.length > 1) flags.push("Review domain aliases");
        if (
          c.group &&
          (groupsByDomain.get(s.workspace + "/" + c.group)?.size ?? 0) > 1
        )
          flags.push("Review CRM group");
        if (
          (crm.get(host) || []).some((i) =>
            i.link.startsWith("https://app.attio.com/" + s.workspace + "/"),
          )
        )
          flags.push("Duplicate company records");
        const matches = crm.get(host) || [];
        matches.push({
          link,
          name: c.name || host,
          kind: c.kind,
          stage: c.stage,
          next: c.next,
          owner: c.owner,
          due: c.due,
          weekly: target.has(c.id),
          flags,
        });
        crm.set(host, matches);
        for (const p of list) {
          if (warm.has(p.id))
            links.set(host, [
              ...(links.get(host) || []),
              "Warm Leads list. Verify current relationship.",
            ]);
          if (!p.name || !p.title || !candidateRole.test(p.title)) continue;
          const emails = p.emails.filter((e) => e.endsWith("@" + host));
          const prospect = contactSchema.safeParse({
            name: p.name,
            domain: host,
            title: p.title,
            source:
              "https://app.attio.com/" +
              s.workspace +
              "/person/" +
              p.id +
              "/overview",
            checked: asOf,
            provider: "crm",
            profile: p.profile?.startsWith("https://") ? p.profile : undefined,
            email: emails.length === 1 ? emails[0] : undefined,
            blocked: p.emails.some((e) => blocked.has(e)) || p.unsubscribed,
          });
          if (prospect.success) contacts.push(prospect.data);
        }
      }
    }
  }
  // Apply exclusions across workspaces, independent of read order or which provider supplied an address.
  const groups = new Map<string, Account[]>(),
    contactsByHost = new Map<string, Contact[]>();
  for (const a of accounts) {
    const group = groups.get(a.domain) || [];
    group.push(a);
    groups.set(a.domain, group);
  }
  for (const c of contacts) {
    const list = contactsByHost.get(c.domain) || [];
    const prior = (crm.get(c.domain) || []).some((m) => {
      const seg = m.link.split("/");
      return priorNames.has(seg[3] + "/" + seg[5] + "/" + key(c.name));
    });
    list.push({
      ...c,
      blocked:
        c.blocked ||
        prior ||
        (!!c.profile && priorProfiles.has(profileUrl(c.profile))),
    });
    contactsByHost.set(c.domain, list);
  }
  const domainsByEmail = new Map<string, Set<string>>();
  for (const c of contacts)
    if (c.email) {
      const domains = domainsByEmail.get(c.email) || new Set<string>();
      domains.add(c.domain);
      domainsByEmail.set(c.email, domains);
      if (domains.size > 1 || c.blocked) blocked.add(c.email);
    }
  const rankEvidence = (a: Account) =>
    Number(a.status === "verified") * 5 +
    Number(buying.includes(a.segment)) * 2 +
    Number(a.priority);
  const byName = allNames;
  for (const r of accounts) {
    const names = byName.get(key(r.name)) || new Set<string>();
    names.add(r.domain);
    byName.set(key(r.name), names);
  }
  const byGroup = new Map<string, number>();
  for (const g of groups.values())
    for (const name of new Set(
      g.flatMap((a) => (a.group ? [key(a.group)] : [])),
    ))
      byGroup.set(name, (byGroup.get(name) || 0) + 1);
  const result = [...groups.entries()].map(([host, group]) => {
    group.sort(
      (a, b) =>
        Number(b.status === "verified") - Number(a.status === "verified") ||
        b.checked.localeCompare(a.checked) ||
        rankEvidence(b) - rankEvidence(a),
    );
    const a = group[0];
    const matches = crm.get(host) || [];
    const relations = research.links.filter((r) =>
      group.some((c) => [key(r.a), key(r.b)].includes(key(c.name))),
    );
    const conflicts =
      new Set(
        group.filter((x) => x.status === "verified").map((x) => key(x.name)),
      ).size > 1;
    const suppressed =
      hardStop.has(host) ||
      activeDomains.has(host) ||
      group.some((r) => r.status === "hold") ||
      [...blockedDomains].some((d) => host === d || host.endsWith("." + d));
    const hold =
      group.some((r) => (byName.get(key(r.name))?.size || 0) > 1) ||
      conflicts ||
      group.some((r) => r.group && (byGroup.get(key(r.group)) || 0) > 1) ||
      matches.some((m) => m.flags.length > 0);
    const buyers = waterfall(contactsByHost.get(host) || [], asOf, blocked);
    const selected = input.edits.filter((e) => e.domain === host);
    if (selected.length > 1)
      throw Error("Choose one current outreach contact per account");
    const buyer = buyers.find(
      (p) =>
        (p.role === "buyer" || p.role === "champion") &&
        (!selected.length || key(p.name) === key(selected[0].person)),
    );
    const scoring = score(
      a,
      input.signals.filter((s) => s.domain === host),
      asOf,
      input,
      !!buyer,
    );
    const counted = scoring.evidence
      .filter((e) => e.points > 0)
      .sort((x, y) => y.points - x.points);
    const flags: string[] = [];
    if (suppressed) flags.push("Protected or held account");
    if (hold) flags.push("Resolve identity, group or relationship");
    if (!buying.includes(a.segment))
      flags.push("Separate research or referral route");
    if (a.status !== "verified" || !fresh(asOf, a.checked, 30))
      flags.push("Refresh company evidence");
    if (relations.length && !a.group) flags.push("Review related companies");
    if (!buyer) flags.push("Confirm buyer and role");
    if (!counted.length) flags.push("Find a current signal");
    if (!crmCurrent) flags.push("Refresh both CRM sources and exclusions");
    if (
      selected.length &&
      !counted.some(
        (e) => e.source === selected[0].source && e.at === selected[0].at,
      )
    )
      flags.push("Review stale outreach evidence");
    const ownerVersion = hash([host, matches]);
    const reviews = input.ownerReviews.filter((r) => r.domain === host);
    const ownerReview = reviews.at(-1);
    const needsOwner =
      !!(matches.length || reviews.length) &&
      !(
        ownerReview?.state === "clear" &&
        ownerReview.version === ownerVersion &&
        fresh(asOf, ownerReview.checked, 7)
      );
    if (needsOwner) flags.push("Check with the account owner");
    const ready = flags.length === 0;
    const email = buyer?.workEmail;
    const channels = (["email", "meta", "google", "linkedin"] as const).filter(
      (c) => ready && email && allowed(input, email, host, c, asOf),
    );
    const action = suppressed
      ? "Account owner review"
      : hold
        ? "Resolve identity"
        : needsOwner
          ? "Check with the account owner"
          : flags[0] ||
            (!email
              ? "Verify work email"
              : !channels.length
                ? "Check channel permissions"
                : "Review outreach");
    return {
      ...a,
      id: "acct-" + hash(host).slice(0, 16),
      ...scoring,
      flags,
      suppressed,
      hold,
      needsOwner,
      ownerVersion,
      ready,
      channels,
      action,
      buyers,
      buyer,
      contacts: buyers.length,
      crm: matches,
      relations,
      warm: [
        ...new Set([
          ...group.flatMap((x) => x.warmPath || []),
          ...(links.get(host) || []),
        ]),
      ],
      sources: group.map((x) => ({
        checked: x.checked,
        fact: x.fact,
        source: x.source,
        status: x.status,
      })),
      signal: selected.length
        ? (counted.find(
            (e) => e.source === selected[0].source && e.at === selected[0].at,
          ) ?? counted[0])
        : counted[0],
      draftable:
        !suppressed &&
        !hold &&
        (!relations.length || !!a.group) &&
        buying.includes(a.segment) &&
        a.status === "verified" &&
        fresh(asOf, a.checked, 30) &&
        !!counted.length,
    };
  });
  return {
    excluded: result.filter((a) => !a.music).length,
    accounts: result
      .filter((a) => a.music)
      .sort(
        (a, b) =>
          Number(a.suppressed) - Number(b.suppressed) ||
          Number(b.ready) - Number(a.ready) ||
          b.rank - a.rank ||
          a.domain.localeCompare(b.domain),
      ),
    missing,
    unjoined: [...contactsByHost.keys()].filter((h) => !groups.has(h)),
    unmatchedSignals: input.signals.filter((s) => !groups.has(s.domain)).length,
  };
}
export type Ranked = ReturnType<typeof mapAccounts>["accounts"][number];
