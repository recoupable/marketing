import type { Store } from "../storage.ts";
import type { Input } from "../schema.ts";
export type Refresh = {
  attio?: boolean;
  web?: boolean;
  evidence?: boolean;
  graphed?: boolean;
  jobs?: boolean;
  posts?: boolean;
  insights?: boolean;
  press?: boolean;
  payments?: boolean;
};
export type Env = Record<string, string | undefined>;
export interface ReadContext {
  dir: Store;
  asOf: string;
  flags: Refresh;
  env: Env;
  now: Date;
  input: Input;
  staged: Map<string, unknown>;
  get: (name: string) => unknown;
  need: (name: string) => string;
  demo: boolean;
}
