import { type FurnitureKind, type OfficeLayout, type OfficeRoom, type OfficeZone, type PlacedFurniture, type Rect, type T3HostSummary, type T3ThreadSummary } from "@t3-office/protocol";
import { type T3HostAdapter, type T3Transport } from "@t3-office/t3-bridge";
import type { ArchivedRoomTemplate, HostStore, PersistedDirectHost } from "./hostStore.ts";
export declare class HostRegistry {
    #private;
    constructor(store?: HostStore | null, options?: {
        pinAllByDefault?: boolean;
    });
    getRoomSlots(): ReadonlyMap<string, number>;
    setRoomSlot(key: string, slot: number): void;
    getCubicleSeats(): ReadonlyMap<string, readonly string[]>;
    getFurniture(): PlacedFurniture[];
    getMinHallwayWidth(): number;
    getFurnitureById(id: string): PlacedFurniture | null;
    getArchivedRooms(): readonly ArchivedRoomTemplate[];
    snapshotCompletedRoomFurniture(sourceKey: string, roomRect: Rect): boolean;
    archiveAndClearRoomFurniture(sourceKey: string, roomRect: Rect): boolean;
    populateRoomFromRandomArchive(room: OfficeRoom, roomZones?: readonly OfficeZone[]): PlacedFurniture[];
    placeFurniture(kind: FurnitureKind, x: number, y: number, rotation: number, layout?: OfficeLayout): PlacedFurniture;
    moveFurniture(id: string, x: number, y: number, rotation: number, layout?: OfficeLayout): PlacedFurniture | null;
    setFurnitureLit(id: string, lit: boolean): PlacedFurniture | null;
    toggleFurnitureLit(id: string): PlacedFurniture | null;
    setFurnitureTrack(id: string, track: PlacedFurniture["track"] | null): PlacedFurniture | null;
    removeFurniture(id: string): boolean;
    reanchorFurnitureForLayoutShift(prevLayout: OfficeLayout, nextLayout: OfficeLayout): Map<string, {
        readonly dx: number;
        readonly dy: number;
    }>;
    pinThread(hostId: string, threadId: string): void;
    pinPrivateThread(hostId: string, threadId: string): void;
    unpinThread(hostId: string, threadId: string): void;
    isRoomUnlocked(hostId: string, threadId: string): boolean;
    setRoomUnlocked(hostId: string, threadId: string, unlocked: boolean): void;
    getUnlockedKeys(): ReadonlySet<string>;
    getPrivateKeys(): ReadonlySet<string>;
    isHostOwner(hostId: string, avatarId: string, avatarName: string): boolean;
    getOwnedHostIds(avatarId: string, avatarName: string): string[];
    unpinThreadsForHost(hostId: string): string[];
    isThreadPinned(hostId: string, threadId: string): boolean;
    setHostPresenceFilter(filter: ((hostId: string) => boolean) | null): void;
    isHostPresent(hostId: string): boolean;
    notifyPresenceChanged(): void;
    onChange(listener: () => void): () => void;
    enableDemoHost(): void;
    registerDirectHost(options: {
        name: string;
        baseUrl: string;
        token: string;
        mcpToken?: string | null;
        ownerName: string;
        ownerUserId?: string | null;
    }): string;
    registerTunnelHost(options: {
        id: string;
        name: string;
        ownerName: string;
        ownerUserId?: string | null;
        transport: T3Transport;
    }): void;
    removeHost(hostId: string): boolean;
    getDirectHostConfig(hostId: string): PersistedDirectHost | null;
    findDirectHostForOwner(ownerUserId: string | null, ownerName: string): PersistedDirectHost | null;
    upgradeDirectHostCredentials(hostId: string, options: {
        token: string;
        mcpToken?: string | null;
    }): boolean;
    getAdapter(hostId: string): T3HostAdapter | null;
    setHostEnabled(hostId: string, enabled: boolean): Promise<boolean>;
    isHostEnabled(hostId: string): boolean;
    getHostSummaries(): T3HostSummary[];
    getAllRawThreads(): T3ThreadSummary[];
    getAllThreads(): T3ThreadSummary[];
    getVisibleThreads(): T3ThreadSummary[];
    resolveVoiceHost(preferredHostId: string | null, fallbackHostId: string | null): T3HostAdapter | null;
    getHostsWithThreads(): {
        summary: T3HostSummary;
        threads: T3ThreadSummary[];
    }[];
    restoreHosts(saved: readonly {
        readonly summary: T3HostSummary;
        readonly threads: T3ThreadSummary[];
    }[]): void;
    refreshHost(hostId: string): Promise<void>;
    refreshAll(): Promise<void>;
    startPolling(intervalMs?: number): void;
    stopPolling(): void;
}
