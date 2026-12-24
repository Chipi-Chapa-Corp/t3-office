const COMES_BACK_FOR = 5_000;
const MENUS = ":is(.floating-hud, .floating-new-task-pill, .equipped-gear-hud)";
const RULES = `
${MENUS} { transition: opacity 0.5s; }
.floating-hud::after { content: ""; position: absolute; inset: -2rem -20vw 0; z-index: -2; }
body:not(:has(${MENUS}:is(:hover, :focus-within))) ${MENUS} { opacity: 0; transition: opacity 1.4s; }
.world-tag-player { visibility: hidden; }
.world-tag:has(kbd) > div { opacity: 0.55; scale: 0.8; }
`;

export class Quiet {
  readonly #sheet = new CSSStyleSheet();
  #isKept = false;
  #back = 0;

  constructor() {
    this.#sheet.replaceSync(RULES);
  }

  keep(isQuiet: boolean): void {
    if (this.#isKept === isQuiet) return;
    this.#isKept = isQuiet;
    if (isQuiet) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, this.#sheet];
      window.addEventListener("keydown", this.#show);
    } else {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== this.#sheet);
      window.removeEventListener("keydown", this.#show);
      window.clearTimeout(this.#back);
      this.#sheet.disabled = false;
    }
  }

  readonly #show = ({ key }: KeyboardEvent): void => {
    if (key !== "Escape") return;
    this.#sheet.disabled = true;
    window.clearTimeout(this.#back);
    this.#back = window.setTimeout(() => (this.#sheet.disabled = false), COMES_BACK_FOR);
  };
}
