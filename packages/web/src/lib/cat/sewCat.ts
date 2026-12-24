import { Form, type PackedFigure } from "../people/form.ts";
import { CAT_BONES } from "./anatomy.ts";
import { meltCat } from "./body.ts";
import { calico } from "./coat.ts";
import { sewDetails } from "./face.ts";

export function sewCat(): PackedFigure {
  const form = new Form(CAT_BONES);
  form.weld(meltCat(), "fur", calico);
  sewDetails(form);
  return form.build();
}
