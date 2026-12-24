export function skipDrawing(): void {
  const gl = WebGL2RenderingContext.prototype;
  const { shaderSource } = gl;
  gl.shaderSource = function (shader, source) {
    const isVertex = this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER;
    const main = `void main() { ${isVertex ? "gl_Position = vec4(0.0);" : ""} }`;
    shaderSource.call(this, shader, `${source.replace(/\bvoid\s+main\s*\(\s*\)/, "void checkedButNeverRun()")}\n${main}`);
  };
}
