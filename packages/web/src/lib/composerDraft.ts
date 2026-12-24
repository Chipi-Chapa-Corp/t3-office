export interface ComposerDraftContent {
  readonly text: string;
  readonly tentativeVoice: string;
}

export class ComposerDraft {
  #content: ComposerDraftContent = { text: "", tentativeVoice: "" };
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly read = (): ComposerDraftContent => this.#content;

  setText(text: string): void {
    this.#write({ ...this.#content, text });
  }

  setTentativeVoice(tentativeVoice: string): void {
    this.#write({ ...this.#content, tentativeVoice });
  }

  #write(next: ComposerDraftContent): void {
    if (next.text === this.#content.text && next.tentativeVoice === this.#content.tentativeVoice) return;
    this.#content = next;
    for (const listener of this.#listeners) listener();
  }
}
