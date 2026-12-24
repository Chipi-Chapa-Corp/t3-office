import { CLOTHS, KEEPSAKE_SIZE } from "./dressings.ts";
import { LONG_WALL } from "./murals.ts";
import { ROOM, SET_SIZE } from "./rooms.ts";
import { PICTURES, WEAVES } from "./sheet.ts";
import { BRICKWORK, EDGE_RAMP, NOISE_CELLS, TONE_RANGE } from "./weaves.ts";

const PICTURE_TEXELS = Math.round(PICTURES.size * 0.234);

export const WEAVES_GLSL = `
uniform sampler2DArray uWeaves;
const vec3 BRICKWORK = vec3(${(1 / BRICKWORK.width).toFixed(6)}, ${(1 / BRICKWORK.height).toFixed(6)}, ${WEAVES.brick}.0);
const float BRICK_TEXELS = ${(WEAVES.size / BRICKWORK.width).toFixed(1)};

float sharpened(float edge, float px, float texels) {
  return clamp((edge - 0.5) * max(1.0, ${(EDGE_RAMP / 2).toFixed(1)} / (px * texels)) + 0.5, 0.0, 1.0);
}

vec3 bricks(vec3 base, vec2 laid, float px) {
  float tone = laid.r * ${TONE_RANGE.toFixed(1)};
  vec3 brick = base * tone * mix(vec3(1.0), vec3(0.9, 0.96, 1.06), smoothstep(1.06, 1.08, tone));
  float widened = px * ${(0.5 * WEAVES.size / BRICKWORK.width / EDGE_RAMP).toFixed(1)} * (1.0 - smoothstep(0.02, 0.07, px));
  return mix(brick, base * 1.18 + 0.05, 0.7 * sharpened(laid.g + widened, px, BRICK_TEXELS));
}

float cloudAt(vec2 p, float lod) {
  return textureLod(uWeaves, vec3(p / ${NOISE_CELLS}.0, ${WEAVES.noise}.0), lod).r;
}
`;

export const PICTURES_GLSL = `
uniform sampler2DArray uPictures;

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
  return pictureAt(at, ${PICTURES.murals}.0 + which, log2(px * ${PICTURES.size}.0 / min(size.x, ${LONG_WALL}))).rgb * 0.94;
}

vec2 projected(vec2 at, vec2 halfRoom, float deep) {
  return at / halfRoom * (0.5 * ${ROOM.focus.toFixed(1)} / (${ROOM.focus.toFixed(1)} + deep)) + 0.5;
}
`;
