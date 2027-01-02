type NextStep = {
  rank: number;
  attention: string;
  due?: string;
  related: { due?: string }[];
};
export function salesPriority(a: NextStep, b: NextStep) {
  const due = (x: NextStep) => x.due ?? x.related[0]?.due ?? "9999";
  return (
    b.rank - a.rank ||
    Number(b.attention === "Overdue") - Number(a.attention === "Overdue") ||
    due(a).localeCompare(due(b))
  );
}
