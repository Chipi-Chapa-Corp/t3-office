import { CLOTHS, KEEPSAKES } from "./patterns/dressings.ts";
import { ROOM } from "./patterns/rooms.ts";
import { PICTURES_GLSL } from "./patterns/patternGlsl.ts";

export const NIGHT_OWLS = 0.236;
export const GLAZING = { sash: 0, french: 1, grid: 2, single: 3, cross: 4 } as const;
export type Glazing = keyof typeof GLAZING;

export const HOUSEHOLDS = 256;
export const HABIT = { home: 0, dressing: 1, evening: 2, drowsyEvening: 3 } as const;
const SET_AWAY = 1.45;

const WINDOW_VARYINGS = `
flat varying vec4 vBars;
flat varying vec4 vJoint;
flat varying vec4 vRoom;
flat varying vec4 vHang;
flat varying vec4 vEvening;
`;

const LOOKUP_GLSL = `
uniform sampler2D uHouseholds;
vec4 habitOf(float seed, int habit) { return texelFetch(uHouseholds, ivec2(int(seed * ${HOUSEHOLDS - 0.01}), habit), 0); }
`;

export const WINDOW_VERTEX_GLSL = `
${WINDOW_VARYINGS}
${LOOKUP_GLSL}
const vec4 BARS[5] = vec4[5](vec4(3.0, 4.0, 0.011, 0.011), vec4(2.0, -0.62, 0.03, 0.012), vec4(-0.42, -0.46, 0.016, 0.016), vec4(1.0, 1.0, 0.0, 0.0), vec4(2.0, 2.94, 0.02, 0.014));
const vec3 RAILS[5] = vec3[5](vec3(0.5, 0.03, 0.0), vec3(0.0, 0.03, 0.42), vec3(0.0), vec3(0.71, 0.022, 0.0), vec3(0.66, 0.025, 0.0));

void fitWindow(vec2 size, vec4 plan, bool isDrowsy) {
  int glazing = int(plan.y);
  vec4 bars = BARS[glazing];
  vec3 rail = RAILS[glazing];
  vec2 glazed = size - vec2(0.0, rail.z);
  vBars = vec4(glazed / max(vec2(1.0), mix(floor(glazed / abs(bars.xy)), bars.xy, step(0.0, bars.xy))), bars.zw);
  vJoint = vec4(rail.x * size.y + rail.z, rail.yz, fract(plan.y) * 5.0 * size.x);
  vRoom = habitOf(plan.w, ${HABIT.home});
  vHang = habitOf(plan.w, ${HABIT.dressing}) * vec4(1.0, 1.0, 1.0, size.x);
  if (plan.z < 0.1 || plan.z > 1.2) vHang.z = ${KEEPSAKES}.0;
  vEvening = habitOf(plan.w, isDrowsy ? ${HABIT.drowsyEvening} : ${HABIT.evening});
  vEvening.w *= plan.x * 0.4 + 0.35;
}
`;

