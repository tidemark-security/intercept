import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, CircleAlert, CircleCheck, FilePenLine, FileText, Plug, Terminal, UserRound, Bot } from 'lucide-react';
import { IconWrapper, PicerlStage, Priority, State } from '@tidemark-security/ux';
import { isCaseItem } from '@/components/timeline/eventHandlers/caseHandler';
import MarkdownContent from '@/components/data-display/MarkdownContent';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import type { AIAgentItem } from '@/types/generated/models/AIAgentItem';
import type { AlertItem } from '@/types/generated/models/AlertItem';
import type { CaseItem } from '@/types/generated/models/CaseItem';
import type { TaskItem } from '@/types/generated/models/TaskItem';
import { isAIAgentItem, isAIAgentSessionItem, isAlertItem, isDeletedItem, isTaskItem } from '@/types/timeline';
import { cn } from '@/utils/cn';
import { formatAbsoluteTime } from '@/utils/dateFormatters';
import { convertAlertNumericToHumanId, convertCaseNumericToHumanId, convertTaskNumericToHumanId } from '@/utils/humanIdHelpers';
import { alertStatusToUIState, caseStatusToUIState, priorityToUIPriority, taskStatusToUIState } from '@/utils/statusHelpers';
import { formatEntityStatusLabel, PRIORITY_LABELS } from '@/utils/statusLabels';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import type { TimelineEvidenceProps } from './types';
import shared from './Content.module.css';
import styles from './WorkflowEvidence.module.css';
import { WorkflowSession } from './WorkflowSession';

type Size = TimelineEvidenceProps['size'];
type Linked = AlertItem | CaseItem | TaskItem;

function linkedRecord(item: Linked) {
  if (isAlertItem(item)) return {
    kind: 'alert' as const,
    id: item.alert_id ? convertAlertNumericToHumanId(item.alert_id) : null,
    state: item.status && alertStatusToUIState(item.status),
  };
  if (isCaseItem(item)) return {
    kind: 'case' as const,
    id: item.case_id ? convertCaseNumericToHumanId(item.case_id) : null,
    state: item.status && caseStatusToUIState(item.status),
  };
  if (isTaskItem(item)) return {
    kind: 'task' as const,
    id: item.task_human_id || (item.task_id ? convertTaskNumericToHumanId(item.task_id) : null),
    state: item.status && taskStatusToUIState(item.status),
  };
}

function RecordEvidence({ item, size }: { item: Linked; size: Size }) {
  const { timezonePreference } = useTimezonePreference();
  const record = linkedRecord(item);
  if (!record) return null;
  const { kind, id, state } = record;
  const task = isTaskItem(item) ? item : null;
  const completed = task?.status === 'DONE';
  const title = item.title || `Untitled ${kind}`;
  const due = formatAbsoluteTime(task?.due_date, 'MMM d, HH:mm', timezonePreference);
  const date = (value: string) => <time className={styles.date} dateTime={value} title={value}>
    {formatAbsoluteTime(value, 'd MMM yyyy HH:mm XXX', timezonePreference)}
  </time>;
  const heading = <div className={cn(styles.identity, styles[size])}>
    {item.priority && <Priority className={cn(completed && styles.completed)} size="mini"
      title={PRIORITY_LABELS[item.priority]} priority={priorityToUIPriority(item.priority)} />}
    <strong title={title}>{title}</strong>
    {id && <Link className={cn(styles.reference, shared.signal)} to={`/${kind}s/${encodeURIComponent(id)}`}
      aria-label={`Open ${kind} ${id}`} title={`Open ${kind} ${id}`}>
      <span>{id}</span><IconWrapper><ArrowUpRight /></IconWrapper>
    </Link>}
    {state && item.status && <State state={state} title={formatEntityStatusLabel(kind, item.status)}
      className={cn(shared.label, styles.state, state.startsWith('closed_') && styles.closed,
        (state.endsWith('in_progress') || state === 'escalated') && styles.long)} />}
  </div>;
  if (size === 'row') return heading;
  const assignee = item.assignee || 'Unassigned';
  const stage = task?.picerl_stage && <PicerlStage stage={task.picerl_stage} />;
  const description = item.entity_description?.trim();
  const source = 'source' in item && typeof item.source === 'string' ? item.source : null;
  const updated = 'updated_at' in item && typeof item.updated_at === 'string' && item.updated_at !== item.created_at
    ? item.updated_at : null;
  return <div className={shared.stack}>
    {heading}
    {size === 'compact' ? <div className={shared.flow}>
      <span className={styles.context}><IconWrapper><UserRound /></IconWrapper><span className="truncate" title={assignee}>{assignee}</span></span>
      {due && !completed && <span className={styles.context}><IconWrapper><CalendarDays /></IconWrapper>Due {due}</span>}
      {stage}
    </div> : <>
      <dl className={shared.facts}>
        <div><dt>Assignee</dt><dd>{assignee}</dd></div>
        {due && task?.due_date && <div><dt>{completed ? 'Original due date' : 'Due'}</dt><dd>{date(task.due_date)}</dd></div>}
        {source && <div><dt>Source</dt><dd>{source}</dd></div>}
        {stage && <div><dt>Stage</dt><dd>{stage}</dd></div>}
        {item.created_at && <div><dt>Created</dt><dd>{date(item.created_at)}</dd></div>}
        {updated && <div><dt>Updated</dt><dd>{date(updated)}</dd></div>}
        {task?.source_runbook != null && <div><dt>Runbook</dt><dd>{task.source_runbook}</dd></div>}
      </dl>
      {description && description !== item.description?.trim() && <div className="min-w-0">
        <div className="text-caption text-subtext-color">{getTimelineItemLabel(kind)} description</div>
        <MarkdownContent content={description} />
      </div>}
    </>}
  </div>;
}

