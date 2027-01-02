import { $, ui } from "./state.js";
const close = () => {
  $("detail").close();
  ui.detail = null;
};
function dialog(body) {
  $("body").innerHTML = body;
  $("detail").showModal();
  $("detail").scrollTop = 0;
}

export { dialog, close };
