import type { Path } from "./sentence.ts";

const WORDS = {
  sea: "sea seas ocean ship ships sail sailor sailors seaman seafaring voyage water watery waters boat salt river stream whale deck decks mast surf surface captain coast pacific atlantic island reef rock swim wharves pool tide shore monster fish",
  night: "night nights dark darkness sleep sleepy asleep dream dreams dreamy nightmares blind shut shutting closed star stars moon evening late to-night shadow shadows phantoms black",
  cold: "cold snow frost frosty winter wintry north northern bleak ice icy norway greenland archangel christmas november nipped blew drizzly fog foggy rain arctic",
  fire: "fire warm hot candle candles coal burning burnt burned burnt glow lamp lamps light bright sun sunshine golden brightened summer june smoke pipe broiled heat gold ruddy",
  small: "small smaller little tiny low short least less inches mouse trifle narrow door-nail key drop bottle thimble",
  tall: "large larger great vast immense long tall high heights above deep deepest world universal enormous huge aloft heaven heavens sky cliffs mountains whole",
  old: "old older dead death grave buried funeral mourner churchyard haunted ghost spirits past ancient centuries history widow marley marley’s forgotten worn dust",
  quiet: "nothing nobody never none silent silence quiet solitary alone empty blank without still slowly lost away no not",
  green: "garden gardens green field fields meadow meadows flowers flower-beds trees leaves leaf rabbit rabbit-hole hedge grass country daisies shrubbery grow growing spring orchard woods wood",
  time: "time times time-dimension hour hours minutes moment clock o’clock watch year years month months week day days yesterday to-morrow morning afternoon when always ever existence",
  many: "many thousand thousands hundred crowds crowd people several everything everybody all every scores dozen both society passengers pages books",
} as const;

export type Theme = keyof typeof WORDS;
export type Mood = Readonly<Record<Theme, number>>;

export const THEMES = Object.keys(WORDS) as Theme[];

const FADE = 0.88;
const THEMES_OF = new Map<string, Theme[]>();
for (const theme of THEMES) {
  for (const word of WORDS[theme].split(" ")) {
    THEMES_OF.set(word, [...(THEMES_OF.get(word) ?? []), theme]);
  }
}

export const CALM = Object.fromEntries(THEMES.map((theme) => [theme, 0])) as Record<Theme, number>;

export function moodOf(path: Path): Mood {
  return path.reduce<Mood>((before, word) => {
    const now = Object.fromEntries(
      THEMES.map((theme) => [theme, before[theme] * FADE]),
    ) as Record<Theme, number>;
    for (const theme of THEMES_OF.get(word.toLowerCase()) ?? []) now[theme] = 1;
    return now;
  }, CALM);
}
