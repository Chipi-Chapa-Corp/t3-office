import type { Look } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import { makeExtras } from "./accessories.ts";
import { makeBottom } from "./bottoms.ts";
import { coverOf, makeCoat } from "./coats.ts";
import { makeHead } from "./face.ts";
import { Form, type PackedFigure } from "./form.ts";
import { makeHair } from "./hair.ts";
import { makeShoes } from "./shoes.ts";
import { makeTop } from "./tops.ts";

export function dressForm(form: Form, body: Body, hasHat = false): void {
  makeHead(form, body);
  makeHair(form, body, hasHat);
  form.covered(coverOf(body), () => {
    makeTop(form, body);
    makeBottom(form, body);
  });
  makeShoes(form, body);
  makeCoat(form, body);
  makeExtras(form, body, hasHat);
}

export function sewFigure(look: Look, hasHat = false): PackedFigure {
  const form = new Form();
  dressForm(form, shapeBody(look), hasHat);
  return form.build();
}
