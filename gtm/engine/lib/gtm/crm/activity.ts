import { websitePath } from "./websitePath.ts";
import { task, note } from "./fields.ts";
import type { Pages } from "./transport.ts";
export async function readActivity(pages: Pages, kind: "team" | "sales") {
  const tasks = (
    await pages(
      "tasks",
      task,
      (r) => ({
        id: r.id.task_id,
        linked: r.linked_records.map((x) => x.target_record_id),
        done: r.is_completed,
        due: r.deadline_at?.slice(0, 10),
      }),
      (r) => r.id.task_id,
      100,
    )
  ).filter((t) => !t.done);
  // Only retain typed website receipts. Never persist free text, note bodies or contact details from a message.
  const website =
    kind === "team"
      ? (
          await pages(
            "notes",
            note,
            (r) => {
              if (r.parent_object !== "people") return;
              const title = r.title || "";
              const type: "inquiry" | "signup" | "roi" | "audit" | undefined =
                title.startsWith("Advisory Inquiry:")
                  ? "inquiry"
                  : title === "Website Signup"
                    ? "signup"
                    : title === "ROI Calculator"
                      ? "roi"
                      : title.startsWith("AI Readiness Audit")
                        ? "audit"
                        : undefined;
              if (!type) return;
              const body = r.content_plaintext || "";
              const tags = (label: string) =>
                body
                  .split("\n")
                  .filter((line) => line.startsWith(label))
                  .map((line) => line.slice(label.length).trim())
                  .filter((x) => /^[a-zA-Z0-9= .;_…-]{1,510}$/.test(x));
              const ids = tags("Submission ID:").filter((s) =>
                /^[a-f0-9-]{12,128}$/i.test(s),
              );
              const first = tags("First visit source:"),
                latest = tags("Latest visit source:");
              return {
                id: r.id.note_id,
                person: r.parent_record_id,
                at: r.created_at,
                type,
                submission: ids.length === 1 ? ids[0] : undefined,
                first: first.length === 1 ? first[0] : undefined,
                latest: latest.length === 1 ? latest[0] : undefined,
                campaign: tags("UTM campaign:").at(-1),
                path: websitePath(body),
              } as const;
            },
            (r) => r.id.note_id,
            50,
          )
        ).filter((r) => r !== undefined)
      : [];
  return { tasks, website };
}
