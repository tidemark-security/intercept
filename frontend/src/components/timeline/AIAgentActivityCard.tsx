import { useId, useState, type ReactNode } from 'react';
import {
  Bot, ChevronDown, ChevronUp, CircleAlert, Code, FilePenLine, FileText, MessageSquare, Orbit, Plug, Terminal,
} from 'lucide-react';
import { Tag } from '@/components/data-display/Tag';
import { Tooltip } from '@/components/overlays/Tooltip';
import type { AIAgentItem } from '@/types/generated/models/AIAgentItem';
import { cn } from '@/utils/cn';
import styles from './AIAgentActivityCard.module.css';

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
  item: AIAgentItem;
  embedded?: boolean;
  actions?: ReactNode;
}

export function AIAgentActivityCard({ item, embedded, actions }: AIAgentActivityCardProps) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const harnessValue = item.harness?.trim() || '';
  const { label: harness, icon: HarnessIcon } =
    harnesses.get(harnessValue.toLowerCase().replace(/[\s_-]+/g, '')) ??
    { label: harnessValue || 'Unknown harness', icon: Bot };
  const { label: activity, icon: ActivityIcon } = activities[item.activity] ?? activities.other;
  const target = item.command_line || item.file_path || item.endpoint || item.tool_name;
  const compactTarget = target && target === item.file_path ? compactFilePath(target) : target;
  const outcome = item.outcome ? outcomeLabels[item.outcome] : undefined;
  const hasIssue = item.outcome === 'failed' || item.outcome === 'blocked';
  const targets = [
    { label: 'Command', value: item.command_line },
    { label: 'File path', value: item.file_path },
    { label: 'Endpoint', value: item.endpoint },
  ].filter(({ value }) => Boolean(value));
  const fields = [
    { label: 'Agent', value: item.agent_name },
    { label: 'Tool', value: item.tool_name, code: true },
    { label: 'Outcome', value: outcome },
    { label: 'Exit code', value: item.exit_code },
    { label: 'Source event', value: item.source_event_id, code: true },
  ].filter(({ value }) => value != null && value !== '');

  return (
    <div className={cn(
      styles.card, 'w-full min-w-0 max-w-[1024px] rounded-md border border-neutral-border bg-default-background',
      embedded && 'max-w-none border-transparent bg-transparent',
    )}>
      <Tooltip.Provider delayDuration={250}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <div className={cn(styles.summary, 'min-w-0 gap-x-2 px-2.5 py-1', expanded && 'border-b border-neutral-border')}>
              <div className={cn(styles.identity, 'flex min-w-0 items-center gap-2 text-caption-bold font-caption-bold text-default-font')}>
                <span className="flex min-w-0 items-center gap-1.5 rounded border border-neutral-border bg-neutral-100 px-1.5 py-0.5">
                  <HarnessIcon size={13} className="flex-none" aria-hidden />
                  <span className="truncate">{harness}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <ActivityIcon size={14} className="flex-none text-subtext-color" aria-hidden />
                  {activity}
                </span>
              </div>
              <div className={cn(styles.target, 'min-w-0 truncate text-caption font-caption text-subtext-color')}>
                {compactTarget ? <code className="font-mono">{compactTarget}</code> : 'No target recorded'}
              </div>
              <div className={cn(styles.actions, 'flex items-center gap-1')}>
                {hasIssue && (
                  <span role="img" aria-label={outcome} className="flex items-center gap-1 text-caption-bold font-caption-bold text-error-color">
                    <CircleAlert size={14} aria-hidden />
                    <span className={styles.outcomeLabel} aria-hidden="true">{outcome}</span>
                  </span>
                )}
                {actions}
                <button
                  type="button"
                  aria-label={expanded ? 'Collapse AI agent activity' : 'Expand AI agent activity'}
                  aria-expanded={expanded}
                  aria-controls={detailsId}
                  className={cn(styles.toggle, 'nodrag nopan flex flex-none items-center justify-center rounded text-subtext-color hover:bg-neutral-200 hover:text-default-font focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring')}
                  onClick={(event) => {
                    event.stopPropagation();
                    setExpanded((open) => !open);
                  }}
                >
                  {expanded ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
                </button>
              </div>
            </div>
          </Tooltip.Trigger>
          {!expanded && (
            <Tooltip.Content side="top" align="end" className="max-w-[min(22rem,calc(100vw-2rem))]">
              <div className="min-w-0 space-y-1 break-words text-caption font-caption text-black">
                <div>{[harness, activity].join(' · ')}</div>
                {target && <code className="line-clamp-4 break-all font-mono">{target}</code>}
                {item.tool_name && target !== item.tool_name && <div>Tool: {item.tool_name}</div>}
              </div>
            </Tooltip.Content>
          )}
        </Tooltip.Root>
      </Tooltip.Provider>
      <div id={detailsId} hidden={!expanded}>
        {expanded ? (
          <div className="nodrag nopan flex flex-col gap-3 px-3 py-3 text-body font-body text-default-font">
            {targets.length > 0 && (
              <dl className="flex min-w-0 flex-col gap-2">
                {targets.map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-caption font-caption text-subtext-color">{label}</dt>
                    <dd className="select-text whitespace-pre-wrap break-all rounded border border-neutral-border bg-neutral-50 px-2 py-1 text-monospace-body font-monospace-body">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {fields.length > 0 ? (
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
                {fields.map(({ label, value, code }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-caption font-caption text-subtext-color">{label}</dt>
                    <dd className="whitespace-pre-wrap break-words">
                      {code ? <code className="font-mono text-caption">{value}</code> : value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {item.description?.trim() ? (
              <p className="whitespace-pre-wrap break-words">{item.description}</p>
            ) : null}
            {item.tags?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag, index) => <Tag key={index} tagText={tag} />)}
              </div>
            ) : null}
            {fields.length === 0 && targets.length === 0 && !item.description?.trim() && !item.tags?.length ? (
              <p className="text-subtext-color">No additional details recorded.</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
