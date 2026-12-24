import * as THREE from "three";

const SLOTS = 6;
const SPRING = 7;
const FULL_RUSTLE_SPEED = 2.5;

export const footfallUniforms = {
  uWalkers: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, -100, 0, 0)) },
};

export const FOOTFALL_GLSL = `
uniform vec4 uWalkers[${SLOTS}];
vec3 partAround(vec3 spot, float reach) {
  vec3 parted = vec3(0.0);
  for (int i = 0; i < ${SLOTS}; i++) {
    vec4 walker = uWalkers[i];
    vec2 away = spot.xz - walker.xz;
    float near = 1.0 - smoothstep(reach * 0.3, reach, length(away));
    near *= smoothstep(-0.9, -0.3, spot.y - walker.y) * (1.0 - smoothstep(1.6, 2.1, spot.y - walker.y));
    parted += vec3(normalize(away + 0.001), walker.w) * near;
  }
  return parted;
}
`;

export class Footfall {
  readonly #trails = new WeakMap<THREE.Vector3, THREE.Vector4>();
  readonly #nearest: THREE.Vector3[] = [];

  update(walkers: readonly THREE.Vector3[], focus: THREE.Vector3, dt: number): void {
    this.#nearest.splice(0, Infinity, ...walkers);
    this.#nearest.sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus));
    footfallUniforms.uWalkers.value.forEach((slot, i) => {
      const walker = this.#nearest[i];
      if (!walker) {
        slot.set(0, -100, 0, 0);
        return;
      }
      const trail = this.#trails.get(walker) ?? new THREE.Vector4(walker.x, walker.y, walker.z, 0);
      this.#trails.set(walker, trail);
      const follow = Math.min(1, dt * SPRING);
      const lag = Math.hypot(walker.x - trail.x, walker.z - trail.z);
      trail.x += (walker.x - trail.x) * follow;
      trail.y = walker.y;
      trail.z += (walker.z - trail.z) * follow;
      trail.w = Math.min(1, (lag * SPRING) / FULL_RUSTLE_SPEED);
      slot.copy(trail);
    });
  }
}