export const WINDOW_GLSL = `
${WINDOW_VARYINGS}
${LOOKUP_GLSL}
${PICTURES_GLSL}
struct View { vec3 inside; vec3 glow; };

float residentShade(vec2 body) {
  float head = length((body - vec2(0.0, 1.64)) / vec2(0.1, 0.135)) - 1.0;
  float chest = length((body - vec2(0.0, 1.14)) / vec2(0.23, 0.36)) - 1.0;
  float legs = max(abs(body.x) - 0.17, abs(body.y - 0.5) - 0.6);
  return 1.0 - smoothstep(0.0, 0.12, min(min(head, chest), legs));
}

float paneEdge(vec2 at, vec2 hole, float arch) {
  float crown = length(vec2(at.x / hole.x, (at.y - hole.y + arch) / max(arch, 0.001))) * hole.x - hole.x;
  return at.y > hole.y - arch ? crown : boxEdge(at, hole);
}

float paneFrame(vec2 at, vec2 hole, float px) {
  vec2 share = vec2(at.x + hole.x, hole.y - at.y) / vBars.xy;
  vec2 bars = abs(fract(share + 0.5) - 0.5) * vBars.xy - vBars.zw;
  float up = at.y + hole.y;
  float wood = min(min(min(bars.x, bars.y), abs(up - vJoint.x) - vJoint.y), min(up - vJoint.z, -paneEdge(at, hole, vJoint.w) - 0.06));
  return fill(wood, px);
}

View lookInside(vec2 at, vec2 hole, vec2 halfRoom, float sill, vec3 ray, float lod) {
  vec3 pace = vec3(ray.xy / -ray.z, 1.0);
  vec2 spot = vec2(at.x, at.y + hole.y + sill - ${(ROOM.height / 2).toFixed(2)});
  vec2 reach = (halfRoom - spot * sign(pace.xy)) / (abs(pace.xy) + 1e-4);
  float deep = min(min(reach.x, reach.y), ${ROOM.depth.toFixed(1)});
  vec4 room = pictureAt(projected((spot + pace.xy * deep) * vec2(vRoom.w, 1.0), halfRoom, deep), vRoom.x, lod);
  vec4 furniture = furnitureAt(vRoom.y, (spot + pace.xy * ${SET_AWAY}) * vec2(vRoom.w, 1.0) + vec2(0.0, ${(ROOM.height / 2).toFixed(2)}), lod);
  room.rgb = mix(room.rgb, furniture.rgb, furniture.a * step(${SET_AWAY}, deep));
  vec3 inside = room.rgb * mix(0.58, 0.14, uNight);
  vec3 glow = room.rgb * 0.66 + room.a * 0.84;

  vec2 onSill = at + pace.xy * 0.24 + vec2(-vHang.w, hole.y);
  vec4 keepsake = keepsakeAt(vHang.z, onSill, lod);
  keepsake.a *= step(vHang.z, ${KEEPSAKES - 1}.5);
  inside = mix(inside, keepsake.rgb * mix(0.7, 0.1, uNight), keepsake.a);
  glow = mix(glow, keepsake.rgb * 0.12, keepsake.a);

  vec2 hung = (at + pace.xy * 0.08) / hole;
  vec4 cloth = clothAt(vRoom.z, vec2(1.0 - (1.0 - abs(hung.x)) * vHang.x, hung.y * 0.5 + 0.5 - vHang.y), lod);
  inside = mix(inside, cloth.rgb * mix(0.66, 0.18, uNight), cloth.a);
  glow = mix(glow, cloth.rgb * 0.45, cloth.a);

  float shade = residentShade(vec2(spot.x + pace.x * 0.5 - vEvening.w, spot.y + pace.y * 0.5 + ${(ROOM.height / 2).toFixed(2)}));
  return View(inside, glow * vEvening.rgb * (1.0 - 0.8 * shade));
}

View glimpse(vec2 at, vec2 hole, vec3 ray, float seed, float lod) {
  vec4 home = habitOf(seed, ${HABIT.home});
  vec4 hang = habitOf(seed, ${HABIT.dressing});
  vec4 room = pictureAt(at / hole * vec2(0.32 * home.w, 0.32) + ray.xy * 0.12 + 0.5, home.x, lod);
  vec4 cloth = clothAt(home.z, vec2(1.0 - (1.0 - abs(at.x / hole.x)) * hang.x, at.y / hole.y * 0.5 + 0.5 - hang.y), lod);
  return View(
    mix(room.rgb * mix(0.5, 0.12, uNight), cloth.rgb * mix(0.62, 0.18, uNight), cloth.a),
    mix(room.rgb * 0.6 + room.a * 0.84, cloth.rgb * 0.48, cloth.a) * habitOf(seed, ${HABIT.drowsyEvening}).rgb
  );
}

vec3 glassOver(vec3 inside, vec2 uv, vec3 ray, float seed, float px) {
  float fresnel = 0.1 + 0.5 * pow(1.0 - clamp(-ray.z, 0.0, 1.0), 3.0);
  float cloud = cloudAt(uv * 0.7 + seed * 30.0 + ray.xy * 1.4, log2(px * 22.0));
  vec3 mirror = mix(uSkyTone * 0.62, uSkyTone * 0.5 + 0.42, smoothstep(0.42, 0.72, cloud));
  float slant = fract((uv.x + uv.y * 0.7) * 0.28 + seed);
  fresnel += 0.1 * smoothstep(0.1, 0.12, slant) * smoothstep(0.3, 0.28, slant);
  return mix(inside, mirror, min(fresnel, 1.0) * (1.0 - uNight * 0.75));
}
`;
