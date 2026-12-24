import * as THREE from "three";
import { RowTexture } from "../rowTexture.ts";
import type { GlState, WebGL } from "./glState.ts";

interface GpuTexture {
  readonly handle: WebGLTexture;
  readonly target: number;
  version: number;
  allocation: string;
  sampling: string;
  release(): void;
}

interface TextureFormat {
  readonly format: number;
  readonly type: number;
  readonly internal: number;
}

interface PixelBlock {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly data: ArrayBufferView | null;
}

interface CubeFace {
  readonly mipmaps: readonly { readonly width: number; readonly height: number; readonly data: ArrayBufferView }[];
}

const UPLOAD_UNIT = 0;

export class TextureStore {
  readonly maxAnisotropy: number;
  readonly #state: GlState;
  readonly #anisotropy: EXT_texture_filter_anisotropic | null;
  readonly #uploaded = new Map<THREE.Texture, GpuTexture>();
  readonly #blanks = new Map<number, WebGLTexture>();

  constructor(state: GlState) {
    this.#state = state;
    this.#anisotropy = state.gl.getExtension("EXT_texture_filter_anisotropic");
    this.maxAnisotropy = this.#anisotropy
      ? (state.gl.getParameter(this.#anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
      : 0;
  }

  bind(unit: number, target: number, texture: THREE.Texture | null): void {
    const known = texture === null ? undefined : this.#uploaded.get(texture);
    if (texture instanceof THREE.VideoTexture) texture.update();
    if (texture === null || (known === undefined && (texture.isRenderTargetTexture || texture.version === 0))) {
      this.#state.bindTexture(unit, target, this.#blank(target, unit));
      return;
    }
    const isCurrent = known !== undefined && (known.version === texture.version || texture.isRenderTargetTexture);
    const { handle } = isCurrent ? known : this.#upload(texture, unit);
    this.#state.bindTexture(unit, target, handle);
  }

  refreshRows(texture: RowTexture): void {
    if (!texture.hasDirtyRows) return;
    texture.hasDirtyRows = false;
    const { dirtyRows, data, rowLength, image } = texture;
    const known = this.#uploaded.get(texture);
    if (known === undefined) {
      dirtyRows.fill(0);
      return;
    }
    const { gl } = this.#state;
    this.#state.bindTexture(UPLOAD_UNIT, gl.TEXTURE_2D, known.handle);
    this.#state.activateUnit(UPLOAD_UNIT);
    this.#resetUnpacking();
    const { format, type } = data instanceof Float32Array ? { format: gl.RGBA, type: gl.FLOAT } : { format: gl.RG_INTEGER, type: gl.UNSIGNED_INT };
    for (let first = 0; first < dirtyRows.length; first += 1) {
      if (dirtyRows[first] === 0) continue;
      let end = first;
      while (dirtyRows[end] === 1) dirtyRows[end++] = 0;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, image.width, end - first, format, type, data, first * rowLength);
      first = end;
    }
  }

  handleOf(texture: THREE.Texture): WebGLTexture {
    return this.#uploaded.get(texture)!.handle;
  }

  initialize(texture: THREE.Texture): void {
    const uploaded = this.#uploaded.get(texture);
    if (uploaded?.version !== texture.version) this.#upload(texture, 0);
  }

  copyToLayer(picture: THREE.Texture, array: THREE.DataArrayTexture, layer: number): void {
    const { gl } = this.#state;
    const { width, height } = array.image;
    const { format, type } = describeFormat(gl, picture);
    this.#activate(array);
    this.#unpackLike(picture);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, width, height, 1, format, type, picture.image as TexImageSource);
  }

  refreshMipmaps(array: THREE.DataArrayTexture): void {
    this.#activate(array);
    this.#state.gl.generateMipmap(this.#state.gl.TEXTURE_2D_ARRAY);
  }

  adopt(texture: THREE.Texture, target: number): WebGLTexture {
    this.forget(texture);
    return this.#create(texture, target).handle;
  }

  formatOf(texture: THREE.Texture): TextureFormat {
    return describeFormat(this.#state.gl, texture);
  }

  applySampling(texture: THREE.Texture, target: number): void {
    const { gl } = this.#state;
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrapping(gl, texture.wrapS));
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrapping(gl, texture.wrapT));
    if (target === gl.TEXTURE_3D || target === gl.TEXTURE_2D_ARRAY) {
      const { wrapR } = texture as THREE.Data3DTexture;
      gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrapping(gl, wrapR));
    }
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filtering(gl, texture.magFilter));
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filtering(gl, texture.minFilter));
    const { compareFunction } = texture as THREE.DepthTexture;
    if (compareFunction) {
      gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, compareFunction);
    }
    const blendsMips = texture.minFilter === THREE.LinearMipmapLinearFilter || texture.minFilter === THREE.NearestMipmapLinearFilter;
    if (this.#anisotropy && texture.anisotropy > 1 && texture.magFilter !== THREE.NearestFilter && blendsMips) {
      gl.texParameterf(target, this.#anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(texture.anisotropy, this.maxAnisotropy));
    }
  }

  forget(texture: THREE.Texture): void {
    this.#uploaded.get(texture)?.release();
  }

  dispose(): void {
    for (const { release } of [...this.#uploaded.values()]) release();
    for (const blank of this.#blanks.values()) this.#state.gl.deleteTexture(blank);
    this.#blanks.clear();
  }

  #create(texture: THREE.Texture, target: number): GpuTexture {
    const { gl } = this.#state;
    const handle = gl.createTexture();
    const release = () => {
      texture.removeEventListener("dispose", release);
      this.#uploaded.delete(texture);
      this.#state.forgetTexture(handle);
      gl.deleteTexture(handle);
    };
    texture.addEventListener("dispose", release);
    const created: GpuTexture = { handle, target, version: -1, allocation: "", sampling: "", release };
    this.#uploaded.set(texture, created);
    return created;
  }

  #blank(target: number, unit: number): WebGLTexture {
    const known = this.#blanks.get(target);
    if (known) return known;
    const { gl } = this.#state;
    const handle = gl.createTexture();
    this.#blanks.set(target, handle);
    this.#state.bindTexture(unit, target, handle);
    this.#state.activateUnit(unit);
    const pixel = new Uint8Array(4);
    this.#resetUnpacking();
    if (target === gl.TEXTURE_CUBE_MAP) {
      for (let face = 0; face < 6; face += 1) {
        gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      }
    } else if (target === gl.TEXTURE_2D) {
      gl.texImage2D(target, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    } else {
      gl.texImage3D(target, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return handle;
  }

  #activate(array: THREE.DataArrayTexture): void {
    this.#state.bindTexture(UPLOAD_UNIT, this.#state.gl.TEXTURE_2D_ARRAY, this.handleOf(array));
    this.#state.activateUnit(UPLOAD_UNIT);
  }

  #unpackLike({ flipY, premultiplyAlpha, unpackAlignment }: THREE.Texture): void {
    const { gl } = this.#state;
    this.#state.setUnpacking(gl.UNPACK_FLIP_Y_WEBGL, flipY);
    this.#state.setUnpacking(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplyAlpha);
    this.#state.setUnpacking(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.#state.setUnpacking(gl.UNPACK_ALIGNMENT, unpackAlignment);
  }

  #resetUnpacking(): void {
    const { gl } = this.#state;
    this.#state.setUnpacking(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.#state.setUnpacking(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.#state.setUnpacking(gl.UNPACK_ALIGNMENT, 4);
  }

  #upload(texture: THREE.Texture, unit: number): GpuTexture {
    const { gl } = this.#state;
    const target = targetOf(gl, texture);
    const isFlat = target === gl.TEXTURE_2D || target === gl.TEXTURE_CUBE_MAP;
    const { format, type, internal } = describeFormat(gl, texture);
    const image = (texture instanceof THREE.CubeTexture ? texture.images[0] : texture.image) as PixelBlock | TexImageSource;
    const { width, height } = sizeOf(image);
    const depth = isFlat ? 1 : (image as PixelBlock).depth;
    const { mipmaps } = texture as { mipmaps: readonly (PixelBlock | TexImageSource)[] };
    const levels = texture.generateMipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : Math.max(1, mipmaps.length);
    const isVideo = texture instanceof THREE.VideoTexture;
    const allocation = [internal, width, height, depth, levels].join();
    let uploaded = this.#uploaded.get(texture);
    const isAllocated = uploaded?.allocation === allocation;
    if (uploaded && !isAllocated && uploaded.allocation !== "" && !isVideo) {
      uploaded.release();
      uploaded = undefined;
    }
    uploaded ??= this.#create(texture, target);
    this.#state.bindTexture(unit, target, uploaded.handle);
    this.#state.activateUnit(unit);
    this.#unpackLike(texture);
    const sampling = describeSampling(texture);
    if (uploaded.sampling !== sampling) this.applySampling(texture, target);
    uploaded.sampling = sampling;
    if (!isAllocated && !isVideo) {
      if (isFlat) gl.texStorage2D(target, levels, internal, width, height);
      else gl.texStorage3D(target, levels, internal, width, height, depth);
    }
    uploaded.allocation = allocation;
    uploaded.version = texture.version;
    if (isVideo) {
      gl.texImage2D(target, 0, internal, format, type, texture.image);
    } else if (texture instanceof THREE.CubeTexture) {
      (texture.images as readonly CubeFace[]).forEach((face, side) => {
        face.mipmaps.forEach((mip, level) => {
          gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + side, level, 0, 0, mip.width, mip.height, format, type, mip.data);
        });
      });
    } else {
      const sources = mipmaps.length > 0 ? mipmaps : [image];
      sources.forEach((source, level) => {
        if (isPixelBlock(source)) {
          if (source.data === null) return;
          if (target === gl.TEXTURE_2D) {
            gl.texSubImage2D(target, level, 0, 0, source.width, source.height, format, type, source.data);
          } else {
            gl.texSubImage3D(target, level, 0, 0, 0, source.width, source.height, source.depth, format, type, source.data);
          }
        } else gl.texSubImage2D(target, level, 0, 0, format, type, source);
      });
    }
    if (texture.generateMipmaps && mipmaps.length === 0) gl.generateMipmap(target);
    texture.onUpdate?.(texture);
    return uploaded;
  }
}

