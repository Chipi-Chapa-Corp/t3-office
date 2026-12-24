import type { Look } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import { makeExtras } from "./accessories.ts";
import { makeBottom } from "./bottoms.ts";
import { coverOf, makeCoat } from "./coats.ts";
import { makeHead } from "./face.ts";
import { BONES, Form, type PackedFigure } from "./form.ts";
import { makeHair } from "./hair.ts";
import { isUnder, makeHat } from "./hats.ts";
import { makeLivery, makeWhiskers } from "./livery.ts";
import { makeShoes, makeSocks } from "./shoes.ts";
import { makeTop } from "./tops.ts";

export function dressForm(form: Form, body: Body, hasHat = false, isShoeless = false, isOnDuty = false): void {
  const { hat, hatColor, topColor } = body.look;
  const ownHat = isOnDuty ? "service" : hasHat || hat === "none" ? null : hat;
  form.covered(ownHat ? isUnder(ownHat) : () => false, () => {
    makeHead(form, body);
    makeHair(form, body, hasHat ? "borrowed" : ownHat);
    if (isOnDuty) makeWhiskers(form, body);
  });
  if (ownHat) makeHat(form, ownHat, isOnDuty ? topColor : hatColor);
  form.covered(coverOf(body), () => {
    (isOnDuty ? makeLivery : makeTop)(form, body);
    makeBottom(form, body);
  });
  (isShoeless ? makeSocks : makeShoes)(form, body);
  makeCoat(form, body);
  makeExtras(form, body, hasHat || ownHat !== null);
}

export function sewFigure(look: Look, hasHat = false, isShoeless = false, isOnDuty = false): PackedFigure {
  const form = new Form(BONES);
  dressForm(form, shapeBody(look), hasHat, isShoeless, isOnDuty);
  return form.build();
}
