import { BRANCH_SKIN, DRIFT_SKIN, KIT_UNIT, LEAF_CORNERS, LEAF_FLEX, LEAF_KINDS, LEAF_SIZES, LEAF_SKIN, type LeafKind, MATTE_CODE, TO_UNIT } from "./kitFormat.ts";
import { NOISE_GLSL } from "./noiseShader.ts";

export const THINNING = [
  { from: 44, gone: 60, growth: Math.SQRT2 - 1 },
  { from: 68, gone: 86, growth: 2 - Math.SQRT2 },
] as const;

export const FADE = { steps: 48, base: 64 } as const;

const kindIs = (kind: LeafKind) => `kind == ${LEAF_KINDS.indexOf(kind)}`;
const float = (value: number) => value.toFixed(5);

export const LEAF_VERTEX_GLSL = `
attribute vec4 facing;
uniform vec4 uPeek;
varying vec2 vLeaf;
flat varying vec2 vCard;
flat varying float vSkin;
flat varying vec2 vFade;
const float LEAF_SIZES[${LEAF_SIZES.length}] = float[${LEAF_SIZES.length}](${LEAF_SIZES.map(float).join(", ")});
const vec2 LEAF_CORNERS[${LEAF_CORNERS.length}] = vec2[${LEAF_CORNERS.length}](${LEAF_CORNERS.map(([u, v]) => `vec2(${u}.0, ${v}.0)`).join(", ")});
float skinOf(float packed) {
  float skin = floor(packed * 127.0 + 0.5);
  return skin < 0.0 ? skin + 255.0 : skin;
}
vec3 leanInWind(vec3 spot, vec3 foot, float flex, float seed) {
  float rise = max(0.0, spot.y - foot.y);
  float gust = gustAt(foot.xz);
  float bend = rise * rise * 0.0017;
  vec3 lean = vec3(0.82, 0.0, 0.57) * bend * (0.2 + gust + 0.24 * sin(uWindTime * 0.9 + seed * 6.283));
  vec3 beat = sin(uWindTime * vec3(1.7, 2.3, 1.9) + dot(spot, vec3(0.8, 0.5, 0.6)) + seed * vec3(6.0, 9.0, 12.0));
  return lean + beat * vec3(0.07, 0.035, 0.07) * flex * (0.35 + gustAt(spot.xz));
}
vec3 growApart(vec3 spot, vec3 foot, float seed) {
  float rise = spot.y - foot.y;
  return vec3(sin(rise * 0.9 + seed * 6.283), 0.0, cos(rise * 1.1 + seed * 17.0)) * 0.12 * smoothstep(1.4, 3.6, rise);
}
float openedAt(vec3 center, vec3 spot, vec3 foot, float seed, float fade) {
  vec3 cluster = sin(center * vec3(166.0, 205.0, 151.0) + vec3(19.0, 31.0, 43.0) * seed);
  float parting = 0.6 + 0.2 * (cluster.x + cluster.y + cluster.z) + 0.3 * smoothstep(0.4, 1.4, distance(spot.xz, foot.xz));
  return smoothstep(parting, parting + 0.1, fade);
}
float hidingFocus(vec3 spot, float fade) {
  vec3 toFocus = uPeek.xyz - cameraPosition;
  float between = clamp(dot(spot - cameraPosition, toFocus) / dot(toFocus, toFocus), 0.0, 1.0);
  return min(1.0, fade * 2.0) * smoothstep(1.3, 0.6, distance(spot, cameraPosition + toFocus * between));
}
float thinning(float detail, float distance) {
  float near = smoothstep(${float(THINNING[0].from)}, ${float(THINNING[0].gone)}, distance);
  float middle = smoothstep(${float(THINNING[1].from)}, ${float(THINNING[1].gone)}, distance);
  if (detail > 1.5) return 1.0 - near;
  float grown = 1.0 + near * ${float(THINNING[0].growth)};
  return detail > 0.5 ? grown * (1.0 - middle) : grown + middle * ${float(THINNING[1].growth)};
}
`;

export const LEAF_CENTER_GLSL = `
float skin = skinOf(facing.w);
float isCard = step(${DRIFT_SKIN - 0.5}, skin);
float isDrift = isCard * step(skin, ${LEAF_SKIN - 0.5});
vec2 leafCorner = vec2(0.0);
float leafHalf = 0.0;
vec3 center = transformed;
if (isCard > 0.5) {
  int shape = int(skin) - (isDrift > 0.5 ? ${DRIFT_SKIN} : ${LEAF_SKIN});
  leafCorner = LEAF_CORNERS[shape % 4];
  leafHalf = LEAF_SIZES[(shape / 4) % ${LEAF_SIZES.length}];
  center = floor(transformed * 32767.0 - vec3(leafCorner.x * 0.5, leafCorner.y, leafCorner.x * 0.5) * leafHalf + 0.5) / 32767.0;
}
`;

