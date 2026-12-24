import type WebSocket from "ws";
import { type TunnelToServerMessage } from "@t3-office/protocol";
import type { T3HttpResponse, T3SocketHandle, T3Transport } from "@t3-office/t3-bridge";
export declare class TunnelT3Transport implements T3Transport {
    #private;
    constructor(ws: WebSocket);
    handleMessage(msg: TunnelToServerMessage): void;
    dispose(reason: string): void;
    request(method: string, path: string, headers: Record<string, string>, body?: Uint8Array): Promise<T3HttpResponse>;
    openWebSocket(path: string, headers: Record<string, string>): Promise<T3SocketHandle>;
}
export interface TunnelRegistrationCallbacks {
    readonly requiredSecret?: string;
    onTunnelConnected(info: {
        hostId: string;
        hostName: string;
        ownerName: string;
        ownerUserId: string | null;
        transport: TunnelT3Transport;
    }): void;
    onTunnelDisconnected(hostId: string): void;
}
export declare class TunnelHub {
    #private;
    constructor(callbacks: TunnelRegistrationCallbacks);
    attachSocket(ws: WebSocket): void;
}
