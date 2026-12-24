import { decodeLook } from "@t3-office/protocol";
import { type Body, shapeBody } from "./anatomy.ts";
import { makeBottom } from "./bottoms.ts";
import { makeHead } from "./face.ts";
import { Form, type PackedFigure } from "./form.ts";
import { makeHair } from "./hair.ts";
import { makeShoes } from "./shoes.ts";
import { makeTop } from "./tops.ts";

export function dressForm(form: Form, body: Body): void {
  makeHead(form, body);
  makeHair(form, body);
  makeTop(form, body);
  makeBottom(form, body);
  makeShoes(form, body);
}

export function sewFigure(lookCode: string): PackedFigure {
  const form = new Form();
  dressForm(form, shapeBody(decodeLook(lookCode)));
  return form.build();
}
