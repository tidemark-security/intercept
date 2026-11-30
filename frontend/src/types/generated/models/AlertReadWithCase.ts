/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AIAgentItem } from './AIAgentItem';
import type { AIAgentSessionItem } from './AIAgentSessionItem';
import type { AlertStatus } from './AlertStatus';
import type { AttachmentItem } from './AttachmentItem';
import type { CaseItem } from './CaseItem';
import type { CaseRead } from './CaseRead';
import type { DeletedItem } from './DeletedItem';
import type { EmailItem } from './EmailItem';
import type { ExternalActorItem } from './ExternalActorItem';
import type { InternalActorItem } from './InternalActorItem';
import type { LinkItem } from './LinkItem';
import type { MatchedContextSection } from './MatchedContextSection';
import type { NetworkTrafficItem } from './NetworkTrafficItem';
import type { NoteItem } from './NoteItem';
import type { ObservableItem } from './ObservableItem';
import type { Priority } from './Priority';
import type { ProcessItem } from './ProcessItem';
import type { ProcessTreeItem } from './ProcessTreeItem';
import type { RegistryChangeItem } from './RegistryChangeItem';
import type { SystemItem } from './SystemItem';
import type { ThreatActorItem } from './ThreatActorItem';
import type { TriageRecommendationRead } from './TriageRecommendationRead';
import type { TTPItem } from './TTPItem';
/**
 * Alert with case information.
 */
export type AlertReadWithCase = {
    title: string;
    description?: (string | null);
    priority: Priority;
    source?: (string | null);
    id: number;
    status: AlertStatus;
    assignee?: (string | null);
    triaged_at?: (string | null);
    triage_notes?: (string | null);
    case_id?: (number | null);
    linked_at?: (string | null);
    created_at: string;
    updated_at: string;
    timeline_items?: (Record<string, (DeletedItem | AIAgentItem | AIAgentSessionItem | InternalActorItem | ExternalActorItem | ThreatActorItem | AttachmentItem | CaseItem | EmailItem | LinkItem | NetworkTrafficItem | NoteItem | ObservableItem | ProcessItem | ProcessTreeItem | RegistryChangeItem | SystemItem | TTPItem)> | null);
    tags?: (Array<string> | null);
    triage_recommendation?: (TriageRecommendationRead | null);
    context?: (MatchedContextSection | null);
    case?: (CaseRead | null);
    triage_context_changed?: (boolean | null);
    readonly human_id: string;
};

