import * as THREE from "three";

const SLOTS = 4;
const REACH = 13;

export interface Lamp {
  readonly at: THREE.Vector3;
  readonly ahead: THREE.Vector3;
  readonly strength: number;
}

export const beamUniforms = {
  uLamps: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
  uAhead: { value: Array.from({ length: SLOTS }, () => new THREE.Vector3(0, 0, 1)) },
};

export const BEAM_GLSL = `
uniform vec4 uLamps[${SLOTS}];
uniform vec3 uAhead[${SLOTS}];
vec3 beamAt(vec3 spot, vec3 normal) {
  float light = 0.0;
  for (int i = 0; i < ${SLOTS}; i++) {
    vec3 offset = spot - uLamps[i].xyz;
    float away = length(offset);
    if (away < ${REACH.toFixed(1)} * sign(uLamps[i].w)) {
      offset /= away;
      float core = dot(offset, uAhead[i]);
      light += uLamps[i].w * (0.4 + 0.6 * max(0.0, -dot(offset, normal))) * (smoothstep(0.86, 0.985, core) + 0.18 * smoothstep(0.4, 0.95, core)) * (1.0 - smoothstep(6.0, ${REACH.toFixed(1)}, away)) / (1.0 + away * away * 0.035);
    }
  }
  return vec3(1.0, 0.84, 0.58) * light;
}
`;

export function shineLamps(lamps: readonly Lamp[], focus: THREE.Vector3): void {
  const nearest = lamps.toSorted((a, b) => a.at.distanceToSquared(focus) - b.at.distanceToSquared(focus));
  beamUniforms.uLamps.value.forEach((slot, i) => {
    const lamp = nearest[i];
    slot.set(lamp?.at.x ?? 0, lamp?.at.y ?? 0, lamp?.at.z ?? 0, lamp?.strength ?? 0);
    if (lamp) beamUniforms.uAhead.value[i]!.copy(lamp.ahead);
  });
}
