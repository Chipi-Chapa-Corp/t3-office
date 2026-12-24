export interface BenchResult {
  readonly cpuMs: number[];
  readonly gpuMs: number[];
  readonly frames: number;
}

interface TimerQuery {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

export async function measureFrames(
  gl: WebGL2RenderingContext,
  first: number,
  count: number,
  frame: (index: number) => void,
): Promise<BenchResult> {
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as TimerQuery | null;
  const pending: WebGLQuery[] = [];
  const cpuMs: number[] = [];
  const gpuMs: number[] = [];
  const collect = () => {
    while (timer && pending.length > 0 && gl.getQueryParameter(pending[0]!, gl.QUERY_RESULT_AVAILABLE)) {
      const query = pending.shift()!;
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) gpuMs.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    }
  };
  await new Promise<void>((resolve) => {
    let index = first;
    const step = () => {
      if (index === first + count) return resolve();
      const query = timer && index % 4 === 0 ? gl.createQuery() : null;
      if (timer && query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      const started = performance.now();
      frame(index);
      cpuMs.push(performance.now() - started);
      if (timer && query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        pending.push(query);
      }
      if (index % 30 === 0) collect();
      index += 1;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  collect();
  return { cpuMs, gpuMs, frames: count };
}
