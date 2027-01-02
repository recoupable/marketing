import { pending, asOf, report, $, ui } from "./state.js";
import { dialog, close } from "./dialog.js";
import { box } from "./format.js";
import { nav } from "./navigation.js";
function download() {
  if (!pending.size) {
    dialog(
      box(
        "Save decisions",
        "<p>Open News, Studio or Audiences, review an item and choose a decision. Saving creates a local JSON file. No network request is sent.</p>",
      ),
    );
    return;
  }
  const blob = new Blob([JSON.stringify([...pending.values()], null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "reviews-" + asOf + "-" + report.version.slice(0, 8) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $("notice").textContent =
    "Import the downloaded file with the review command.";
  setTimeout(() => {
    $("notice").textContent = "";
  }, 5000);
}
function recordReview(id) {
  ui.reviewer = $("reviewer").value.trim();
  const note = $("notes").value.trim();
  if (
    ui.detail.id.startsWith("news-") &&
    id === "accepted" &&
    note.trim().length < 12
  ) {
    $("problem").textContent =
      "Add a verified fact before confirming the signal.";
    $("notes").focus();
    return;
  }
  if (ui.reviewer.length < 2) {
    $("problem").textContent = "Add the reviewer name.";
    $("reviewer").focus();
    return;
  }
  const y = window.scrollY;
  pending.set(ui.detail.id, {
    ...ui.detail,
    state: id,
    at: new Date().toISOString(),
    reviewer: ui.reviewer,
    note,
  });
  $("export").textContent = "Save reviews (" + pending.size + ")";
  close();
  nav(ui.current);
  window.scrollTo(0, y);
}

export { download, recordReview };
