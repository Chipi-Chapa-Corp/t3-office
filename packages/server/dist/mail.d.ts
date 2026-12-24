import { type Card, type Digest, type Envelope, type Pigeonhole, type ServerMessage } from "@t3-office/protocol";
export declare const AWAY_MS: number;
export interface MailRoom {
    readonly isPresent: (personId: string) => boolean;
    readonly newsFor: (personId: string, since: number) => Promise<Pick<Digest, "counts" | "lines"> | null | "not yet">;
    readonly tell: (personId: string, message: ServerMessage) => void;
    readonly broadcast: (message: ServerMessage) => void;
}
export declare class Mail {
    #private;
    constructor(file: string | null, room: MailRoom);
    arrive(personId: string, name: string, now?: number): void;
    leave(personId: string, now?: number): void;
    writeDigests(now?: number): void;
    post(personId: string, card: Omit<Card, "id" | "at" | "kind">, now?: number): boolean;
    open(personId: string, id: string): boolean;
    throwAway(personId: string, id: string): void;
    rack(): Pigeonhole[];
    envelopesOf(personId: string): Envelope[];
    flush(now?: number): void;
}