export const LEAF_SPREAD_GLSL = `
vLeaf = leafCorner;
vSkin = skin;
vCard = vec2(0.0);
vFade = vec2(0.0);
#ifndef KIT_CASTER
if (skin > 0.5) vFade = vec2(mod(vState, ${FADE.base}.0), floor(vState / ${FADE.base}.0)) / ${FADE.steps}.0;
if (isCard < 0.5 && skin > ${BRANCH_SKIN}.5) vLeaf.x = max(hidingFocus(spot, vFade.x), smoothstep(2.0, 4.0, vCode - ${MATTE_CODE}.0) * openedAt(center, spot, foot, vSeed, vFade.x));
#endif
if (isCard > 0.5) {
  int kind = (int(skin) - ${LEAF_SKIN}) / ${LEAF_SIZES.length * LEAF_CORNERS.length};
  vec3 grain = floor(center * 32767.0 + 0.5);
  float seed = fract(sin(dot(grain, vec3(0.0127, 0.0311, 0.0533)) + vSeed) * 43758.5453);
  vCard = vec2(isDrift > 0.5 ? ${LEAF_KINDS.length}.0 : float(kind), seed);
  float detail = floor((vCode - ${MATTE_CODE + 1}.0) / ${LEAF_FLEX + 1}.0);
  float size = leafHalf / ${float(TO_UNIT * KIT_UNIT)} * length(batchingMatrix[1].xyz) * (0.88 + 0.24 * fract(seed * 7.0));
  if (isDrift > 0.5) {
    float life = fract(uWindTime * (0.055 + 0.04 * seed) + seed * 7.0);
    float down = min(life * 1.25, 1.0);
    float fall = max(spot.y - foot.y - 0.05, 0.0) * down;
    vec2 swing = vec2(sin(uWindTime * 1.9 + seed * 40.0), cos(uWindTime * 1.5 + seed * 60.0)) * (0.1 + 0.3 * gustAt(foot.xz)) * sin(down * 3.1416);
    spot.xz += vec2(0.82, 0.57) * fall * (0.35 + 0.5 * seed) + swing;
    spot.y -= fall;
    size *= 0.5 * smoothstep(0.0, 0.04, life) * smoothstep(1.0, 0.94, life);
  }
#ifdef KIT_CASTER
  size *= 1.3;
#else
  float reach = distance(cameraPosition, foot);
  size *= thinning(detail, reach) * smoothstep(0.4, 1.5, distance(cameraPosition, spot));
  size *= 1.0 - max(openedAt(center, spot, foot, vSeed, vFade.x), hidingFocus(spot, vFade.x)) * (1.0 - isDrift);
#endif
  vec3 outward = normalize(mat3(batchingMatrix) * facing.xyz);
  vec3 toEye = normalize(cameraPosition - spot);
#ifndef KIT_CASTER
  size *= smoothstep(-0.42, -0.16, dot(outward, toEye) + smoothstep(0.1, -0.2, toEye.y) * smoothstep(16.0, 10.0, reach));
#endif
  float flutter = sin(uWindTime * (4.0 + seed * 3.0) + seed * 40.0) * (0.05 + 0.13 * gustAt(spot.xz));
  if (${kindIs("sprig")}) {
    vec3 hang = normalize(vec3(outward.x * 0.1 + flutter * 0.5, 1.0, outward.z * 0.1));
    vec3 across = normalize(cross(hang, toEye));
    spot += (across * leafCorner.x * 0.62 + hang * leafCorner.y) * size;
  } else {
    vec3 front = normalize(toEye + outward * 0.4);
    float turn = seed * 6.283 + flutter;
    vec3 across = normalize(cross(vec3(sin(turn), 0.8 * cos(turn * 2.0), cos(turn)), front));
    spot += (across * leafCorner.x + cross(front, across) * leafCorner.y) * size;
  }
}
`;

