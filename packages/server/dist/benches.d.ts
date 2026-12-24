import { type Bench, type WorkBench } from "@t3-office/protocol";
export declare const MOST_BENCHES = 1000;
export declare const MOST_WRITES_BETWEEN_SAVES: number;
export declare class Benches {
    #private;
    constructor(file: string | null);
    list(): Bench[];
    work({ id, work }: Pick<WorkBench, "id" | "work">, by: string): Bench | null;
    save(): void;
}
