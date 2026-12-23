import * as THREE from "three";

const MAX_IMAGE_SIDE = 512;
const FIRST_CAPACITY = 8;

interface ShelvedTexture {
  readonly layer: number;
  version: number;
  users: number;
}

function readPixels(texture: THREE.Texture): Uint8ClampedArray {
  const image = texture.image as HTMLCanvasElement | ImageBitmap;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  if (texture.flipY) {
    context.translate(0, image.height);
    context.scale(1, -1);
  }
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height).data;
}

function shelfKey(texture: THREE.Texture): string | null {
  const image = texture.image as { readonly width: number; readonly height: number } | null;
  if (
    !image ||
    texture instanceof THREE.DataTexture ||
    texture instanceof THREE.CompressedTexture ||
    texture instanceof THREE.VideoTexture ||
    texture.mapping !== THREE.UVMapping ||
    texture.format !== THREE.RGBAFormat ||
    texture.type !== THREE.UnsignedByteType ||
    texture.channel !== 0 ||
    !texture.matrixAutoUpdate ||
    texture.rotation !== 0 ||
    texture.repeat.x !== 1 ||
    texture.repeat.y !== 1 ||
    texture.offset.x !== 0 ||
    texture.offset.y !== 0 ||
    Math.max(image.width, image.height) > MAX_IMAGE_SIDE
  ) {
    return null;
  }
  return [
    image.width,
    image.height,
    texture.colorSpace,
    texture.wrapS,
    texture.wrapT,
    texture.minFilter,
    texture.magFilter,
    texture.anisotropy,
    texture.generateMipmaps,
  ].join(",");
}

export class TextureShelf {
  readonly array: THREE.DataArrayTexture;
  readonly #layerBytes: number;
  readonly #shelved = new Map<THREE.Texture, ShelvedTexture>();
  readonly #freeLayers: number[] = [];
  #layerCount = 0;

  constructor(sample: THREE.Texture) {
    const { width, height } = sample.image as { width: number; height: number };
    this.#layerBytes = width * height * 4;
    this.array = new THREE.DataArrayTexture(new Uint8Array(this.#layerBytes * FIRST_CAPACITY), width, height, FIRST_CAPACITY);
    this.array.colorSpace = sample.colorSpace;
    this.array.wrapS = sample.wrapS;
    this.array.wrapT = sample.wrapT;
    this.array.minFilter = sample.minFilter;
    this.array.magFilter = sample.magFilter;
    this.array.anisotropy = sample.anisotropy;
    this.array.generateMipmaps = sample.generateMipmaps;
    this.array.needsUpdate = true;
  }

  acquire(texture: THREE.Texture): number {
    const known = this.#shelved.get(texture);
    if (known) {
      known.users += 1;
      return known.layer;
    }
    const layer = this.#freeLayers.pop() ?? this.#layerCount++;
    if (layer >= this.array.image.depth) this.#grow();
    this.#shelved.set(texture, { layer, version: texture.version, users: 1 });
    this.#write(texture, layer);
    return layer;
  }

  release(texture: THREE.Texture): void {
    const known = this.#shelved.get(texture)!;
    known.users -= 1;
    if (known.users > 0) return;
    this.#shelved.delete(texture);
    this.#freeLayers.push(known.layer);
  }

  update(): void {
    for (const [texture, shelved] of this.#shelved) {
      if (texture.version === shelved.version) continue;
      shelved.version = texture.version;
      this.#write(texture, shelved.layer);
    }
  }

  dispose(): void {
    this.array.dispose();
  }

  #write(texture: THREE.Texture, layer: number): void {
    this.array.image.data!.set(readPixels(texture), layer * this.#layerBytes);
    this.array.addLayerUpdate(layer);
    this.array.needsUpdate = true;
  }

  #grow(): void {
    const { data, width, height, depth } = this.array.image;
    const grown = new Uint8Array(this.#layerBytes * depth * 2);
    grown.set(data!);
    this.array.dispose();
    for (let layer = 0; layer < depth; layer += 1) this.array.addLayerUpdate(layer);
    this.array.image = { data: grown, width, height, depth: depth * 2 };
    this.array.needsUpdate = true;
  }
}

export class TextureShelves {
  readonly #shelves = new Map<string, TextureShelf>();

  shelfFor(texture: THREE.Texture): TextureShelf | null {
    const key = shelfKey(texture);
    if (key === null) return null;
    let shelf = this.#shelves.get(key);
    if (!shelf) {
      shelf = new TextureShelf(texture);
      this.#shelves.set(key, shelf);
    }
    return shelf;
  }

  update(): void {
    for (const shelf of this.#shelves.values()) shelf.update();
  }

  dispose(): void {
    for (const shelf of this.#shelves.values()) shelf.dispose();
    this.#shelves.clear();
  }
}
