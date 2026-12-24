import * as THREE from "three";

const FACE_SIZE = 64;
const LEVELS = 4;
const PROFILE_STEPS = 128;
const RINGS = 16;
const SPOKES = 6;
const BLUR = 0.04;

const ZENITH = new THREE.Color(0x52b2fa);
const HORIZON = new THREE.Color(0xd2f0ff);
const GROUND = new THREE.Color(0x889984);
const SUN = new THREE.Color(0xfffaf0);
const SUNWARD = new THREE.Vector3(-0.48, 0.68, 0.55).normalize();

type Profile = Float32Array;
type Lobe = (portion: number) => { readonly cosine: number; readonly weight: number };

function profileOf(shade: (cosine: number) => number): Profile {
  return Float32Array.from({ length: PROFILE_STEPS + 2 }, (_, i) => shade(Math.min(1, (i / PROFILE_STEPS) * 2 - 1)));
}

function sample(profile: Profile, cosine: number): number {
  const at = (cosine + 1) * 0.5 * PROFILE_STEPS;
  const i = at | 0;
  return profile[i]! + (profile[i + 1]! - profile[i]!) * (at - i);
}

function spread(profile: Profile, lobe: Lobe): Profile {
  const rings = Array.from({ length: RINGS }, (_, i) => lobe((i + 0.5) / RINGS)).filter(({ weight }) => weight > 0);
  const total = rings.reduce((sum, { weight }) => sum + weight, 0) * SPOKES;
  const cosines = Float64Array.from(rings, ({ cosine }) => cosine);
  const sines = cosines.map((cosine) => Math.sqrt(1 - cosine * cosine));
  const weights = Float64Array.from(rings, ({ weight }) => weight);
  const spokes = Float64Array.from({ length: SPOKES }, (_, i) => Math.cos((Math.PI * (i + 0.5)) / SPOKES));
  return profileOf((cosine) => {
    const sine = Math.sqrt(1 - cosine * cosine);
    let light = 0;
    for (let ring = 0; ring < weights.length; ring += 1) {
      const along = cosine * cosines[ring]!;
      const across = sine * sines[ring]!;
      for (let spoke = 0; spoke < SPOKES; spoke += 1) light += weights[ring]! * sample(profile, along + across * spokes[spoke]!);
    }
    return light / total;
  });
}

const gaussian: Lobe = (portion) => {
  const angle = BLUR * Math.sqrt(-2 * Math.log(1 - portion * (1 - Math.exp(-4.5))));
  return { cosine: Math.cos(angle), weight: Math.sin(angle) / angle };
};

function ggx(roughness: number): Lobe {
  const alpha2 = roughness ** 4;
  return (portion) => {
    const cosine = (1 - portion - alpha2 * portion) / (1 - portion + alpha2 * portion);
    return { cosine, weight: cosine };
  };
}

function skyChannel(channel: "r" | "g" | "b"): Profile {
  return profileOf((height) => {
    const sky = THREE.MathUtils.lerp(HORIZON[channel], ZENITH[channel], Math.max(height, 0) ** 0.56);
    return THREE.MathUtils.lerp(sky, GROUND[channel], THREE.MathUtils.smoothstep(-height, 0, 0.36));
  });
}

const sunGlow = (): Profile =>
  profileOf((cosine) => Math.max(cosine, 0) ** 12 * 0.28 + THREE.MathUtils.smoothstep(cosine, 0.96, 1) * 2.1);

const FACES: readonly { readonly ahead: THREE.Vector3Tuple; readonly right: THREE.Vector3Tuple; readonly down: THREE.Vector3Tuple }[] = [
  { ahead: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  { ahead: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  { ahead: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  { ahead: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  { ahead: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  { ahead: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
];

export function createSkyEnvironment(): THREE.CubeTexture {
  const { toHalfFloat } = THREE.DataUtils;
  const blurred = [skyChannel("r"), skyChannel("g"), skyChannel("b"), sunGlow()].map((profile) => spread(profile, gaussian));
  const opaque = toHalfFloat(1);
  const faces = FACES.map(() => ({ width: FACE_SIZE, height: FACE_SIZE, mipmaps: [] as THREE.CompressedTextureMipmap[] }));
  for (let level = 0; level < LEVELS; level += 1) {
    const size = FACE_SIZE >> level;
    const roughness = 1 - Math.sqrt(1 - level / (LEVELS - 1));
    const [red, green, blue, sun] = level === 0 ? blurred : blurred.map((profile) => spread(profile, ggx(roughness)));
    FACES.forEach(({ ahead: [ax, ay, az], right: [rx, ry, rz], down: [lx, ly, lz] }, face) => {
      const data = new Uint16Array(size * size * 4);
      let at = 0;
      for (let y = 0; y < size; y += 1) {
        const v = ((y + 0.5) / size) * 2 - 1;
        for (let x = 0; x < size; x += 1, at += 4) {
          const u = ((x + 0.5) / size) * 2 - 1;
          const dx = ax + rx * u + lx * v;
          const dy = ay + ry * u + ly * v;
          const dz = az + rz * u + lz * v;
          const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const height = dy / length;
          const glow = sample(sun!, (dx * SUNWARD.x + dy * SUNWARD.y + dz * SUNWARD.z) / length);
          data[at] = toHalfFloat(sample(red!, height) + SUN.r * glow);
          data[at + 1] = toHalfFloat(sample(green!, height) + SUN.g * glow);
          data[at + 2] = toHalfFloat(sample(blue!, height) + SUN.b * glow);
          data[at + 3] = opaque;
        }
      }
      faces[face]!.mipmaps.push({ data, width: size, height: size });
    });
  }
  const texture = new THREE.CubeTexture(faces);
  texture.mipmaps = faces[0]!.mipmaps;
  texture.type = THREE.HalfFloatType;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.isPMREMTexture = true;
  texture.needsUpdate = true;
  return texture;
}
