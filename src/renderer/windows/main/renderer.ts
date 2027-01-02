import "~assets/app.css";
import "./main-shell.css";
import { mountMainShell } from "./main-shell";

const root = document.getElementById("app");
if (root !== null) {
  const dispose = mountMainShell(root);
  window.addEventListener("pagehide", dispose, { once: true });
}
