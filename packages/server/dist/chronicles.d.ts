import { type Chronicle, type Deed, type Whereabouts } from "@t3-office/protocol";
export declare const MOST_CHRONICLES = 500;
export declare const MOST_DEEDS_BETWEEN_SAVES = 60;
export declare class Chronicles {
    #private;
    constructor(file: string | null);
    open({ place, copy }: Whereabouts, brief: string): Chronicle;
    tell(where: Whereabouts, visit: number, what: string, who: string): Deed | null;
    restart(where: Whereabouts, visit: number, brief: string): Chronicle | null;
    save(): void;
}
