import { useId, useState, type ReactNode } from 'react';
import { Button, Badge, Switch } from '@tidemark-security/ux';
import { Bot, Diamond, MessageSquare, X, ChevronRight, Download, FilePenLine, FileText, Plug, Terminal } from 'lucide-react';
import { FullscreenViewer } from '@/components/overlays/FullscreenViewer';
import { useFullscreenViewer } from '@/hooks/useFullscreenViewer';
import type { AIAgentSessionItem } from '@/types/generated/models/AIAgentSessionItem';
import type { AgentSessionTranscript } from '@/types/generated/models/AgentSessionTranscript';
import type { AgentSessionTool } from '@/types/generated/models/AgentSessionTool';
import { cn } from '@/utils/cn';
import { TimelineViewerAction } from './TimelineFullscreenAction';
import type { RenderCompact } from './compact/CompactCard';
import styles from './compact/Compact.module.css';
import { TimelineCard } from './TimelineCard';
import { TimelineDescriptionBlock } from './TimelineDescriptionBlock';
import { ResolvedLinkButtons } from './linkUtils';
import { exportAgentSession } from './agentSessionJson';
import type { TimelineDetail } from './timelineDetail';

type Entry = AgentSessionTranscript['entries'][number];

const PREVIEW_ENTRIES = 6;
const PREVIEW_LINES = 4;
const PREVIEW_CHARACTERS = 480;

function previewText(text: string) {
  const lines = text.slice(0, PREVIEW_CHARACTERS).split(/\r\n|\r|\n/, PREVIEW_LINES + 1);
  if (text.length <= PREVIEW_CHARACTERS && lines.length <= PREVIEW_LINES) return text;
  return lines.slice(0, PREVIEW_LINES).join('\n').trimEnd().replace(/[\uD800-\uDBFF]$/, '') + '…';
}

function isTool(entry: Entry): entry is AgentSessionTool {
  return entry.type === 'tool';
}

const toolKinds = {
  read: { label: 'Read', icon: FileText }, write: { label: 'Write', icon: FilePenLine },
  shell: { label: 'Shell', icon: Terminal }, call: { label: 'Tool call', icon: Plug }, other: { label: 'Other', icon: Bot },
};

// Imported transcripts can carry either wall-clock times or full ISO timestamps.
function sessionTime(value?: string | null) {
  if (!value) return NaN;
  return Date.parse(/^\d{2}:\d{2}(:\d{2})?$/.test(value) ? `1970-01-01T${value}Z` : value);
}

function countLabel(count: number, label: string, plural = label + 's') {
  return `${count} ${count === 1 ? label : plural}`;
}

