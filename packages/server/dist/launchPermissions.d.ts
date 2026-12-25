export declare const LAUNCH_PERMISSION_MS: number;
export interface Person {
    readonly id: string;
    readonly name: string;
}
export interface LaunchPermission {
    readonly hostId: string;
    readonly person: Person;
    readonly expiresAt: number;
}
export declare class LaunchPermissions {
    #private;
    allow(hostId: string, person: Person): LaunchPermission;
    revoke(hostId: string, personId: string): void;
    activeOn(hostId: string): readonly LaunchPermission[];
    find(hostId: string, personId: string | null): LaunchPermission | null;
    use<T>(permission: LaunchPermission, launch: () => Promise<T>): Promise<T>;
}
