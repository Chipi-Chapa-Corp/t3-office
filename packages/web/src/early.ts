import { joinEarly } from "./lib/earlyJoin.ts";
import { BrowserIdentityProvider } from "./lib/identity.ts";
import { carveEarly } from "./lib/world/carving.ts";

if (!window.__T3_OFFICE_HOT__) {
  carveEarly();
  const remembered = new BrowserIdentityProvider().rememberedIdentity();
  if (remembered) joinEarly(remembered);
}
