import { z } from "zod";
const value = z.looseObject({
  status: z.object({ title: z.string() }).nullish(),
  option: z.object({ title: z.string() }).nullish(),
  value: z.unknown().optional(),
  full_name: z.string().nullish(),
  currency_value: z.number().nullish(),
  currency_code: z.string().nullish(),
  email_address: z.string().nullish(),
  target_record_id: z.string().nullish(),
  referenced_actor_id: z.string().nullish(),
  domain: z.string().nullish(),
  interacted_at: z.string().nullish(),
});
type Fields = Record<string, z.output<typeof value>[]>;
const fields = z.record(z.string(), z.array(value));
export const record = z.object({
  id: z.object({ record_id: z.string() }),
  values: fields,
  created_at: z.string(),
});
export const entry = z.object({
  id: z.object({ entry_id: z.string() }),
  parent_record_id: z.string(),
  parent_object: z.string(),
  created_at: z.string(),
  entry_values: fields,
});
export const task = z.object({
  id: z.object({ task_id: z.string() }),
  is_completed: z.boolean(),
  deadline_at: z.string().nullable(),
  linked_records: z.array(z.object({ target_record_id: z.string() })),
});
export const note = z.object({
  id: z.object({ note_id: z.string() }),
  title: z.string().nullish(),
  parent_record_id: z.string(),
  parent_object: z.string(),
  created_at: z.string(),
  content_plaintext: z.string().nullish(),
});
export const read = (v: Fields, f: string) => {
  const x = v[f]?.[0];
  return (
    x?.option?.title ??
    x?.status?.title ??
    x?.full_name ??
    x?.target_record_id ??
    x?.referenced_actor_id ??
    x?.interacted_at ??
    (typeof x?.value === "string" ? x.value : undefined)
  );
};
export const refs = (v: Fields, f: string) =>
  (v[f] || []).flatMap((o) => (o.target_record_id ? [o.target_record_id] : []));
