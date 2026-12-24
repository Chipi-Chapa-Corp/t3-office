export interface Order {
  readonly models: readonly string[] | null;
  readonly columns: number;
  readonly rows: number;
  readonly side: number;
  readonly isFromAfar: boolean;
}

export interface Label {
  readonly pack: string;
  readonly model: string;
  readonly corners: number;
  readonly size: readonly [number, number, number];
}

export interface Prints {
  readonly sheets: readonly string[];
  readonly records: readonly Label[];
  readonly carvingMs: number;
  readonly printingMs: number;
}

declare global {
  interface Window {
    photographModels: (order: Order) => Prints;
  }
}
