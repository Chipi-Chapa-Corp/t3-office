import { App } from "./App.tsx";
import { startApp } from "./lib/liveUpdate.tsx";
import "./index.css";

export function showOffice(entryUrl: string): void {
  if (window.__T3_OFFICE_HOT__) window.__T3_OFFICE_HOT__.registerApp?.(App);
  else startApp(document.getElementById("root")!, App, entryUrl);
}
