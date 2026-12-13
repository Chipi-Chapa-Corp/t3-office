import type { IdentityProvider, RoomIdentity } from "@t3-office/protocol";

const STORAGE_NAME_KEY = "t3-office:display-name";
const STORAGE_ID_KEY = "t3-office:external-id";

export class BrowserIdentityProvider implements IdentityProvider {
  async resolveIdentity(): Promise<RoomIdentity> {
    let externalUserId = localStorage.getItem(STORAGE_ID_KEY);
    if (!externalUserId) {
      externalUserId = crypto.randomUUID();
      localStorage.setItem(STORAGE_ID_KEY, externalUserId);
    }
    const savedName = localStorage.getItem(STORAGE_NAME_KEY) ?? "";
    return {
      externalUserId,
      displayName: savedName,
      voiceSource: "browser",
    };
  }

  saveDisplayName(name: string): void {
    localStorage.setItem(STORAGE_NAME_KEY, name);
  }
}
