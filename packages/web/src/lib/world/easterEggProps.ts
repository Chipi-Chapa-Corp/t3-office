import type { Carver } from "./carver.ts";
import { deadlockUrn } from "./eggProps/altar.ts";
import { darkSoulsBonfire } from "./eggProps/bonfire.ts";
import { BRIEFCASE } from "./eggProps/briefcase.ts";
import { FINE_DOG } from "./eggProps/fineDog.ts";
import { HAT } from "./eggProps/hat.ts";
import { monolith2001 } from "./eggProps/monolith.ts";
import { valheimPortal, valheimRunestone } from "./eggProps/norse.ts";
import { shrekOuthouse } from "./eggProps/outhouse.ts";
import { payphone } from "./eggProps/payphone.ts";
import { PILLS } from "./eggProps/pills.ts";
import { tardis } from "./eggProps/policeBox.ts";
import { RED_ROOM } from "./eggProps/redRoom.ts";
import { changeMyMindDesk, forrestGumpCase, sadKeanuSnack } from "./eggProps/roadside.ts";
import { SHIBA } from "./eggProps/shiba.ts";
import { skidMarks } from "./eggProps/skidMarks.ts";
import { platform934 } from "./eggProps/station.ts";
import { STONKS } from "./eggProps/stonks.ts";
import { stormDrain } from "./eggProps/stormDrain.ts";
import { twinPeaksSign } from "./eggProps/townSign.ts";
import { TROOPER } from "./eggProps/trooper.ts";
import { companionCube } from "./eggProps/weightedCube.ts";

export const TOWN_EASTER_EGG_PROPS = {
  tardis,
  shrek_outhouse: shrekOuthouse,
  monolith_2001: monolith2001,
  dark_souls_bonfire: darkSoulsBonfire,
  companion_cube: companionCube,
  red_balloon_grate: stormDrain,
  forrest_gump_case: forrestGumpCase,
  sad_keanu_snack: sadKeanuSnack,
  change_my_mind_desk: changeMyMindDesk,
  twin_peaks_sign: twinPeaksSign,
  platform_934: platform934,
  deadlock_urn: deadlockUrn,
  valheim_portal: valheimPortal,
  valheim_runestone: valheimRunestone,
  payphone,
  skid_marks: skidMarks,
} satisfies Readonly<Record<string, () => Carver>>;

export const SHOP_EASTER_EGG_PROPS = {
  ...PILLS,
  ...BRIEFCASE,
  ...RED_ROOM,
  ...FINE_DOG,
  ...STONKS,
  ...SHIBA,
  ...HAT,
  ...TROOPER,
} satisfies Readonly<Record<string, () => Carver>>;
