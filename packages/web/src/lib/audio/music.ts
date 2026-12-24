import type { VinylTrackId } from "@t3-office/protocol";
import type { PrintedScore } from "./score.ts";
import { APPLE_CIDER } from "./records/appleCider.ts";
import { BOSSA_CAFE } from "./records/bossaCafe.ts";
import { CHILL_LOFI } from "./records/chillLofi.ts";
import { MIDNIGHT_BLUES } from "./records/midnightBlues.ts";
import { MIDNIGHT_DRIVE } from "./records/midnightDrive.ts";
import { NEW_YEAR_BELLS } from "./records/newYearBells.ts";
import { NOVEMBER_SNOW } from "./records/novemberSnow.ts";
import { PIXEL_ADVENTURE } from "./records/pixelAdventure.ts";
import { RASPBERRY_JAM } from "./records/raspberryJam.ts";
import { SNOWFALL } from "./records/snowfall.ts";

export const SCORES: Readonly<Record<VinylTrackId, PrintedScore>> = {
  new_year: NEW_YEAR_BELLS,
  lofi_chill: CHILL_LOFI,
  november_snow: NOVEMBER_SNOW,
  bossa_cafe: BOSSA_CAFE,
  jazz_blues: MIDNIGHT_BLUES,
  synth_drive: MIDNIGHT_DRIVE,
  snowfall_piano: SNOWFALL,
  funk_jam: RASPBERRY_JAM,
  acoustic_cider: APPLE_CIDER,
  retro_arcade: PIXEL_ADVENTURE,
};
