export const FACADE = {
  plain: 0,
  brick: 1,
  stucco: 2,
  stone: 3,
  curtain: 4,
  shop: 5,
  porch: 6,
  slate: 7,
  gravel: 8,
  sign: 9,
  lamp: 10,
  awning: 11,
  rail: 12,
  clock: 13,
  turf: 14,
  mural: 15,
} as const;

export type FacadeKind = keyof typeof FACADE;

export const ROOM_DEPTH = 2.8;

export const FACADE_HEAD = `
varying vec4 vWall;
varying vec4 vStyle;
varying vec4 vPlan;
varying vec3 vSpot;
varying vec3 vFace;
uniform float uNight;
uniform vec3 uSkyTone;
uniform vec4 uPeek;
uniform sampler2D uSigns;
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float softNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float boxEdge(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
float archEdge(vec2 p, vec2 h, float arch) {
  float spring = h.y - h.x;
  float crown = length(vec2(p.x, p.y - spring)) - h.x;
  return mix(boxEdge(p, h), p.y > spring ? crown : boxEdge(p, h), arch);
}
float fill(float d, float px) { return 1.0 - smoothstep(-px, px, d); }

vec3 bricks(vec3 base, vec2 uv, float px) {
  vec2 size = vec2(0.26, 0.085);
  vec2 p = uv / size; p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p); vec2 e = min(f, 1.0 - f) * size;
  float id = hash21(floor(p));
  float near = 1.0 - smoothstep(0.02, 0.07, px);
  vec3 tone = base * (0.86 + 0.26 * mix(0.5, id, near)) * mix(vec3(1.0), vec3(0.9, 0.96, 1.06), step(0.82, id) * near);
  float mortar = 1.0 - smoothstep(0.006, 0.006 + px, min(e.x, e.y));
  return mix(tone, base * 1.18 + 0.05, mortar * near * 0.7);
}

vec3 masonry(vec3 base, vec2 uv, float px) {
  vec2 size = vec2(0.86, 0.38);
  vec2 p = uv / size; p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p); vec2 e = min(f, 1.0 - f) * size;
  vec3 tone = base * (0.94 + 0.1 * hash21(floor(p)));
  tone *= 1.0 + 0.1 * smoothstep(0.03, 0.0, (1.0 - f.y) * size.y) - 0.1 * smoothstep(0.03, 0.0, f.y * size.y);
  return tone * (1.0 - 0.3 * (1.0 - smoothstep(0.012, 0.012 + px, min(e.x, e.y))));
}

vec3 roomTone(float id) {
  return id < 0.25 ? vec3(0.62, 0.54, 0.42) : id < 0.5 ? vec3(0.42, 0.48, 0.44) : id < 0.75 ? vec3(0.55, 0.44, 0.38) : vec3(0.4, 0.44, 0.54);
}

struct Room { vec3 tone; float glow; };

Room lookInside(vec2 p, vec2 halfRoom, vec3 ray, vec2 id, float isShop) {
  vec3 inv = 1.0 / (abs(ray) + 1e-4);
  float tx = (halfRoom.x - p.x * sign(ray.x)) * inv.x;
  float ty = (halfRoom.y - p.y * sign(ray.y)) * inv.y;
  float tz = ${ROOM_DEPTH.toFixed(1)} * inv.z;
  float t = min(tx, min(ty, tz));
  vec3 hit = vec3(p, 0.0) + ray * t;
  float deep = clamp(-hit.z / ${ROOM_DEPTH.toFixed(1)}, 0.0, 1.0);
  float seed = hash21(id * 1.37 + 5.1);
  vec3 wall = roomTone(seed);
  vec3 tone = wall;
  if (t == ty) tone = ray.y > 0.0 ? vec3(0.78, 0.75, 0.68) : vec3(0.36, 0.25, 0.17);
  else if (t == tz) {
    vec2 q = hit.xy;
    if (isShop > 0.5) {
      vec2 shelf = vec2(q.x / 0.21, (q.y + halfRoom.y) / 0.42);
      float ware = hash21(floor(shelf) + id * 7.0);
      vec3 good = mix(roomTone(fract(ware * 5.3)), vec3(0.7, 0.42, 0.22), step(0.8, ware)) * (0.75 + 0.5 * ware);
      float isGood = step(fract(shelf.y), 0.4 + 0.42 * ware) * step(0.12, fract(shelf.x)) * step(0.16, fract(shelf.y));
      tone = mix(vec3(0.26, 0.17, 0.11), good, isGood);
    } else {
      vec2 art = q - vec2(halfRoom.x * (seed - 0.5), 0.15);
      float canvasEdge = boxEdge(art, vec2(0.36, 0.26));
      tone = mix(tone, vec3(0.9, 0.86, 0.78), step(canvasEdge, 0.0));
      tone = mix(tone, roomTone(fract(seed * 9.0)) * 0.9, step(canvasEdge, -0.05));
      tone = mix(tone, vec3(0.24, 0.2, 0.2), step(q.y, -halfRoom.y * 0.42) * step(abs(q.x + halfRoom.x * 0.2), halfRoom.x * 0.55));
    }
  } else if (isShop > 0.5) tone *= 0.8 + 0.2 * step(0.5, fract(hit.y / 0.42));
  vec2 lampAt = vec2(hit.x - halfRoom.x * (seed - 0.5) * 0.6, hit.y - halfRoom.y * 0.7);
  float glow = exp(-dot(lampAt, lampAt) * 1.1) * (0.4 + 0.6 * deep);
  return Room(tone * (1.0 - 0.42 * deep), glow);
}

vec3 glassOver(vec3 inside, vec2 uv, vec3 ray, float seed) {
  float fresnel = 0.1 + 0.5 * pow(1.0 - clamp(-ray.z, 0.0, 1.0), 3.0);
  float cloud = softNoise(uv * 0.7 + seed * 30.0 + ray.xy * 1.4);
  vec3 mirror = mix(uSkyTone * 0.62, uSkyTone * 0.5 + 0.42, smoothstep(0.42, 0.72, cloud));
  float slant = fract((uv.x + uv.y * 0.7) * 0.28 + seed);
  fresnel += 0.1 * smoothstep(0.1, 0.12, slant) * smoothstep(0.3, 0.28, slant);
  return mix(inside, mirror, clamp(fresnel, 0.0, 1.0) * (1.0 - uNight * 0.75));
}
`;

