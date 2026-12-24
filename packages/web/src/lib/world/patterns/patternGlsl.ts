import { CLOTHS, KEEPSAKE_SIZE } from "./dressings.ts";
import { LONG_WALL } from "./murals.ts";
import { ROOM, SET_SIZE } from "./rooms.ts";
import { MURALS, PICTURES } from "./sheet.ts";

const PICTURE_TEXELS = Math.round(PICTURES.size * 0.234);

export const PICTURES_GLSL = `
uniform sampler2DArray uPictures;
uniform sampler2DArray uMurals;

float pictureLod(float px) { return log2(px * ${PICTURE_TEXELS}.0); }

vec4 pictureAt(vec2 at, float layer, float lod) {
  vec4 seen = textureLod(uPictures, vec3(at, layer), lod);
  return vec4(seen.rgb * seen.rgb, seen.a);
}

vec4 clothAt(float which, vec2 at, float lod) {
  return pictureAt(vec2((which + clamp(at.x, 0.02, 0.98)) / ${CLOTHS}.0, clamp(at.y, 0.004, 0.996) * 0.5), ${PICTURES.dressings}.0, lod);
}

vec4 keepsakeAt(float which, vec2 at, float lod) {
  vec2 cell = vec2(mod(which, 4.0), 2.0 + floor(which / 4.0));
  return vec4(1.0, 1.0, 1.0, step(0.0, at.y)) * pictureAt((cell + clamp(at / ${KEEPSAKE_SIZE} + vec2(0.5, 0.0), 0.01, 0.99)) * 0.25, ${PICTURES.dressings}.0, lod);
}

vec4 furnitureAt(float which, vec2 at, float lod) {
  vec2 cell = vec2(mod(which, 2.0), floor(which / 2.0));
  return vec4(1.0, 1.0, 1.0, step(0.0, at.y)) * pictureAt((cell + clamp(at / ${SET_SIZE} + vec2(0.5, 0.0), 0.01, 0.99)) * 0.5, ${PICTURES.furnishings}.0, lod);
}

vec3 muralAt(vec2 uv, vec2 size, float seed, float px) {
  vec2 at = seed == 0.0 ? vec2(fract(uv.x / ${LONG_WALL}), uv.y / size.y) : uv / size;
  float which = step(0.001, seed) + step(0.7, seed) + step(0.85, seed);
  vec3 seen = textureLod(uMurals, vec3(at, which), log2(px * ${MURALS.size}.0 / min(size.x, ${LONG_WALL}))).rgb;
  return seen * seen * 0.94;
}

vec2 projected(vec2 at, vec2 halfRoom, float deep) {
  return at / halfRoom * (0.5 * ${ROOM.focus.toFixed(1)} / (${ROOM.focus.toFixed(1)} + deep)) + 0.5;
}
`;
