import type { ReactNode } from 'react';
import {
  ArrowRight, Bot, CircleAlert, CircleCheck, Code, FilePenLine, FileText, MessageSquare, Orbit, Plug, Terminal,
} from 'lucide-react';
import type { RenderCompact } from './compact/CompactCard';
import styles from './compact/Compact.module.css';
import { TimelineCard } from './TimelineCard';
import { Value } from './compact/Evidence';
import { TimelineDescriptionBlock } from './TimelineDescriptionBlock';
import { ResolvedLinkButtons } from './linkUtils';
import type { AIAgentItem } from '@/types/generated/models/AIAgentItem';
import { cn } from '@/utils/cn';
import type { TimelineDetail } from './timelineDetail';

const activities = {
  tool_call: { label: 'Tool call', icon: Plug },
  file_read: { label: 'File read', icon: FileText },
  file_write: { label: 'File write', icon: FilePenLine },
  shell_command: { label: 'Shell command', icon: Terminal },
  other: { label: 'Agent activity', icon: Bot },
} satisfies Record<AIAgentItem['activity'], { label: string; icon: typeof Bot }>;

const visualStudioCode = { label: 'Visual Studio Code', icon: Code };
const harnesses = new Map([
  ['claudecode', { label: 'Claude Code', icon: Terminal }],
  ['claudedesktop', { label: 'Claude Desktop', icon: MessageSquare }],
  ['opencode', { label: 'OpenCode', icon: Terminal }],
  ['vscode', visualStudioCode],
  ['visualstudiocode', visualStudioCode],
  ['chatgptdesktop', { label: 'ChatGPT Desktop', icon: MessageSquare }],
  ['codexcli', { label: 'Codex CLI', icon: Terminal }],
  ['codexdesktop', { label: 'Codex Desktop', icon: Code }],
  ['antigravity', { label: 'Antigravity', icon: Orbit }],
]);

const outcomeLabels = { succeeded: 'Succeeded', failed: 'Failed', blocked: 'Blocked' };

function compactFilePath(path: string) {
  const parts = path.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 2) return path;
  const separator = path.includes('\\') ? '\\' : '/';
  return `…${separator}${parts.slice(-2).join(separator)}`;
}

interface AIAgentActivityCardProps {
  renderCompact?: RenderCompact;
  item: AIAgentItem;
  variant: TimelineDetail;
  embedded?: boolean;
  actions?: ReactNode;
  entityType?: 'alert' | 'case' | 'task';
}

export function AIAgentActivityCard({ item, variant, embedded, actions, entityType, renderCompact }: AIAgentActivityCardProps) {
  const harnessValue = item.harness?.trim() || '';
  const { label: harness, icon: HarnessIcon } =
    harnesses.get(harnessValue.toLowerCase().replace(/[\s_-]+/g, '')) ??
    { label: harnessValue || 'Unknown harness', icon: Bot };
  const { label: activity, icon: ActivityIcon } = activities[item.activity] ?? activities.other;
  const target = item.command_line || item.file_path || item.endpoint || item.tool_name;
  const compactTarget = target && target === item.file_path ? compactFilePath(target) : target;
  const outcome = item.outcome ? outcomeLabels[item.outcome] : undefined;
  const hasIssue = item.outcome === 'failed' || item.outcome === 'blocked';

  if (variant === 'row') {
    return (
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className="font-caption-bold">{harness} · {activity}</span>
        {compactTarget && <code className="min-w-0 truncate text-caption text-subtext-color" title={target || undefined}>{compactTarget}</code>}
        {outcome && <span className={cn('text-caption', hasIssue ? 'text-error-color' : 'text-subtext-color')}>{outcome}</span>}
      </span>
    );
  }

  const targets = [
    { label: 'Command', value: item.command_line },
    { label: 'File path', value: item.file_path },
    { label: 'Endpoint', value: item.endpoint },
  ].filter(({ value }) => Boolean(value));
  const fields = [
    { label: 'Agent', value: item.agent_name },
    { label: 'Tool', value: item.tool_name, code: true },
    { label: 'Outcome', value: hasIssue ? undefined : outcome },
    { label: 'Exit code', value: item.exit_code },
    { label: 'Source event', value: item.source_event_id, code: true },
  ].filter(({ value }) => value != null && value !== '');
  const compact = variant === 'compact';
  const identity = <span className="flex min-w-0 flex-wrap items-center gap-2">
    <span className="inline-flex items-center gap-1"><HarnessIcon size={14} aria-hidden />{harness}</span>
    <span className="inline-flex items-center gap-1"><ActivityIcon size={14} aria-hidden />{activity}</span>
  </span>;
  const issue = hasIssue && <span role="img" aria-label={outcome} className="inline-flex items-center gap-1 text-error-color">
    <CircleAlert size={14} aria-hidden />{outcome}
  </span>;

  const footer = <TimelineDescriptionBlock tags={item.tags} actionButtons={<ResolvedLinkButtons item={item} entityType={entityType} />} />;
  if (renderCompact) {
    const context = [item.agent_name, item.tool_name !== target && item.tool_name].filter(Boolean).join(' · ');
    return renderCompact(<>
      <div className={styles.flow}>
        <HarnessIcon size={16} aria-hidden /><strong>{harness}</strong>
        {issue || (outcome && <span className="inline-flex items-center gap-1 text-subtext-color">
          <CircleCheck size={14} aria-hidden />{outcome}
        </span>)}
      </div>
      <div className={styles.flow}>
        <span className={styles.signal}>{activity}</span>
        {target && <><ArrowRight size={16} aria-hidden /><ActivityIcon size={16} aria-hidden />
          <Value value={target}>{compactTarget}</Value></>}
      </div>
      {context && <span className={styles.soft}>{context}</span>}
    </>, footer);
  }

  return <TimelineCard compact={compact} embedded={embedded} description={item.description} headerActions={actions} title={identity}
    line1={compact ? <>{issue || outcome}{outcome && compactTarget && ' · '}{compactTarget}</> : issue}
    line2={compact ? [item.agent_name, item.tool_name !== target && item.tool_name].filter(Boolean).join(' · ') : undefined}
    metadataLayout="two-column"
    metadataItems={compact ? undefined : [...targets, ...fields].map(field => ({
      key: field.label, label: field.label,
      value: <span className="select-text whitespace-pre-wrap break-all">{field.value}</span>,
    }))}>
    {footer}
  </TimelineCard>;
}