export const FACADE_COLOR = `
#ifdef FACADE_PEEK
{
  vec3 toFocus = uPeek.xyz - cameraPosition;
  float reachToFocus = length(toFocus);
  vec3 sight = toFocus / reachToFocus;
  vec3 offset = vSpot - cameraPosition;
  float alongSight = dot(offset, sight);
  float gap = length(offset - sight * alongSight);
  float open = (1.0 - smoothstep(uPeek.w * 0.62, uPeek.w, gap)) * step(alongSight, reachToFocus - 1.1);
  float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (open > grain + 0.02) discard;
}
#endif
int kind = int(vStyle.w + 0.5);
vec3 base = vStyle.rgb;
vec3 tone = base;
vec3 glow = vec3(0.0);
vec2 uv = vWall.xy;
vec2 size = vWall.zw;
float px = max(length(fwidth(uv)) * 0.7, 0.0008);
vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), vFace + vec3(0.0, 0.0, 1e-5)));
vec3 sightline = normalize(vSpot - cameraPosition);
vec3 ray = vec3(dot(sightline, across), sightline.y, min(dot(sightline, vFace), -0.08));
float seed = vPlan.w;
if (kind >= ${FACADE.brick} && kind <= ${FACADE.stone}) {
  vec3 trim = kind == ${FACADE.stucco} ? base * 1.12 + 0.05 : vec3(0.80, 0.74, 0.64);
  if (kind == ${FACADE.brick}) tone = bricks(base, uv, px);
  else if (kind == ${FACADE.stone}) tone = masonry(base, uv, px);
  else tone = base * (0.95 + 0.08 * softNoise(uv * 1.3 + seed) + 0.04 * softNoise(uv * 9.0));
  float columns = floor(size.x / vPlan.x);
  float bay = size.x / columns;
  float storey = vPlan.y;
  vec2 cell = vec2(uv.x / bay, uv.y / storey);
  vec2 id = floor(cell);
  vec2 p = (fract(cell) - 0.5) * vec2(bay, storey);
  float quoin = min(uv.x, size.x - uv.x);
  float block = step(0.5, fract(uv.y / 0.76));
  if (kind == ${FACADE.brick}) {
    float stoneEdge = quoin - mix(0.2, 0.34, block);
    tone = mix(tone, trim * (0.93 + 0.08 * hash21(vec2(floor(uv.y / 0.38), seed))), fill(stoneEdge, px));
    tone *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.012 + px, abs(fract(uv.y / 0.38) - 0.5) * 0.38)) * step(quoin, 0.34) * 0.0;
  }
  float course = uv.y - (floor(uv.y / storey + 0.5) * storey);
  tone = mix(tone, trim, fill(abs(course) - 0.055, px));
  tone *= 1.0 - 0.26 * smoothstep(-0.2, -0.055, course) * step(course, -0.055);
  bool isBlank = columns < 1.0 || hash21(id + seed * 13.0) < vPlan.z;
  if (!isBlank) {
    float arch = step(0.62, fract(seed * 3.71)) * step(0.5, float(kind == ${FACADE.brick}));
    vec2 hole = vec2(min(0.52, bay * 0.29), storey * 0.33);
    vec2 q = p - vec2(0.0, -0.02);
    float d = archEdge(q, hole, arch);
    float hood = archEdge(q, hole + 0.1, arch);
    tone *= 1.0 - 0.22 * smoothstep(0.22, 0.0, abs(q.x) - hole.x) * smoothstep(-0.42, 0.0, q.y + hole.y) * step(q.y, -hole.y);
    tone = mix(tone, trim, fill(hood, px));
    tone = mix(tone, trim * 1.1, fill(boxEdge(q - vec2(0.0, hole.y + 0.13), vec2(0.075, 0.13)), px) * arch);
    float sill = boxEdge(q + vec2(0.0, hole.y + 0.09), vec2(hole.x + 0.16, 0.05));
    tone = mix(tone, trim * (1.06 + 0.8 * clamp(q.y + hole.y + 0.09, -0.05, 0.05)), fill(sill, px));
    if (d < px) {
      vec2 inner = q + ray.xy / -ray.z * 0.13;
      float e = archEdge(inner, hole, arch);
      vec3 jamb = trim * (inner.y > hole.y - 0.02 ? 0.36 : abs(inner.x) > hole.x ? 0.6 : 0.95);
      vec3 pane;
      float sash = max(-e - 0.055, -100.0);
      float bars = min(abs(inner.x) - 0.018, abs(inner.y - hole.y * 0.28) - 0.022);
      vec3 joinery = fract(seed * 5.17) < 0.5 ? vec3(0.86, 0.83, 0.76) : vec3(0.09, 0.12, 0.17);
      if (sash < 0.0) pane = joinery * (0.86 + 0.2 * step(-0.02, e));
      else {
        vec2 roomId = id + floor(seed * 91.0);
        Room room = lookInside(inner, vec2(bay, storey) * 0.5, ray, roomId, 0.0);
        float drape = hash21(roomId + 2.2);
        float cloth = abs(inner.x) - hole.x * mix(0.35, 0.8, drape);
        float isAwake = step(0.45, hash21(roomId + 8.8)) * smoothstep(0.35, 0.8, uNight + drape * 0.2);
        vec3 inside = room.tone * mix(0.34, 0.12, uNight);
        glow = (room.tone * 0.5 + room.glow * 0.9) * mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.82, 0.56), drape) * isAwake * 1.25;
        if (cloth > 0.0 && drape > 0.3) {
          float fold = 0.82 + 0.18 * sin(inner.x * 46.0);
          inside = vec3(0.72, 0.67, 0.58) * fold * mix(0.62, 0.2, uNight);
          glow = vec3(0.95, 0.62, 0.32) * fold * isAwake * 0.4;
        }
        pane = glassOver(inside, uv, ray, fract(seed + hash21(roomId)));
        pane = mix(joinery, pane, smoothstep(-px, px, bars));
        glow *= smoothstep(-px, px, bars);
        pane *= 1.0 - 0.35 * smoothstep(0.16, 0.0, hole.y - inner.y);
      }
      if (e > 0.0) { pane = jamb; glow = vec3(0.0); }
      tone = mix(tone, pane, fill(d, px));
    }
  }
  tone *= 1.0 - 0.34 * smoothstep(0.42, 0.0, size.y - uv.y);
} else if (kind == ${FACADE.curtain}) {
  vec2 module = vPlan.xy;
  vec2 cell = uv / module; vec2 id = floor(cell);
  vec2 p = (fract(cell) - 0.5) * module;
  float spandrel = step(p.y, -module.y * 0.5 + 0.5);
  float mull = min(module.x * 0.5 - abs(p.x), module.y * 0.5 - abs(p.y));
  float drape = hash21(id + seed * 40.0);
  Room room = lookInside(p, module * vec2(0.5, 0.5), ray, floor(id * vec2(0.34, 1.0)), 0.0);
  float isAwake = step(0.5, hash21(floor(id * vec2(0.5, 1.0)) + seed * 17.0)) * smoothstep(0.3, 0.8, uNight + drape * 0.2);
  vec3 inside = room.tone * mix(0.42, 0.1, uNight);
  inside = mix(inside, vec3(0.7, 0.72, 0.72) * mix(0.75, 0.25, uNight), step(0.72, drape) * step(module.y * (0.5 - fract(drape * 7.0) * 0.7), p.y));
  tone = glassOver(inside, uv, ray, 0.2 + drape * 0.12);
  glow = (room.tone * 0.35 + 0.3) * vec3(1.0, 0.82, 0.58) * isAwake * (1.0 - spandrel) * 0.9;
  tone = mix(tone, base * (0.82 + 0.1 * drape), spandrel);
  float isFrame = fill(mull - 0.05, px);
  tone = mix(tone, base * 1.15 + 0.03, isFrame);
  glow *= 1.0 - isFrame;
} else if (kind == ${FACADE.shop} || kind == ${FACADE.porch}) {
  bool isShop = kind == ${FACADE.shop};
  vec3 joinery = base;
  float columns = max(1.0, floor((size.x - 0.5) / vPlan.x));
  float bay = (size.x - 0.5) / columns;
  float x = uv.x - 0.25;
  float column = clamp(floor(x / bay), 0.0, columns - 1.0);
  vec2 p = vec2(x - (column + 0.5) * bay, uv.y);
  bool isDoor = column == floor(fract(seed * 7.3) * columns);
  tone = isShop ? joinery * (0.94 + 0.08 * softNoise(uv * vec2(3.0, 40.0))) : masonry(vPlan.y > 0.5 ? vec3(0.66, 0.61, 0.53) : base, uv, px);
  float top = size.y - (isShop ? 0.16 : 0.62);
  float bottom = isDoor ? 0.06 : isShop ? 0.5 : 0.95;
  vec2 hole = vec2(isDoor ? min(0.62, bay * 0.42) : isShop ? bay * 0.5 - 0.1 : min(0.6, bay * 0.3), (top - bottom) * 0.5);
  vec2 q = p - vec2(0.0, (top + bottom) * 0.5);
  float d = boxEdge(q, hole);
  if (!isShop) tone = mix(tone, vec3(0.80, 0.74, 0.64), fill(boxEdge(q, hole + 0.11), px));
  if (isShop && !isDoor) {
    float panelEdge = boxEdge(p - vec2(0.0, 0.27), vec2(bay * 0.5 - 0.2, 0.13));
    tone *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.018 + px, abs(panelEdge)));
  }
  if (d < px) {
    vec2 inner = q + ray.xy / -ray.z * 0.12;
    float e = boxEdge(inner, hole);
    vec3 pane;
    float solid = isDoor ? step(inner.y, -hole.y * 0.3) : 0.0;
    vec3 leaf = isDoor && !isShop ? roomTone(fract(seed * 11.0)) * vec3(0.5, 0.6, 0.7) : joinery;
    float bars = isDoor ? abs(inner.y + hole.y * 0.3) - 0.03 : isShop ? abs(inner.y - hole.y * 0.56) - 0.022 : min(abs(inner.x) - 0.02, abs(inner.y - hole.y * 0.3) - 0.02);
    Room room = lookInside(inner + vec2(0.0, 0.0), vec2(bay * 0.5, size.y * 0.5), ray, vec2(isShop ? 1.0 : column, seed * 50.0), float(isShop));
    float isAwake = isShop ? 0.24 + 0.76 * smoothstep(0.25, 0.7, uNight) : step(0.4, hash21(vec2(column, seed * 9.0))) * smoothstep(0.35, 0.8, uNight);
    pane = glassOver(room.tone * mix(0.5, 0.2, uNight), uv, ray, seed);
    glow = (room.tone * 0.75 + room.glow * 0.7) * vec3(1.0, 0.74, 0.44) * isAwake;
    float isFrame = max(fill(-e - 0.05, px), fill(bars, px));
    pane = mix(pane, leaf * 1.05, isFrame);
    glow *= 1.0 - isFrame;
    if (solid > 0.5) {
      float panelEdge = boxEdge(inner - vec2(0.0, -hole.y * 0.64), vec2(hole.x - 0.17, hole.y * 0.24));
      pane = leaf * (1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.02 + px, abs(panelEdge))));
      pane = mix(pane, vec3(0.75, 0.55, 0.22), fill(length(inner - vec2(hole.x - 0.12, -hole.y * 0.22)) - 0.045, px));
      glow = vec3(0.0);
    }
    if (e > 0.0) { pane = joinery * 0.45; glow = vec3(0.0); }
    tone = mix(tone, pane, fill(d, px));
  }
  tone *= 1.0 - 0.3 * smoothstep(0.5, 0.0, uv.y) * 0.5;
  tone *= 1.0 - 0.4 * smoothstep(0.6, 0.0, size.y - uv.y);
} else if (kind == ${FACADE.slate}) {
  vec2 p = uv / vec2(0.32, 0.22); p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p); float id = hash21(floor(p) + seed);
  float near = 1.0 - smoothstep(0.03, 0.1, px);
  float lap = length(vec2((f.x - 0.5) * 1.0, max(0.0, 0.42 - f.y) * 1.2)) - 0.48;
  tone = base * (0.86 + 0.24 * mix(0.5, id, near));
  tone *= 1.0 - 0.32 * near * max(smoothstep(0.0, 0.08, lap), smoothstep(0.16, 0.0, f.y));
} else if (kind == ${FACADE.gravel}) {
  tone = base * (0.9 + 0.14 * softNoise(uv * 1.1 + seed) + 0.1 * (hash21(floor(uv * 14.0)) - 0.5));
  float rim = min(min(uv.x, uv.y), min(size.x - uv.x, size.y - uv.y));
  tone *= 0.72 + 0.28 * smoothstep(0.0, 0.7, rim);
} else if (kind == ${FACADE.sign}) {
  float ink = textureLod(uSigns, vec2(uv.x / size.x, vPlan.x + uv.y / size.y * vPlan.y), 0.0).r;
  vec3 letters = vec3(0.93, 0.87, 0.74);
  float rim = min(min(uv.x, uv.y), min(size.x - uv.x, size.y - uv.y));
  tone = mix(base, letters * 0.9, fill(abs(rim - 0.05) - 0.012, px));
  tone = mix(tone, letters, ink);
  glow = letters * vec3(1.0, 0.82, 0.55) * ink * uNight * 0.9;
} else if (kind == ${FACADE.lamp}) {
  glow = base * (0.25 + uNight * 1.6);
} else if (kind == ${FACADE.awning}) {
  float stripe = step(0.5, fract(uv.x / 0.62 + 0.25));
  float scallop = uv.y - 0.12 + 0.12 * abs(cos(uv.x / 0.31 * 1.5708));
  if (vPlan.x > 0.5 && scallop < 0.0) discard;
  tone = mix(base, vec3(0.86, 0.82, 0.74), stripe);
  glow = tone * vec3(1.0, 0.7, 0.4) * uNight * 0.22;
} else if (kind == ${FACADE.rail}) {
  float bars = min(abs(fract(uv.x / 0.13) - 0.5) * 0.13 - 0.013, min(abs(uv.y - size.y + 0.03) - 0.03, abs(uv.y - 0.05) - 0.018));
  if (bars > px * 0.5) discard;
} else if (kind == ${FACADE.clock}) {
  vec2 p = uv - size * 0.5; float r = length(p) / (size.x * 0.5);
  if (r > 1.0) discard;
  float a = atan(p.x, p.y);
  float tick = step(abs(fract(a / 6.2832 * 12.0 + 0.5) - 0.5), 0.07) * step(0.74, r) * step(r, 0.88);
  vec2 minuteHand = vec2(0.5, 0.866); vec2 hourHand = vec2(-0.866, 0.5);
  vec2 n = p / (size.x * 0.5);
  float hands = min(max(abs(n.x * minuteHand.y - n.y * minuteHand.x) - 0.03, max(-dot(n, minuteHand), dot(n, minuteHand) - 0.7)), max(abs(n.x * hourHand.y - n.y * hourHand.x) - 0.045, max(-dot(n, hourHand), dot(n, hourHand) - 0.48)));
  tone = mix(vec3(0.92, 0.88, 0.78), vec3(0.08, 0.1, 0.15), max(max(tick, step(0.92, r)), step(hands, 0.0)));
  glow = tone * vec3(1.0, 0.85, 0.6) * uNight * 0.8;
} else if (kind == ${FACADE.turf}) {
  tone = mix(vec3(0.16, 0.3, 0.09), vec3(0.3, 0.44, 0.13), softNoise(uv * 2.4)) * (0.85 + 0.3 * hash21(floor(uv * 18.0)));
} else if (kind == ${FACADE.mural}) {
  vec2 p = uv;
  tone = mix(vec3(0.62, 0.44, 0.28), vec3(0.24, 0.34, 0.38), smoothstep(0.0, size.y, p.y));
  float sun = length(p - vec2(size.x * 0.62, size.y * 0.62)) - size.y * 0.3;
  tone = mix(tone, vec3(0.80, 0.52, 0.22), fill(sun, px));
  tone = mix(tone, vec3(0.80, 0.74, 0.62), fill(abs(sun - 0.12) - 0.025, px));
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float ridge = size.y * (0.66 - k * 0.17) + 0.26 * sin(p.x * (0.62 + k * 0.17) + k * 2.1) + 0.1 * sin(p.x * 2.3 + k * 4.0);
    vec3 ink = i == 0 ? vec3(0.36, 0.42, 0.42) : i == 1 ? vec3(0.17, 0.26, 0.32) : i == 2 ? vec3(0.55, 0.30, 0.20) : vec3(0.10, 0.14, 0.20);
    tone = mix(tone, ink, fill(p.y - ridge, px));
    tone = mix(tone, vec3(0.80, 0.74, 0.62), fill(abs(p.y - ridge) - 0.022, px));
  }
  vec2 tag = vec2(mod(p.x + 1.4, 5.2) - 2.6, p.y - size.y * 0.34);
  float squiggle = abs(length(tag - vec2(clamp(tag.x, -0.8, 0.8), 0.16 * sin(tag.x * 6.0))) - 0.01) - 0.05;
  tone = mix(tone, vec3(0.84, 0.78, 0.66), fill(squiggle, px));
  tone *= 0.9 + 0.12 * softNoise(uv * 3.0);
}
diffuseColor.rgb = tone;
`;
