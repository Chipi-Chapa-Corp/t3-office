interface ToolResult<T> {
    readonly isError?: boolean;
    readonly content: ReadonlyArray<{
        readonly text: string;
    }>;
    readonly structuredContent: T;
}
export declare function callMcp(port: number, body: unknown, headers?: Record<string, string>): Promise<{
    status: number;
    json: unknown;
}>;
export declare const callOfficeTool: <T = Record<string, unknown>>(port: number, name: string, args?: object, ownerToken?: string) => Promise<ToolResult<T>>;
export declare const listOfficeTools: (port: number, ownerToken: string) => Promise<string[]>;
export declare function answerWithTasks(threadIds: readonly string[]): (tool: string) => {};
export declare function startFakeT3Host(token: string, answer: (tool: string, args: Record<string, unknown>) => unknown): Promise<{
    port: number;
    calls: {
        name: string;
        args: Record<string, unknown>;
    }[];
    close: () => Promise<void>;
}>;
export {};
