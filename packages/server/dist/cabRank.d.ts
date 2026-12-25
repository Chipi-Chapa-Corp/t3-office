import { type CabJob, type CabOrder, type StreetReport } from "@t3-office/protocol";
export interface Passenger {
    readonly id: string;
    readonly sittingOnId: string | null;
}
export declare class CabRank {
    #private;
    constructor(passengers: () => readonly Passenger[]);
    get jobs(): readonly CabJob[];
    take(by: string, order: CabOrder): CabJob | null;
    hear({ time, late }: StreetReport): void;
}
