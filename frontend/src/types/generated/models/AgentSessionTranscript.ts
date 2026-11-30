/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AgentSessionMessage } from './AgentSessionMessage';
import type { AgentSessionTool } from './AgentSessionTool';
/**
 * Portable session JSON. Times retain their source precision and ordering.
 */
export type AgentSessionTranscript = {
    id: string;
    harness?: (string | null);
    agent?: (string | null);
    source?: (string | null);
    user?: (string | null);
    userEmail?: (string | null);
    model?: (string | null);
    started?: (string | null);
    ended?: (string | null);
    entries: Array<(AgentSessionMessage | AgentSessionTool)>;
};