export const LEAF_FRAGMENT_GLSL = `
varying vec2 vLeaf;
flat varying vec2 vCard;
flat varying float vSkin;
flat varying vec2 vFade;
bool isSlimmed(vec3 outward, vec3 toEye, float rise) {
  float bare = vSkin > ${BRANCH_SKIN}.5 ? vLeaf.x : 0.0;
  float fade = max(bare, 0.9 * vFade.y * smoothstep(0.05, 1.0, rise));
  if (bare > 0.97) return true;
  vec3 along = dFdx(outward);
  vec3 down = dFdy(outward);
  vec3 around = dot(along, along) > dot(down, down) ? along : down;
  float turning = length(around);
  if (fade == 0.0 || turning < 1e-5) return false;
  vec3 axis = normalize(cross(outward, around));
  float facing = dot(outward, normalize(toEye - axis * dot(toEye, axis)));
  float thinness = turning * max(0.0, facing);
  return facing < fade * smoothstep(1.2, 0.5, thinness);
}
bool isFolded(float towardsEye, float away) {
  float fold = max(smoothstep(10.0, 7.0, away), smoothstep(0.0, 0.4, max(vFade.x, vFade.y)));
  return fold > 0.0 && towardsEye < 2.1 * fold - 1.0;
}
vec2 leafSeed(vec2 i) { vec3 q = fract(vec3(i.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float fiveRays(vec2 p) {
  float c = p.y / max(0.0001, length(p));
  float c2 = c * c;
  return max(0.0, 0.5 + 0.5 * c * (5.0 + c2 * (16.0 * c2 - 20.0)));
}
float leafShape(vec2 q, int kind) {
  float across = abs(q.x);
  float taper = 1.0 - q.y * q.y;
  if (${kindIs("lobed")}) return taper < 0.001 ? -1.0 : 0.52 * sqrt(taper) * (0.79 + 0.21 * cos(q.y * 9.5)) * (1.0 + 0.32 * q.y) - across;
  if (${kindIs("star")}) {
    vec2 s = q + vec2(0.0, 0.4);
    float ray = fiveRays(s);
    return 0.5 + 0.82 * ray * sqrt(ray + 0.0001) - length(s);
  }
  if (${kindIs("needle")}) {
    float reach = length(q);
    float ray = abs(fract(atan(q.x, q.y) * 2.7056) - 0.5) * 2.0;
    return max(0.3 - reach, min(1.2 - ray - reach * 0.78, 1.28 - reach));
  }
  if (${kindIs("petal")}) return 0.52 + 0.34 * sqrt(fiveRays(q) + 0.0001) - length(q);
  if (${kindIs("feather")}) return 0.62 * taper * (0.35 + 0.65 * smoothstep(0.2, 0.5, abs(fract(q.y * 3.0 + across) - 0.5) * 2.0)) - across;
  return 0.56 * taper * (1.0 - 0.32 * q.y) - across;
}
vec4 leafCard(vec2 p, int kind, float seed, float blur) {
  if (kind == ${LEAF_KINDS.length}) return vec4(0.75 - length(p * vec2(1.7, 1.0)), 1.06, 0.2, 0.0);
  if (${kindIs("sprig")}) {
    vec4 best = vec4(-1.0, 1.0, 0.0, 0.0);
    for (int i = 0; i < 2; i++) {
      float lane = p.x * 1.25 + float(i) * 0.5 + 0.16 * sin(p.y * (2.0 + seed * 2.0) + seed * 20.0 + float(i) * 2.0);
      vec2 pick = leafSeed(vec2(floor(lane) + float(i) * 7.0, seed * 61.0));
      float x = (fract(lane) - 0.5) * 2.0;
      float t = abs(x);
      float place = (p.y + t * 0.9) * 1.9 + step(0.0, x) * 0.5 + pick.x;
      float beat = abs(fract(place) - 0.5) * 2.0;
      float ends = min(p.y + 1.0 - pick.y * 0.9, 1.0 - pick.x * 0.6 - p.y);
      float narrow = smoothstep(0.0, 0.7, ends);
      float lance = 0.7 * (1.0 - t * t / max(0.05, narrow)) - beat;
      float inside = min(lance, min(ends, (1.0 - abs(p.x)) * 3.0)) + blur;
      if (inside < 0.0) continue;
      best = vec4(inside, 0.8 + 0.3 * fract(pick.x * 7.0 + floor(place) * 0.37) + 0.08 * float(i), x * 0.5, 0.0);
    }
    return best;
  }
  if (dot(p, p) > 1.06) return vec4(-1.0);
  vec2 base = floor(p * 2.2 - 0.5);
  vec4 best = vec4(-1.0, 1.0, 0.0, 0.0);
  float top = -1.0;
  for (int i = 0; i < 4; i++) {
    vec2 cell = base + vec2(i & 1, i >> 1);
    vec2 pick = leafSeed(cell + seed * 61.0);
    vec2 middle = (cell + 0.5 + (pick - 0.5) * 0.4) / 2.2;
    if (dot(middle, middle) > 0.44) continue;
    vec2 grows = normalize(middle + (pick.yx - 0.5) * 0.9);
    vec2 away = p - middle;
    vec2 q = vec2(away.x * grows.y - away.y * grows.x, dot(away, grows)) / (0.27 + 0.09 * pick.x);
    float inside = leafShape(q, kind) + blur * 1.4;
    if (inside < 0.0 || pick.y < top) continue;
    top = pick.y;
    float rib = 1.0 - smoothstep(0.02, 0.09, abs(q.x));
    float tone = 0.78 + 0.34 * pick.y + 0.1 * q.y - 0.1 * rib;
    if (${kindIs("petal")}) tone = 1.04 + 0.1 * pick.y - 0.3 * (1.0 - smoothstep(0.1, 0.24, length(q)));
    best = vec4(inside, tone, pick - 0.5);
  }
  return best;
}
`;