function isPixelBlock(image: PixelBlock | TexImageSource): image is PixelBlock {
  return "data" in image && !(image instanceof ImageData);
}

function sizeOf(image: PixelBlock | TexImageSource): { readonly width: number; readonly height: number } {
  if (image instanceof HTMLVideoElement) return { width: image.videoWidth, height: image.videoHeight };
  if (image instanceof HTMLImageElement) return { width: image.naturalWidth, height: image.naturalHeight };
  return image as PixelBlock;
}

function targetOf(gl: WebGL, texture: THREE.Texture): number {
  if (texture instanceof THREE.DataArrayTexture) return gl.TEXTURE_2D_ARRAY;
  if (texture instanceof THREE.Data3DTexture) return gl.TEXTURE_3D;
  if (texture instanceof THREE.CubeTexture) return gl.TEXTURE_CUBE_MAP;
  return gl.TEXTURE_2D;
}

function describeSampling({ wrapS, wrapT, magFilter, minFilter, anisotropy }: THREE.Texture): string {
  return [wrapS, wrapT, magFilter, minFilter, anisotropy].join();
}

function wrapping(gl: WebGL, value: THREE.Wrapping): number {
  if (value === THREE.RepeatWrapping) return gl.REPEAT;
  return value === THREE.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
}

function filtering(gl: WebGL, value: THREE.TextureFilter): number {
  switch (value) {
    case THREE.NearestFilter:
      return gl.NEAREST;
    case THREE.NearestMipmapNearestFilter:
      return gl.NEAREST_MIPMAP_NEAREST;
    case THREE.NearestMipmapLinearFilter:
      return gl.NEAREST_MIPMAP_LINEAR;
    case THREE.LinearMipmapNearestFilter:
      return gl.LINEAR_MIPMAP_NEAREST;
    case THREE.LinearMipmapLinearFilter:
      return gl.LINEAR_MIPMAP_LINEAR;
    default:
      return gl.LINEAR;
  }
}

