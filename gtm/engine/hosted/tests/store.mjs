import { randomBytes, randomUUID } from "node:crypto";
import { vault, Conflict } from "../service/vault.mjs";
export const secret = () => randomBytes(32).toString("hex");
export function scratch() {
  const key = secret(),
    objects = new Map();
  const storage = {
    async read(name) {
      return objects.get(name) ?? null;
    },
    async write(name, buffer, expected) {
      if ((objects.get(name)?.tag ?? null) !== expected) throw new Conflict();
      const tag = randomUUID();
      objects.set(name, { tag, buffer });
      return tag;
    },
    async drop(name, expected) {
      if (objects.get(name)?.tag !== expected) throw new Conflict();
      objects.delete(name);
    },
  };
  return { store: vault(storage, key), objects, storage, key };
}
