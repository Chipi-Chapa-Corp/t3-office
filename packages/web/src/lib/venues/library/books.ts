import type { Book } from "./wing/tongue.ts";
import alice from "./books/alice.txt?raw";
import carol from "./books/christmas-carol.txt?raw";
import frankenstein from "./books/frankenstein.txt?raw";
import huckleberry from "./books/huckleberry-finn.txt?raw";
import eyre from "./books/jane-eyre.txt?raw";
import leagues from "./books/leagues.txt?raw";
import moby from "./books/moby-dick.txt?raw";
import sherlock from "./books/sherlock-holmes.txt?raw";
import machine from "./books/time-machine.txt?raw";
import treasure from "./books/treasure-island.txt?raw";
import cities from "./books/two-cities.txt?raw";

export const BOOKS = [
  { name: "alice", title: "Alice’s Adventures in Wonderland", author: "Lewis Carroll", text: alice, opening: 7 },
  { name: "moby", title: "Moby-Dick", author: "Herman Melville", text: moby, opening: 3 },
  { name: "carol", title: "A Christmas Carol", author: "Charles Dickens", text: carol, opening: 6 },
  { name: "eyre", title: "Jane Eyre", author: "Charlotte Brontë", text: eyre, opening: 10 },
  { name: "huckleberry", title: "Adventures of Huckleberry Finn", author: "Mark Twain", text: huckleberry, opening: 5 },
  { name: "machine", title: "The Time Machine", author: "H. G. Wells", text: machine, opening: 9 },
  { name: "sherlock", title: "The Adventures of Sherlock Holmes", author: "Arthur Conan Doyle", text: sherlock, opening: 8 },
  { name: "treasure", title: "Treasure Island", author: "Robert Louis Stevenson", text: treasure, opening: 4 },
  { name: "frankenstein", title: "Frankenstein", author: "Mary Shelley", text: frankenstein, opening: 6 },
  { name: "leagues", title: "Twenty Thousand Leagues Under the Sea", author: "Jules Verne", text: leagues, opening: 8 },
  { name: "cities", title: "A Tale of Two Cities", author: "Charles Dickens", text: cities, opening: 6 },
] as const satisfies readonly (Book & { title: string; author: string })[];
