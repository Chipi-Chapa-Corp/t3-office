import { joinEarly } from "./lib/earlyJoin.ts";
import { BrowserIdentityProvider } from "./lib/identity.ts";

const remembered = window.__T3_OFFICE_HOT__ ? null : new BrowserIdentityProvider().rememberedIdentity();
if (remembered) joinEarly(remembered);
