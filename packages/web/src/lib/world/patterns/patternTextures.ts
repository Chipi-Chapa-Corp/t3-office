import * as THREE from "three";
import { onRelease } from "../../releases.ts";
import { MURALS, type Painted, PICTURES, type Sheet, TEXTURES, WEAVES } from "./sheet.ts";

export const patternUniforms = { uWeaves: { value: null as THREE.Texture | null }, uPictures: { value: null as THREE.Texture | null }, uMurals: { value: null as THREE.Texture | null } };

const GREY = new Uint8ClampedArray([128, 128]);
const blank = () => wrap(GREY, { size: 1, layers: 1, channels: 2 }, THREE.RGFormat, THREE.RepeatWrapping);
export const textureUniforms = { uTextures: { value: blank() } };

function wrap(pixels: Painted["weaves"], { size, layers }: Sheet, format: THREE.PixelFormat, wrapping: THREE.Wrapping): THREE.DataArrayTexture {
  const texture = new THREE.DataArrayTexture(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.length), size, size, layers);
  texture.format = format;
  texture.wrapS = texture.wrapT = wrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function hangPatterns({ weaves, pictures, murals }: Painted): void {
  patternUniforms.uWeaves.value = wrap(weaves, WEAVES, THREE.RGFormat, THREE.RepeatWrapping);
  patternUniforms.uPictures.value = wrap(pictures, PICTURES, THREE.RGBAFormat, THREE.ClampToEdgeWrapping);
  patternUniforms.uMurals.value = wrap(murals, MURALS, THREE.RGBAFormat, THREE.ClampToEdgeWrapping);
}

export function hangTextures(pixels: Uint8ClampedArray<ArrayBuffer>): void {
  textureUniforms.uTextures.value.dispose();
  textureUniforms.uTextures.value = wrap(pixels, TEXTURES, THREE.RGFormat, THREE.RepeatWrapping);
}

onRelease(() => {
  textureUniforms.uTextures.value.dispose();
  textureUniforms.uTextures.value = blank();
  for (const uniform of Object.values(patternUniforms)) {
    uniform.value?.dispose();
    uniform.value = null;
  }
});