function ToolCall({ entry, preview }: { entry: AgentSessionTool; preview: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { label, icon: Icon } = toolKinds[entry.kind];
  const issue = entry.outcome === 'Failed' || entry.outcome === 'Blocked';
  return <details onToggle={event => setExpanded(event.currentTarget.open)}
    className={cn('group/tool min-w-0 border bg-default-background', issue ? 'border-error-600' : 'border-neutral-border')}>
    <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 px-2 text-caption hover:bg-neutral-100 focus-visible:outline-focus-border">
      <Icon aria-hidden size={14} className="shrink-0" /><strong>{label}</strong>
      <code className="min-w-0 flex-1 truncate" title={entry.target ?? entry.tool}>{entry.target || entry.tool}</code>
      {issue ? <Badge variant="error">{entry.outcome}</Badge> : <span className="text-subtext-color">{entry.outcome}</span>}
      <time className="truncate text-subtext-color">{entry.time}</time>
      <ChevronRight size={14} aria-hidden className="shrink-0 group-open/tool:rotate-90" />
    </summary>
    {expanded && <div className="space-y-2 border-t border-neutral-border p-2 text-caption">
      <div>Tool <code>{preview ? previewText(entry.tool) : entry.tool}</code></div>
      {entry.target && <div>Target <code>{preview ? previewText(entry.target) : entry.target}</code></div>}
      {entry.exit != null && <div>Exit code <code>{entry.exit}</code></div>}
      {entry.output ? <pre className="whitespace-pre-wrap border border-neutral-border bg-neutral-50 p-2">{preview ? previewText(entry.output) : entry.output}</pre>
        : <span className="text-subtext-color">No result content recorded.</span>}
    </div>}
  </details>;
}

function Transcript({ session, counts, preview = false, showTools, setShowTools }: {
  session: AgentSessionTranscript; counts: string; preview?: boolean;
  showTools: boolean; setShowTools: (checked: boolean) => void;
}) {
  const switchId = useId();
  const blocks: (Entry | AgentSessionTool[])[] = [];
  const entries = preview ? session.entries.slice(0, PREVIEW_ENTRIES) : session.entries;
  for (const entry of entries) {
    if (!showTools && isTool(entry)) {
      const previous = blocks.at(-1);
      if (Array.isArray(previous)) previous.push(entry);
      else blocks.push([entry]);
    } else blocks.push(entry);
  }
  return <section aria-label="Session transcript" className="w-full min-w-0 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-neutral-border bg-neutral-500/5 px-2 py-2 text-caption">
      <span>{entries.length < session.entries.length && `Showing first ${entries.length} of `}{countLabel(session.entries.length, 'entry', 'entries')} · {counts}</span>
      <label htmlFor={switchId} className="flex items-center gap-2">Show tool calls <Switch id={switchId} checked={showTools} onCheckedChange={setShowTools} /></label>
    </div>
    {blocks.length === 0 && <p className="py-2 text-caption text-subtext-color">No transcript entries recorded.</p>}
    <ol className="flex list-none flex-col gap-3 pt-3">
      {blocks.map(block => {
        if (Array.isArray(block)) {
          const failures = block.filter(entry => entry.outcome === 'Failed').length;
          const blocked = block.filter(entry => entry.outcome === 'Blocked').length;
          return <li key={block[0].id} className="ml-3 mr-4">
            <Button size="small" variant="neutral-secondary" className="max-w-full" onClick={() => setShowTools(true)}>
              {countLabel(block.length, 'tool call')} hidden{failures > 0 && ` · ${failures} failed`}{blocked > 0 && ` · ${blocked} blocked`}
            </Button>
          </li>;
        }
        if (isTool(block)) return <li key={block.id} className="ml-3 mr-4"><ToolCall entry={block} preview={preview} /></li>;
        const user = block.type === 'user';
        return <li key={block.id} className={cn('flex min-w-0 flex-col gap-1', user ? 'items-end pl-6' : 'items-start pr-6')}>
          <p className={cn('w-full whitespace-pre-wrap px-3 py-2 text-body', user ? 'bg-brand-primary text-black' : 'bg-neutral-100 text-default-font')}>{preview ? previewText(block.text) : block.text}</p>
          <span className="text-caption text-subtext-color">{user ? session.user || 'User' : session.agent || 'Assistant'} {block.time && <>· <time>{block.time}</time></>}</span>
        </li>;
      })}
    </ol>
  </section>;
}

export function AIAgentSessionCard({ item, variant, embedded, actions, entityType, renderCompact }: {
  renderCompact?: RenderCompact;
  item: AIAgentSessionItem; variant: TimelineDetail; embedded?: boolean; actions?: ReactNode; entityType?: 'alert' | 'case' | 'task';
}) {
  const { session } = item;
  const viewer = useFullscreenViewer();
  const [showTools, setShowTools] = useState(true);
  const tools = session.entries.filter(isTool);
  const prompts = session.entries.filter(entry => entry.type === 'user');
  const firstPrompt = prompts[0];
  const preview = firstPrompt && 'text' in firstPrompt ? previewText(firstPrompt.text) : undefined;
  const failed = tools.filter(entry => entry.outcome === 'Failed').length;
  const counts = `${countLabel(prompts.length, 'prompt')} · ${countLabel(tools.length, 'tool call')}`;
  const issueCount = failed ? ` · ${failed} failed` : '';
  const window = [session.started, session.ended].filter(Boolean).join(' – ');
  const identity = [session.agent, session.harness].filter(Boolean).join(' · ');
  if (variant === 'row') return <span>{[identity, window, counts + issueCount, preview].filter(Boolean).join(' · ')}</span>;

  const compact = variant === 'compact';
  const footer = <>
    <TimelineDescriptionBlock tags={item.tags} actionButtons={
      <ResolvedLinkButtons item={item} entityType={entityType} customButtons={
        <Button variant="neutral-tertiary" size="small" icon={<Download />} onClick={() => exportAgentSession(session)}>Export JSON</Button>
      } />
    } />
    <TimelineViewerAction label="Session transcript" onOpen={viewer.openFrom} />
    <FullscreenViewer open={viewer.isOpen} onOpenChange={viewer.setIsOpen} interactive returnFocus={viewer.returnFocus}
      title={identity ? `Session transcript · ${identity}` : 'Session transcript'}
      downloadAction={{ label: 'Export JSON', onAction: () => exportAgentSession(session) }}>
      <div className="h-full overflow-auto">
        <div className="mx-auto w-full max-w-5xl p-3 sm:p-6">
          <Transcript session={session} counts={counts} showTools={showTools} setShowTools={setShowTools} />
        </div>
      </div>
    </FullscreenViewer>
  </>;
  if (renderCompact) {
    const elapsed = sessionTime(session.ended) - sessionTime(session.started);
    const time = (value?: string | null) => value?.match(/(?:^|T| )(\d{2}:\d{2})/)?.[1] ?? value;
    return renderCompact(<>
      <div className={styles.flow}>
        <strong>{identity || session.model || 'Session'}</strong>
        {elapsed >= 0 && <span className={styles.soft}>{elapsed < 60000 ? '<1 min' : Math.round(elapsed / 60000) + ' min'}</span>}
      </div>
      <div className={styles.flow} title={window}>
        <span className={styles.tech}>{time(session.started)}</span>
        <span className={styles.trace} aria-hidden>
          {session.entries.slice(0, PREVIEW_ENTRIES).map(entry => {
            const icon = !isTool(entry) ? <MessageSquare size={14} />
              : entry.outcome === 'Failed' || entry.outcome === 'Blocked'
                ? <X size={14} className="text-error-color" />
                : <Diamond size={14} className={styles.signal} />;
            return <span key={entry.id}>{icon}</span>;
          })}
          {session.entries.length > PREVIEW_ENTRIES && '…'}
        </span>
        <span className={styles.tech}>{time(session.ended)}</span>
      </div>
      <span className={styles.soft}>{counts}<span className="text-error-color">{issueCount}</span></span>
    </>, footer);
  }

  const fields = [
    ['User', [session.user, session.userEmail].filter(Boolean).join(' · ')],
    ['Window', window], ['Source', session.source], ['Session ID', session.id],
  ] as const;
  return <TimelineCard title={identity ? `Agent session · ${identity}` : 'Agent session'} headerActions={actions}
    compact={compact} embedded={embedded} description={item.description}
    line1={compact ? preview : session.model}
    line2={compact ? [session.user, window, counts + issueCount].filter(Boolean).join(' · ') : undefined}
    metadataLayout="two-column" metadataItems={compact ? undefined : fields.filter(([, value]) => value).map(([label, value]) => ({
      key: label, label, value: <span className="[overflow-wrap:anywhere]">{value}</span>,
    }))}>
    {!compact && <Transcript session={session} counts={counts} preview showTools={showTools} setShowTools={setShowTools} />}
    {footer}
  </TimelineCard>;
}
