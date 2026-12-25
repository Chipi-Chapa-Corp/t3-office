export const LAUNCH_PERMISSION_MS = 10 * 60_000;
export class LaunchPermissions {
    #permissions = new Set();
    #inUse = new Set();
    allow(hostId, person) {
        this.revoke(hostId, person.id);
        const permission = { hostId, person, expiresAt: Date.now() + LAUNCH_PERMISSION_MS };
        this.#permissions.add(permission);
        return permission;
    }
    revoke(hostId, personId) {
        for (const permission of this.#permissions) {
            if (permission.hostId === hostId && permission.person.id === personId) {
                this.#permissions.delete(permission);
            }
        }
    }
    activeOn(hostId) {
        const now = Date.now();
        for (const permission of this.#permissions) {
            if (permission.expiresAt <= now)
                this.#permissions.delete(permission);
        }
        return [...this.#permissions].filter((permission) => permission.hostId === hostId && !this.#inUse.has(permission));
    }
    find(hostId, personId) {
        return this.activeOn(hostId).find(({ person }) => person.id === personId) ?? null;
    }
    async use(permission, launch) {
        this.#inUse.add(permission);
        try {
            const launched = await launch();
            this.#permissions.delete(permission);
            return launched;
        }
        finally {
            this.#inUse.delete(permission);
        }
    }
}
