import type { Crm } from "../attio.ts";
export function taskStatus(s: Crm, asOf: string) {
  return function ticket(id: string) {
    const open = s.tasks.filter((t) => !t.done && t.linked.includes(id));
    const due = open.flatMap((t) => (t.due ? [t.due] : [])).sort()[0];
    return {
      tasks: open.length,
      due,
      attention: !open.length
        ? "No linked task"
        : !due
          ? "Set a due date"
          : due < asOf
            ? "Overdue"
            : "Scheduled",
    };
  };
}

export function relatedTasks(
  workspace: Crm,
  deal: Crm["deals"][number],
  link: (object: string, id: string) => string,
) {
  return workspace.tasks
    .flatMap((task) => {
      if (task.done || task.linked.includes(deal.id)) return [];
      const person = task.linked.find((id) => deal.people.includes(id));
      const company =
        deal.company && task.linked.includes(deal.company)
          ? deal.company
          : undefined;
      if (!person && !company) return [];
      // A contact or company link can explain a missing deal task. Do not carry over task text.
      const contact = person && workspace.people.some((p) => p.id === person);
      return [
        {
          due: task.due,
          record: contact ? "contact" : company ? "company" : "related record",
          url: contact
            ? link("person", person)
            : company
              ? link("company", company)
              : undefined,
        },
      ];
    })
    .sort((x, y) => (x.due ?? "9999").localeCompare(y.due ?? "9999"));
}
