import React from 'react';
import { Link } from 'react-router-dom';

import type { TimelineItem } from '@/types/timeline';
import { Badge } from '@/components/data-display/Badge';
import content from './entry/Content.module.css';
import { Priority } from '@/components/misc/Priority';
import { State } from '@/components/misc/State';
import {
  alertStatusToUIState,
  caseStatusToUIState,
  priorityToUIPriority,
  taskStatusToUIState,
} from '@/utils/statusHelpers';
import { asRecord, EnrichmentBlockSection, getNumber, getString } from './EnrichmentBlockShared';

import type { AlertStatus } from '@/types/generated/models/AlertStatus';
import type { CaseStatus } from '@/types/generated/models/CaseStatus';
import type { Priority as PriorityType } from '@/types/generated/models/Priority';
import type { TaskStatus } from '@/types/generated/models/TaskStatus';
import { Bell, CheckSquare, GitBranch, NotebookPen, Search } from 'lucide-react';

type CrossCasePayload = {
  observable_type?: string;
  observable_value?: string;
  queried_at?: string;
  max_lookback_days?: number;
  lookback_started_at?: string;
  match_count?: number;
  matches?: Array<Record<string, unknown>>;
  correlations?: Array<Record<string, unknown>>;
};

function getPayload(item: TimelineItem): CrossCasePayload | null {
  const enrichments = asRecord((item as TimelineItem & { enrichments?: unknown }).enrichments);
  const payload = asRecord(enrichments?.cross_case_observable);
  return payload as CrossCasePayload | null;
}

function getEntityIcon(entityType?: string) {
  switch (entityType) {
    case 'alert':
      return <Bell className="h-3.5 w-3.5 text-subtext-color" />;
    case 'case':
      return <NotebookPen className="h-3.5 w-3.5 text-subtext-color" />;
    case 'task':
      return <CheckSquare className="h-3.5 w-3.5 text-subtext-color" />;
    default:
      return null;
  }
}

export function getEntityHref(entityType?: string, humanId?: string) {
  if (!humanId) {
    return undefined;
  }
  switch (entityType) {
    case 'alert':
      return `/alerts/${humanId}`;
    case 'case':
      return `/cases/${humanId}`;
    case 'task':
      return `/tasks/${humanId}`;
    default:
      return undefined;
  }
}

function getStateValue(entityType?: string, status?: string): React.ComponentProps<typeof State>['state'] | null {
  if (!status) {
    return null;
  }
  if (entityType === 'alert') {
    return alertStatusToUIState(status as AlertStatus) as React.ComponentProps<typeof State>['state'];
  }
  if (entityType === 'case') {
    return caseStatusToUIState(status as CaseStatus) as React.ComponentProps<typeof State>['state'];
  }
  if (entityType === 'task') {
    return taskStatusToUIState(status as TaskStatus) as React.ComponentProps<typeof State>['state'];
  }
  return null;
}

function getCorrelationEntries(payload: CrossCasePayload): Array<Record<string, unknown>> {
  if (Array.isArray(payload.correlations) && payload.correlations.length > 0) {
    return payload.correlations;
  }
  return [payload as Record<string, unknown>];
}

export function CrossCaseObservableEnrichmentBlock({ item }: { item: TimelineItem }) {
  const payload = getPayload(item);
  if (!payload) {
    return null;
  }

  const count = getNumber(payload.match_count) ?? 0;
  const correlations = getCorrelationEntries(payload);

  return (
    <EnrichmentBlockSection icon={<GitBranch className="h-4 w-4" />} title="Observable Correlation">
      <div className="flex min-w-0 flex-col gap-1">
        {correlations.map((correlation, correlationIndex) => {
          const correlationObservableType = getString(correlation.observable_type);
          const correlationObservableValue = getString(correlation.observable_value);
          const correlationCount = getNumber(correlation.match_count) ?? count;
          const correlationMatches = Array.isArray(correlation.matches) ? correlation.matches : [];
          const lookbackDays = getNumber(correlation.max_lookback_days) ?? getNumber(payload.max_lookback_days);
          const searchHref = correlationObservableValue ? `/search?q=${encodeURIComponent(correlationObservableValue)}` : '/search';

          return (
            <div
              key={`${correlationObservableType || 'observable'}-${correlationObservableValue || correlationIndex}`}
              className="flex min-w-0 flex-col gap-1 py-0.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                {correlationObservableType && <span className="text-caption text-subtext-color">{correlationObservableType}</span>}
                {correlationObservableValue && <span className="break-all font-mono text-caption">{correlationObservableValue}</span>}
                <Badge className={content.label} variant="neutral">{correlationCount} {correlationCount === 1 ? 'match' : 'matches'}</Badge>
                {lookbackDays ? <span className="text-caption text-subtext-color">{lookbackDays}d lookback</span> : null}
                <a className="ml-auto inline-flex items-center gap-1 text-caption-bold font-caption-bold text-default-font underline underline-offset-2 transition-colors hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring" href={searchHref}>
                  <Search className="h-3.5 w-3.5" />
                  Live search
                </a>
              </div>

              <CorrelationMatches matches={correlationMatches} />
            </div>
          );
        })}
      </div>
    </EnrichmentBlockSection>
  );
}

export function CorrelationMatches({ matches }: { matches: Record<string, unknown>[] }) {
  if (!matches.length) return null;
  return (
    <div className="ml-1 flex min-w-0 flex-col gap-1 border-l border-solid border-neutral-border pl-2">
      {matches.slice(0, 5).map((entry) => {
        const humanId = getString(entry.human_id) || 'Timeline';
        const entityType = getString(entry.entity_type);
        const title = getString(entry.title);
        const status = getString(entry.status);
        const priority = getString(entry.priority);
        const updatedAt = getString(entry.updated_at);
        const href = getEntityHref(entityType, humanId);
        const icon = getEntityIcon(entityType);
        const state = getStateValue(entityType, status);
        const cardContent = (
          <>
            {icon}
            <span className="font-mono text-caption">{humanId}</span>
            {title && <span className="min-w-0 flex-1 basis-36 truncate" data-match-title title={title}>{title}</span>}
            {updatedAt && <span className="text-caption text-subtext-color" data-match-time>Updated {new Date(updatedAt).toLocaleString()}</span>}
            {(state || priority) && <span className="ml-auto inline-flex items-center gap-1">
              {state && <State state={state} variant="small" />}
              {priority && <Priority priority={priorityToUIPriority(priority as PriorityType)} size="mini" />}
            </span>}
          </>
        );
        const className = 'flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-1 py-0.5';
        const key = `${humanId}-${title || ''}`;
        return href ? (
          <Link key={key} to={href} className={className + ' hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-focus-ring'}>
            {cardContent}
          </Link>
        ) : <div key={key} className={className}>{cardContent}</div>;
      })}
    </div>
  );
}
