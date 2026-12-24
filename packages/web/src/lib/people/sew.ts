import type { Look } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import { makeExtras } from "./accessories.ts";
import { makeBottom } from "./bottoms.ts";
import { coverOf, makeCoat } from "./coats.ts";
import { makeHead } from "./face.ts";
import { BONES, Form, type PackedFigure } from "./form.ts";
import { makeHair } from "./hair.ts";
import { isUnder, makeHat } from "./hats.ts";
import { makeShoes, makeSocks } from "./shoes.ts";
import { makeTop } from "./tops.ts";

export function dressForm(form: Form, body: Body, hasHat = false, isShoeless = false): void {
  const { hat, hatColor } = body.look;
  const ownHat = hasHat || hat === "none" ? null : hat;
  form.covered(ownHat ? isUnder(ownHat) : () => false, () => {
    makeHead(form, body);
    makeHair(form, body, hasHat ? "borrowed" : ownHat);
  });
  if (ownHat) makeHat(form, ownHat, hatColor);
  form.covered(coverOf(body), () => {
    makeTop(form, body);
    makeBottom(form, body);
  });
  (isShoeless ? makeSocks : makeShoes)(form, body);
  makeCoat(form, body);
  makeExtras(form, body, hasHat || ownHat !== null);
}

export function sewFigure(look: Look, hasHat = false, isShoeless = false): PackedFigure {
  const form = new Form(BONES);
  dressForm(form, shapeBody(look), hasHat, isShoeless);
  return form.build();
}