function describeFormat(gl: WebGL, texture: THREE.Texture): TextureFormat {
  const isDisplayColor = texture.colorSpace === THREE.SRGBColorSpace && !(texture instanceof THREE.VideoTexture);
  const key = `${texture.format}:${texture.type}`;
  switch (key) {
    case `${THREE.RGBAFormat}:${THREE.UnsignedByteType}`:
      return { format: gl.RGBA, type: gl.UNSIGNED_BYTE, internal: isDisplayColor ? gl.SRGB8_ALPHA8 : gl.RGBA8 };
    case `${THREE.RGBAFormat}:${THREE.HalfFloatType}`:
      return { format: gl.RGBA, type: gl.HALF_FLOAT, internal: gl.RGBA16F };
    case `${THREE.RGBAFormat}:${THREE.FloatType}`:
      return { format: gl.RGBA, type: gl.FLOAT, internal: gl.RGBA32F };
    case `${THREE.RGFormat}:${THREE.HalfFloatType}`:
      return { format: gl.RG, type: gl.HALF_FLOAT, internal: gl.RG16F };
    case `${THREE.RGFormat}:${THREE.UnsignedByteType}`:
      return { format: gl.RG, type: gl.UNSIGNED_BYTE, internal: gl.RG8 };
    case `${THREE.RedFormat}:${THREE.UnsignedByteType}`:
      return { format: gl.RED, type: gl.UNSIGNED_BYTE, internal: gl.R8 };
    case `${THREE.RedFormat}:${THREE.FloatType}`:
      return { format: gl.RED, type: gl.FLOAT, internal: gl.R32F };
    case `${THREE.RedFormat}:${THREE.HalfFloatType}`:
      return { format: gl.RED, type: gl.HALF_FLOAT, internal: gl.R16F };
    case `${THREE.RedIntegerFormat}:${THREE.UnsignedIntType}`:
      return { format: gl.RED_INTEGER, type: gl.UNSIGNED_INT, internal: gl.R32UI };
    case `${THREE.RGIntegerFormat}:${THREE.UnsignedIntType}`:
      return { format: gl.RG_INTEGER, type: gl.UNSIGNED_INT, internal: gl.RG32UI };
    case `${THREE.DepthFormat}:${THREE.UnsignedIntType}`:
      return { format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, internal: gl.DEPTH_COMPONENT24 };
    case `${THREE.DepthFormat}:${THREE.FloatType}`:
      return { format: gl.DEPTH_COMPONENT, type: gl.FLOAT, internal: gl.DEPTH_COMPONENT32F };
    default:
      throw new Error(`Unsupported texture format ${key}`);
  }
}
