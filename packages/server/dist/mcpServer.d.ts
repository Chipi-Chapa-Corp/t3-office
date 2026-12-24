import type http from "node:http";
import { type AvatarState, type FurnitureKind, type OfficeLayout, type OfficeRoom, type PlacedFurniture, type T3HostSummary, type T3ThreadSummary, type VakhterStatus, type VinylTrackId } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import { type AgentSpeechQueue } from "./discord/agentSpeechQueue.ts";
import { type BoardArtist } from "./mcpBoards.ts";
import type { LaunchPermissions, Person } from "./launchPermissions.ts";
import type { FaultLog } from "./faultLog.ts";
import type { RecordedLaunch } from "./launchLog.ts";
import type { OfficeBriefings } from "./officeBriefing.ts";
import type { Gong } from "./gong.ts";
import type { Meetings } from "./meetings.ts";
import type { RobotCalls } from "./robotCalls.ts";
import { type OfficeActivityTracker } from "./officeTracker.ts";
export interface McpFurnitureInteractionResult {
    readonly item: PlacedFurniture;
    readonly outcome: string;
    readonly label: string;
    readonly lit?: boolean;
    readonly track?: VinylTrackId | null;
    readonly reels?: readonly string[];
    readonly targetPerson?: string | null;
}
export interface OfficeMcpContext {
    readonly roomName: string;
    readonly getLayout: () => OfficeLayout;
    readonly getAvatars: () => readonly AvatarState[];
    readonly getFurniture: () => readonly PlacedFurniture[];
    readonly getHosts: () => readonly T3HostSummary[];
    readonly getThreads: () => readonly T3ThreadSummary[];
    readonly getAllThreads: () => readonly T3ThreadSummary[];
    readonly getAdapter: (hostId: string) => T3HostAdapter | null;
    readonly refreshHost: (hostId: string) => Promise<void>;
    readonly briefings: OfficeBriefings;
    readonly robotCalls: RobotCalls;
    readonly meetings: Meetings;
    readonly launchPermissions: LaunchPermissions;
    readonly getVoiceParticipants: () => readonly Person[];
    readonly openPrivateRoom: (hostId: string, threadId: string) => void;
    readonly closeRoom: (hostId: string, threadId: string) => void;
    readonly getVakhterStatus: () => VakhterStatus;
    readonly getHighScores: () => ReadonlyMap<string, {
        readonly score: number;
        readonly holder: string;
    }>;
    readonly placeFurniture: (params: {
        readonly kind: FurnitureKind;
        readonly x: number;
        readonly y: number;
        readonly rotation: number;
        readonly actorName: string;
    }) => PlacedFurniture;
    readonly moveFurniture: (params: {
        readonly id: string;
        readonly x: number;
        readonly y: number;
        readonly rotation: number;
        readonly actorName: string;
    }) => PlacedFurniture | null;
    readonly removeFurniture: (params: {
        readonly id: string;
        readonly actorName: string;
    }) => PlacedFurniture | null;
    readonly interactFurniture: (params: {
        readonly furnitureId: string;
        readonly lit?: boolean;
        readonly track?: VinylTrackId | null;
        readonly targetAvatarId?: string | null;
        readonly actorName: string;
    }) => McpFurnitureInteractionResult | null;
    readonly tracker: OfficeActivityTracker;
    readonly getRecentLaunches: () => readonly RecordedLaunch[];
    readonly getRecentFaults: () => ReturnType<FaultLog["recent"]>;
    readonly agentSpeech: AgentSpeechQueue;
    readonly boards: BoardArtist;
    readonly gong: Pick<Gong, "announce">;
    readonly bearerToken?: string;
    readonly requireAuth?: boolean;
    readonly isHostOwner?: (hostId: string, userId: string, name: string) => boolean;
    readonly isHostPresent?: (hostId: string) => boolean;
    readonly getVakhterHostId?: () => string | null;
    readonly getVakhterThreads?: () => ReadonlyArray<{
        readonly hostId: string;
        readonly threadId: string;
        readonly ownerName: string;
    }>;
    readonly getActiveVakhterSpeaker?: (hostId?: string) => {
        readonly userId: string;
        readonly displayName: string;
    } | null;
    readonly resolveOwnerByToken?: (token: string) => {
        readonly userId: string;
        readonly displayName: string;
        readonly hostId?: string;
    } | null;
}
export interface McpRequester {
    readonly userId: string | null;
    readonly displayName: string | null;
    readonly source: "owner_token" | "vakhter_speaker" | "anonymous";
    readonly hostId: string | null;
}
export declare function findSharedOfficeRoom(layout: OfficeLayout, hostId: string, threadId: string): OfficeRoom | null;
export declare function handleOfficeMcpHttp(req: http.IncomingMessage, res: http.ServerResponse, ctx: OfficeMcpContext): Promise<void>;
