const BLUE_LIFT = 0.1;
const LUT_SIZE = 4096;

const LINEAR = Float64Array.from({ length: 256 }, (_, channel) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const DISPLAY = Uint8Array.from({ length: LUT_SIZE + 1 }, (_, i) => {
  const value = i / LUT_SIZE;
  return Math.round((value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255);
});

export function tint(tone: Uint8Array, at: number, paint: number, light: number): void {
  tone[at] = DISPLAY[Math.round(LINEAR[paint >> 16]! * light * LUT_SIZE)]!;
  tone[at + 1] = DISPLAY[Math.round(LINEAR[(paint >> 8) & 255]! * light * LUT_SIZE)]!;
  tone[at + 2] = DISPLAY[Math.round(LINEAR[paint & 255]! * (light * (1 - BLUE_LIFT) + BLUE_LIFT) * LUT_SIZE)]!;
}
