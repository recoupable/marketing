import { views, nav } from "./navigation.js";
import { accounts, $, ui } from "./state.js";
import { close } from "./dialog.js";
import { account } from "./account.js";
export function openTab() {
  if ($("detail").open) close();
  $("notice").textContent = "";
  const [name, identifier] = location.hash.slice(1).split("/");
  ui.page = 0;
  nav(Object.hasOwn(views, name) ? name : "Today");
  if (name !== "Accounts" || !identifier) return;
  const match = accounts.find((row) => row.id === identifier);
  if (match) account(match);
  else
    $("notice").textContent =
      "That account is no longer in the current research. Check the latest map.";
}
