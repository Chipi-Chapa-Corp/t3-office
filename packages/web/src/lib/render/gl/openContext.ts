import type { WebGL } from "./glState.ts";

const SHADER_EXTENSIONS = ["WEBGL_multi_draw", "OES_texture_float_linear", "KHR_parallel_shader_compile"] as const;

export function openContext(canvas: HTMLCanvasElement, powerPreference: WebGLPowerPreference): WebGL {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference,
  });
  if (!gl) throw new Error("WebGL 2 is not available");
  for (const extension of SHADER_EXTENSIONS) gl.getExtension(extension);
  return gl;
}
