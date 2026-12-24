import { type Look, lookOfIdentity } from "@t3-office/protocol";

const PLAIN = { ...lookOfIdentity("model"), outer: "none", scarf: "none", bag: "none", headphones: "none", pin: "none", hat: "none", sleeves: "down", cuffs: "down", print: "none" } as Look;
export const LOOKS: Readonly<Record<string, Look>> = {
  tee: { ...PLAIN, top: "tee", bottom: "jeans", build: "medium", hair: "crop" },
  puffer: { ...PLAIN, top: "hoodie", bottom: "jeans", build: "broad", outer: "puffer", bag: "backpack", hair: "crop", height: "tall" },
  skirt: { ...PLAIN, top: "tee", bottom: "skirt", build: "slight", outer: "denim", hair: "long", height: "petite" },
  raincoat: { ...PLAIN, top: "dress", bottom: "jeans", build: "curvy", outer: "raincoat", scarf: "knitted", bag: "satchel", hair: "ponytail" },
  apron: { ...PLAIN, top: "knit", bottom: "chinos", build: "sturdy", outer: "apron", hair: "afro" },
};
