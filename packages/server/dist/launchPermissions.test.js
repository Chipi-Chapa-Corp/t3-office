import { describe, expect, it } from "vitest";
import { LaunchPermissions } from "./launchPermissions.js";
const gleb = { id: "u:discord:2", name: "Gleb" };
describe("LaunchPermissions", () => {
    it("is valid only on the host it was given for", () => {
        const permissions = new LaunchPermissions();
        permissions.allow("laptop", gleb);
        expect(permissions.find("server", gleb.id)).toBeNull();
        expect(permissions.find("laptop", gleb.id)).not.toBeNull();
    });
    it("cannot start two launches at once and survives a failed launch", async () => {
        const permissions = new LaunchPermissions();
        const failing = permissions.use(permissions.allow("laptop", gleb), async () => {
            throw new Error("no such project");
        });
        expect(permissions.find("laptop", gleb.id)).toBeNull();
        await expect(failing).rejects.toThrow("no such project");
        expect(permissions.find("laptop", gleb.id)).not.toBeNull();
    });
    it("stays revoked when the owner takes it back during a launch that then fails", async () => {
        const permissions = new LaunchPermissions();
        const failing = permissions.use(permissions.allow("laptop", gleb), async () => {
            throw new Error("no such project");
        });
        permissions.revoke("laptop", gleb.id);
        await expect(failing).rejects.toThrow();
        expect(permissions.find("laptop", gleb.id)).toBeNull();
    });
});
