export const LAUNCH_PERMISSION_MS = 10 * 60_000;

export interface Person {
  readonly id: string;
  readonly name: string;
}

export interface LaunchPermission {
  readonly hostId: string;
  readonly person: Person;
  readonly expiresAt: number;
}

export class LaunchPermissions {
  readonly #permissions = new Set<LaunchPermission>();
  readonly #inUse = new Set<LaunchPermission>();

  allow(hostId: string, person: Person): LaunchPermission {
    this.revoke(hostId, person.id);
    const permission = { hostId, person, expiresAt: Date.now() + LAUNCH_PERMISSION_MS };
    this.#permissions.add(permission);
    return permission;
  }

  revoke(hostId: string, personId: string): void {
    for (const permission of this.#permissions) {
      if (permission.hostId === hostId && permission.person.id === personId) {
        this.#permissions.delete(permission);
      }
    }
  }

  activeOn(hostId: string): readonly LaunchPermission[] {
    const now = Date.now();
    for (const permission of this.#permissions) {
      if (permission.expiresAt <= now) this.#permissions.delete(permission);
    }
    return [...this.#permissions].filter(
      (permission) => permission.hostId === hostId && !this.#inUse.has(permission),
    );
  }

  find(hostId: string, personId: string | null): LaunchPermission | null {
    return this.activeOn(hostId).find(({ person }) => person.id === personId) ?? null;
  }

  async use<T>(permission: LaunchPermission, launch: () => Promise<T>): Promise<T> {
    this.#inUse.add(permission);
    try {
      const launched = await launch();
      this.#permissions.delete(permission);
      return launched;
    } finally {
      this.#inUse.delete(permission);
    }
  }
}
