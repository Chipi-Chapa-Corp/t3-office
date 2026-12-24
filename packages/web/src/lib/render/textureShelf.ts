import * as THREE from "three";

const MAX_IMAGE_SIDE = 512;
const FIRST_CAPACITY = 8;

export type TextureUploader = Pick<THREE.WebGLRenderer, "initTexture" | "copyTextureToTexture">;

interface ShelvedTexture {
  readonly layer: number;
  version: number;
  users: number;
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
  readonly #shelved = new Map<THREE.Texture, ShelvedTexture>();
  readonly #waiting = new Set<THREE.Texture>();
  readonly #freeLayers: number[] = [];
  readonly #at = new THREE.Vector3();
  #layerCount = 0;

  constructor(sample: THREE.Texture) {
    const { width, height } = sample.image as { width: number; height: number };
    this.array = new THREE.DataArrayTexture(null, width, height, 0);
    this.array.source.dataReady = false;
    this.array.colorSpace = sample.colorSpace;
    this.array.wrapS = sample.wrapS;
    this.array.wrapT = sample.wrapT;
    this.array.minFilter = sample.minFilter;
    this.array.magFilter = sample.magFilter;
    this.array.anisotropy = sample.anisotropy;
    this.array.generateMipmaps = sample.generateMipmaps;
  }

  acquire(texture: THREE.Texture): number {
    const known = this.#shelved.get(texture);
    if (known) {
      known.users += 1;
      return known.layer;
    }
    const layer = this.#freeLayers.pop() ?? this.#layerCount++;
    this.#shelved.set(texture, { layer, version: texture.version, users: 1 });
    this.#waiting.add(texture);
    return layer;
  }

  release(texture: THREE.Texture): void {
    const known = this.#shelved.get(texture)!;
    known.users -= 1;
    if (known.users > 0) return;
    this.#shelved.delete(texture);
    this.#waiting.delete(texture);
    this.#freeLayers.push(known.layer);
  }

  upload(uploader: TextureUploader): void {
    for (const [texture, shelved] of this.#shelved) {
      if (texture.version === shelved.version) continue;
      shelved.version = texture.version;
      this.#waiting.add(texture);
    }
    if (this.#waiting.size === 0) return;
    const { array } = this;
    array.mipmapsAutoUpdate = false;
    if (this.#layerCount > array.image.depth) this.#grow(uploader);
    let left = this.#waiting.size;
    for (const texture of this.#waiting) {
      left -= 1;
      array.flipY = texture.flipY;
      array.mipmapsAutoUpdate = left === 0;
      uploader.copyTextureToTexture(texture, array, null, this.#at.setZ(this.#shelved.get(texture)!.layer));
    }
    this.#waiting.clear();
  }

  dispose(): void {
    this.array.dispose();
  }

  #grow(uploader: TextureUploader): void {
    const { array } = this;
    array.dispose();
    array.image.depth = Math.max(FIRST_CAPACITY, THREE.MathUtils.ceilPowerOfTwo(this.#layerCount));
    array.needsUpdate = true;
    uploader.initTexture(array);
    for (const texture of this.#shelved.keys()) this.#waiting.add(texture);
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

  upload(uploader: TextureUploader): void {
    for (const shelf of this.#shelves.values()) shelf.upload(uploader);
  }

  dispose(): void {
    for (const shelf of this.#shelves.values()) shelf.dispose();
    this.#shelves.clear();
  }
}