export const LEAF_NORMAL_GLSL = `
vec3 normal = normalize(vNormal + vec3(leafTilt, 0.0) * 0.7);
if (leafLit > 0.5) {
  vec3 toEye = normalize(vViewPosition);
  normal = normalize(normal + toEye * max(0.0, 0.25 - dot(normal, toEye)));
}
vec3 nonPerturbedNormal = normal;
`;

export const BARK_GLSL = `
${NOISE_GLSL}
vec3 barkTone(vec3 tone, int bark, vec3 spot, vec3 normal) {
  float turn = atan(normal.z, normal.x);
  float up = spot.y;
  float px = fwidth(up) * 14.0;
  float calm = smoothstep(0.35, 1.2, px);
  if (bark == 1) {
    float ridge = softNoise(vec2(turn * 7.0, up * 3.6) + softNoise(vec2(turn * 2.0, up * 2.6)) * 1.6);
    return tone * mix(0.62 + 0.7 * smoothstep(0.3, 0.62, ridge), 1.0, calm);
  }
  if (bark == 2) {
    float row = floor(up * 17.0);
    float dash = hash21(vec2(row, floor(turn * 1.6 + hash21(vec2(row, 3.0)) * 5.0)));
    float slit = step(0.72, dash) * smoothstep(0.5, 0.3, abs(fract(up * 17.0) - 0.5));
    float scar = smoothstep(0.7, 0.78, softNoise(vec2(turn * 1.1 + 5.0, up * 2.6)));
    float foot = smoothstep(0.75, 0.05, up + 0.5 * softNoise(vec2(turn * 3.0, up * 5.0)));
    return mix(tone, vec3(0.045, 0.043, 0.05), clamp(max(slit * 0.6 * (1.0 - calm), max(scar * 0.85, foot * 0.8)), 0.0, 1.0));
  }
  if (bark == 3) {
    vec2 plate = vec2(turn * 2.6, up * 3.4);
    float flake = softNoise(plate + 4.0) * 0.65 + softNoise(plate * 2.7) * 0.35;
    float young = softNoise(plate * 0.8 + 11.0) * 0.6 + softNoise(plate * 2.2 + 3.0) * 0.4;
    vec3 patched = mix(tone, vec3(0.20, 0.21, 0.13), smoothstep(0.50, 0.54, flake));
    return mix(patched, vec3(0.66, 0.61, 0.42), smoothstep(0.58, 0.62, young));
  }
  if (bark == 4) {
    vec2 plate = vec2(turn * 2.2, up * 4.0);
    float crack = abs(softNoise(plate + softNoise(plate * 1.7) * 0.9) - 0.5);
    return tone * mix(0.6 + 0.55 * smoothstep(0.02, 0.12, crack), 1.0, calm);
  }
  if (bark == 5) {
    float row = floor(up * 26.0);
    float dash = hash21(vec2(row, floor(turn * 1.8 + hash21(vec2(row, 7.0)) * 6.0)));
    float slit = step(0.6, dash) * smoothstep(0.32, 0.12, abs(fract(up * 26.0) - 0.5));
    return tone * (0.9 + 0.2 * softNoise(vec2(turn * 2.0, up * 3.0))) * (1.0 + 0.7 * slit * (1.0 - calm));
  }
  return tone * (0.88 + 0.24 * softNoise(vec2(turn * 2.0, up * 2.4)));
}
`;

export const LEAF_GLOSS_GLSL = `
if (leafLit > 0.5) {
  material.specularColorBlended *= 0.25;
  material.specularF90 = 0.15;
}
`;

const GLINT = "vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );";
const MIRRORED = "vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );";
const forLeaf = (statement: string, value: string) => `${statement.replace(/ = .*/, ` = ${value};`)}\n\tif ( leafLit < 0.5 ) ${statement.replace("vec3 ", "")}`;

export const LEAF_MATTE = { glint: [GLINT, forLeaf(GLINT, "vec3( 0.0 )")], sky: [MIRRORED, forLeaf(MIRRORED, "iblIrradiance * RECIPROCAL_PI")] } as const;

export const LEAF_LIGHT = {
  plain: "float dotNL = saturate( dot( geometryNormal, directLight.direction ) );",
  through: `float slope = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( slope );
	if ( leafLit > 0.5 ) dotNL = saturate( slope * 0.68 + 0.32 ) + 0.55 * pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 3.0 );`,
} as const;
