/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type AgentSessionTool = {
    id: string;
    time?: (string | null);
    type: string;
    kind: 'read' | 'write' | 'shell' | 'call' | 'other';
    tool: string;
    target?: (string | null);
    outcome?: ('Succeeded' | 'Failed' | 'Blocked' | null);
    exit?: (number | null);
    output?: (string | null);
};

