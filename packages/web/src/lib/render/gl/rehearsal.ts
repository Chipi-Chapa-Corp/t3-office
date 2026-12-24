import { GlState } from "./glState.ts";
import { openContext } from "./openContext.ts";
import { SceneProgram } from "./program.ts";
import type { RawShader } from "./shaderSource.ts";

const POLL_MS = 8;

const lengthOf = ({ vertexShader, fragmentShader }: RawShader): number => vertexShader.length + fragmentShader.length;

export async function rehearse(shaders: readonly RawShader[], powerPreference: WebGLPowerPreference): Promise<void> {
  const gl = openContext(document.createElement("canvas"), powerPreference);
  if (!gl) return;
  const state = new GlState(gl);
  for (const shader of shaders.toSorted((left, right) => lengthOf(left) - lengthOf(right))) {
    const program = new SceneProgram(state, shader, false);
    while (!program.isReady()) await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    await new Promise(requestAnimationFrame);
  }
  gl.getExtension("WEBGL_lose_context")!.loseContext();
}