const operations = {
  file_read: ['File read', FileText], file_write: ['File write', FilePenLine],
  tool_call: ['Tool call', Plug], shell_command: ['Shell command', Terminal], other: ['Activity', Bot],
} as const;

const harnessLabels = new Map([
  ['codexcli', 'Codex CLI'], ['codexdesktop', 'Codex Desktop'], ['claudecode', 'Claude Code'], ['claudedesktop', 'Claude Desktop'],
  ['vscode', 'Visual Studio Code'], ['visualstudiocode', 'Visual Studio Code'], ['opencode', 'OpenCode'], ['chatgptdesktop', 'ChatGPT Desktop'],
]);

function harnessName(name?: string | null) {
  const key = name?.toLowerCase().replace(/[\s_-]+/g, '');
  return key && (harnessLabels.get(key) || name);
}

function ActivityEvidence({ item, size }: { item: AIAgentItem; size: Size }) {
  const [operation, Icon] = operations[item.activity] ?? operations.other;
  const label = harnessName(item.harness) || item.agent_name || 'Unknown harness';
  const target = item.command_line || item.file_path || item.endpoint || item.tool_name;
  const failed = item.outcome === 'blocked' || item.outcome === 'failed';
  const outcome = item.outcome && { succeeded: 'Succeeded', failed: 'Failed', blocked: 'Blocked' }[item.outcome];
  const operationLabel = <span className={cn(styles.operation, shared.signal)}><IconWrapper><Icon /></IconWrapper>{operation}</span>;
  const result = outcome && <span className={cn(styles.outcome, failed && styles.issue)} title={outcome}>
    <IconWrapper>{failed ? <CircleAlert /> : <CircleCheck />}</IconWrapper><span>{outcome}</span>
  </span>;
  if (size === 'row') return <div className={cn(styles.activity, styles.row)}>
    <strong className={shared.title} title={label}>{label}</strong>{operationLabel}
    {target && <code className={shared.mono} title={target}>{target === item.file_path ? target.split(/[\\/]/).pop() : target}</code>}
    {result}
  </div>;
  const context = [
    { label: 'Agent', value: item.agent_name !== label && item.agent_name },
    { label: 'Tool', value: item.tool_name },
    { label: 'Endpoint', value: item.endpoint },
    { label: 'Exit code', value: item.exit_code },
    { label: 'Source event', value: item.source_event_id },
  ].filter(field => field.value !== false && field.value != null && field.value !== '');
  return <div className={shared.stack}>
    <div className={shared.flow}>
      <strong className="text-body-bold font-body-bold">{label}</strong>{operationLabel}
      {size === 'compact' && target && <code className={shared.mono} title={target}>{target}</code>}
      {result}
    </div>
    {size === 'compact' ? <div className={cn(shared.flow, 'empty:hidden')}>
      {context.filter(field => field.value !== target && field.label !== 'Source event').map(field =>
        <span key={field.label} className={shared.muted}>{field.label} <span className="text-default-font">{field.value}</span></span>)}
    </div> : <>
      {context.length > 0 && <dl className={shared.facts}>{context.map(field =>
        <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
      {item.file_path && <div><span className="text-caption text-subtext-color">File path</span>
        <code className="block select-text whitespace-pre-wrap text-caption">{item.file_path}</code></div>}
      {item.command_line && <div><span className="text-caption text-subtext-color">Command line</span>
        <pre className={styles.command}>{item.command_line}</pre></div>}
    </>}
  </div>;
}

export function WorkflowEvidence({ item, size }: TimelineEvidenceProps) {
  const { timezonePreference } = useTimezonePreference();
  if (isAlertItem(item) || isCaseItem(item) || isTaskItem(item)) return <RecordEvidence item={item} size={size} />;
  if (isAIAgentItem(item)) return <ActivityEvidence item={item} size={size} />;
  if (isAIAgentSessionItem(item)) return <WorkflowSession size={size} session={item.session} harness={harnessName(item.session.harness)} />;
  if (isDeletedItem(item)) {
    const original = getTimelineItemLabel(item.original_type);
    return <div className={size === 'row' ? shared.line : shared.flow}>
      <span className="text-subtext-color">{original} removed</span>
      {size !== 'row' && <span className={shared.muted}>Deleted {formatAbsoluteTime(item.deleted_at,
        size === 'full' ? 'MMM d, yyyy HH:mm:ss XXX' : 'MMM d, HH:mm', timezonePreference)}</span>}
    </div>;
  }
  return null;
}
