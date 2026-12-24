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
  const spokes = Array.from({ length: SPOKES }, (_, i) => Math.cos((Math.PI * (i + 0.5)) / SPOKES));
  return profileOf((cosine) => {
    const sine = Math.sqrt(1 - cosine * cosine);
    let light = 0;
    for (const ring of rings) {
      const along = cosine * ring.cosine;
      const across = sine * Math.sqrt(1 - ring.cosine * ring.cosine);
      for (const spoke of spokes) light += ring.weight * sample(profile, along + across * spoke);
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

const FACES: readonly ((u: number, v: number) => readonly [number, number, number])[] = [
  (u, v) => [1, -v, -u],
  (u, v) => [-1, -v, u],
  (u, v) => [u, 1, v],
  (u, v) => [u, -1, -v],
  (u, v) => [u, -v, 1],
  (u, v) => [-u, -v, -1],
];

export function createSkyEnvironment(): THREE.CubeTexture {
  const blurred = [skyChannel("r"), skyChannel("g"), skyChannel("b"), sunGlow()].map((profile) => spread(profile, gaussian));
  const opaque = THREE.DataUtils.toHalfFloat(1);
  const faces = FACES.map(() => ({ width: FACE_SIZE, height: FACE_SIZE, mipmaps: [] as THREE.CompressedTextureMipmap[] }));
  for (let level = 0; level < LEVELS; level += 1) {
    const size = FACE_SIZE >> level;
    const roughness = 1 - Math.sqrt(1 - level / (LEVELS - 1));
    const [red, green, blue, sun] = level === 0 ? blurred : blurred.map((profile) => spread(profile, ggx(roughness)));
    FACES.forEach((directionOf, face) => {
      const data = new Uint16Array(size * size * 4);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const [dx, dy, dz] = directionOf(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
          const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const height = dy / length;
          const glow = sample(sun!, (dx * SUNWARD.x + dy * SUNWARD.y + dz * SUNWARD.z) / length);
          const at = (y * size + x) * 4;
          data[at] = THREE.DataUtils.toHalfFloat(sample(red!, height) + SUN.r * glow);
          data[at + 1] = THREE.DataUtils.toHalfFloat(sample(green!, height) + SUN.g * glow);
          data[at + 2] = THREE.DataUtils.toHalfFloat(sample(blue!, height) + SUN.b * glow);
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
