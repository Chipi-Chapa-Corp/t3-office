export function trace(ink: CanvasRenderingContext2D, strokes: readonly (readonly number[])[]): void {
  ink.beginPath();
  for (const path of strokes) for (let i = 0; i < path.length; i += 2) ink[i === 0 ? "moveTo" : "lineTo"](path[i]!, path[i + 1]!);
  ink.stroke();
}
