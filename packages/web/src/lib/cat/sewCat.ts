import { Form, type PackedFigure } from "../people/form.ts";
import { blend } from "../world/sculptor.ts";
import { CAT_BONES } from "./anatomy.ts";
import { meltCat } from "./body.ts";
import { calico } from "./coat.ts";
import { sewEarsAndPads } from "./ears.ts";
import { sewFace } from "./face.ts";

const HOLLOW = 0x4a3440;

export function sewCat(): PackedFigure {
  const form = new Form(CAT_BONES);
  const body = meltCat();
  form.weld(body, "hair", (vertex) => blend(calico(body.points[vertex]!, body.normals[vertex]!), HOLLOW, body.crevice[vertex]! * 0.3));
  sewFace(form);
  sewEarsAndPads(form);
  return form.build();
}
