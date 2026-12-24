const blank: unknown = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === "data" ? new Uint8ClampedArray(4) : key === "width" || key === "height" ? 1 : blank), apply: () => blank, set: () => true, construct: () => blank as object });
Object.assign(globalThis, { document: { createElement: () => blank, createElementNS: () => blank } });
