import type { Vec } from "../../world/sculptor.ts";
import type { Guest, LiveRoom } from "../venue.ts";
import { BOOKS } from "./books.ts";
import { HER_BOOK_AT, HER_PLACE, INKWELL_AT, PENCILS_AT, type RotundaPart } from "./furnishRotunda.ts";
import { HerSentence } from "./herSentence.ts";
import { breakLines, type Draw, LEAF_WIDTH, MARGIN, OpenBook, TINTS } from "./page.ts";
import { poseOfReading, readingAt } from "./reading.ts";
import { ROTUNDA } from "./rotunda.ts";
import { written } from "./wing/sentence.ts";
import { chainPull, murmur, pageTurn } from "./wing/sounds.ts";
import { Tongue } from "./wing/tongue.ts";

const GONE: Vec = [0, -30, ROTUNDA.out];
const OUT_OF_SIGHT = -0.2;
const FACE = `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
const TOP = 100;
const LEADING = 46;

export class Librarian {
  readonly #room: LiveRoom<RotundaPart>;
  readonly #hers: HerSentence;
  readonly #book = new OpenBook(HER_BOOK_AT, 0, 0.6, 0.66);
  #pencilled = 0;
  #murmured = 0;
  #isGone = true;

  constructor(room: LiveRoom<RotundaPart>) {
    this.#room = room;
    this.#hers = new HerSentence(room.notes, new Tongue(BOOKS));
    room.hang(this.#book);
  }

  step(clock: number, you: Guest | undefined): void {
    const { words, isDone, lastAt } = this.#hers.page;
    const mayWrite = you !== undefined && this.#hers.mayWrite(you.id, clock * 1000);
    const offers = mayWrite ? this.#hers.offers : [];
    const pencilled = mayWrite ? offers[this.#pencilled % offers.length]! : null;
    const sentence = written(words);
    const spoken = isDone ? this.#readAloud(sentence.split(" "), clock - lastAt! / 1000, you) : Infinity;
    this.#book.show(`${sentence}|${pencilled}|${spoken}`, this.#page(sentence, spoken, isDone ? "It is finished." : mayWrite ? "How does it go on?" : "One word a day.", pencilled));
    if (pencilled) this.#offerWriting(offers);
    this.#hers.turnOver(clock * 1000);
  }

  #readAloud(words: readonly string[], since: number, you: Guest | undefined): number {
    const { direct, play } = this.#room;
    const { spoken, isOver } = readingAt(words.length, since);
    if (spoken > this.#murmured && !isOver) play(murmur(words[spoken - 1]!), HER_BOOK_AT);
    this.#murmured = spoken;
    if (!isOver) this.#isGone = false;
    else if (!you || this.#isBehind(you)) this.#isGone = true;
    if (this.#isGone) direct(GONE, poseOfReading(0, 0));
    else direct(HER_PLACE, poseOfReading(isOver ? 0 : since, spoken));
    return spoken;
  }

  #isBehind({ at, facing }: Guest): boolean {
    const [across, out] = [HER_PLACE[0] - at[0], HER_PLACE[2] - at[2]];
    return across * Math.sin(facing) + out * Math.cos(facing) < OUT_OF_SIGHT * Math.hypot(across, out);
  }

  #page(sentence: string, spoken: number, remark: string, pencilled: string | null): Draw {
    return (pen) => {
      const width = LEAF_WIDTH - MARGIN.side * 2;
      pen.textAlign = "left";
      pen.font = `34px ${FACE}`;
      const measure = (text: string) => pen.measureText(text).width;
      let read = 0;
      breakLines(sentence, measure, width).forEach((line, i) => {
        const words = line.split(" ");
        const aloud = words.slice(0, Math.max(0, spoken - read)).join(" ");
        read += words.length;
        pen.fillStyle = TINTS.faint;
        pen.fillText(line, MARGIN.side, TOP + i * LEADING);
        pen.fillStyle = TINTS.ink;
        pen.fillText(aloud, MARGIN.side, TOP + i * LEADING);
      });
      pen.textAlign = "center";
      const middle = LEAF_WIDTH * 1.5;
      pen.font = `italic 27px ${FACE}`;
      pen.fillStyle = TINTS.faint;
      pen.fillText(remark, middle, 150);
      if (!pencilled) return;
      pen.font = `italic 74px ${FACE}`;
      pen.fillStyle = TINTS.pencil;
      pen.fillText(pencilled, middle, 340, width);
    };
  }

  #offerWriting(offers: readonly string[]): void {
    const { offer, play } = this.#room;
    offer({
      at: PENCILS_AT,
      verb: "Another word",
      press: () => {
        this.#pencilled = (this.#pencilled + 1) % offers.length;
        play(pageTurn, HER_BOOK_AT);
      },
    });
    offer({
      at: INKWELL_AT,
      verb: `Write “${offers[this.#pencilled % offers.length]!}”`,
      press: () => {
        this.#hers.add(this.#pencilled % offers.length);
        this.#pencilled = 0;
        play(chainPull, INKWELL_AT);
      },
    });
  }
}
