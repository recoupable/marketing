import { ui } from "./state.js";
import { review, box, state, sub, safe, button } from "./format.js";
function editor(id, version, newsItem = false) {
  ui.detail = { id, version };
  const previous = review(id);
  return box(
    newsItem ? "Evidence review" : "Editorial review",
    `<p>${state(id)} ${sub("Version " + version.slice(0, 12))}</p>
 <label>Reviewer<input id="reviewer" autocomplete="off" maxlength="100" value="${safe(ui.reviewer || previous?.reviewer)}"></label>
 <label>${newsItem ? "Verified fact, in your own words" : "Review notes"}<textarea rows="3" maxlength="1500" id="notes">${safe(previous?.note)}</textarea></label>
 <div class="row">${button(newsItem ? "Use verified fact" : "Accept draft", "review", "accepted")}${button("Request edit", "review", "rework")}${button("Decline", "review", "declined")}</div>
 <small id="problem" role="alert"></small>`,
    "Save reviews to a local file and import it with the private CLI. This does not send, publish, upload or approve spend.",
  );
}

export { editor };
