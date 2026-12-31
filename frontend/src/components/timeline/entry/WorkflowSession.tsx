import { useId, useState } from 'react';
import { Button, IconWrapper, Switch } from '@tidemark-security/ux';
import { Bot, ChevronRight, Download, MessagesSquare, UserRound } from 'lucide-react';
import { FullscreenViewer } from '@/components/overlays/FullscreenViewer';
import { TimelineViewerAction } from '@/components/timeline/TimelineFullscreenAction';
import { exportAgentSession } from '@/components/timeline/agentSessionJson';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import { formatAbsoluteTime } from '@/utils/dateFormatters';
import { useFullscreenViewer } from '@/hooks/useFullscreenViewer';
import { isAIAgentSessionItem, type TimelineItem } from '@/types/timeline';
import type { AgentSessionTranscript } from '@/types/generated/models/AgentSessionTranscript';
import type { AgentSessionMessage } from '@/types/generated/models/AgentSessionMessage';
import type { AgentSessionTool } from '@/types/generated/models/AgentSessionTool';
import { cn } from '@/utils/cn';
import type { TimelineEvidenceProps } from './types';
import shared from './Content.module.css';
import styles from './WorkflowEvidence.module.css';

type Session = AgentSessionTranscript;
const isTool = (entry: Session['entries'][number]): entry is AgentSessionTool => entry.type === 'tool';
const toolLabels = { read: 'Read', write: 'Write', call: 'Tool call', shell: 'Shell', other: 'Tool' };

export function WorkflowSessionExport({ item }: { item: TimelineItem }) {
  if (!isAIAgentSessionItem(item)) return null;
  return <Button size="small" variant="neutral-tertiary" aria-label="Export JSON" icon={<Download />} onClick={() => exportAgentSession(item.session)}>Export JSON</Button>;
}

// Imported sessions may use a wall-clock time without a date or offset.
function instant(value?: string | null) {
  if (!value) return NaN;
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(value)) return Date.parse(`1970-01-01T${value}Z`);
  return /^\d{4}-\d{2}-\d{2}[ T]/.test(value) ? Date.parse(value) : NaN;
}

function SessionTime({ value }: { value?: string | null }) {
  const { timezonePreference } = useTimezonePreference();
  if (!value) return null;
  const formatted = /^\d{4}-/.test(value) && formatAbsoluteTime(value, 'HH:mm:ss', timezonePreference);
  return <time title={value}>{formatted || value}</time>;
}

function ToolEntry({ entry, preview }: { entry: AgentSessionTool; preview: boolean }) {
  const issue = entry.outcome === 'Failed' || entry.outcome === 'Blocked';
  return <details className={styles.toolCall}>
    <summary className={styles.tool}>
      <span><IconWrapper><ChevronRight /></IconWrapper>{toolLabels[entry.kind]}</span>
      <span className={shared.line}>
        <code className={cn(shared.mono, 'flex-1')}>{entry.target || entry.tool}</code>
        {entry.outcome && <span className={cn(styles.outcome, issue && styles.issue)}>{entry.outcome}</span>}
      </span>
      <SessionTime value={entry.time} />
    </summary>
    <div className={styles.output}>
      <div className={shared.flow}>
        <span>Tool <code>{entry.tool}</code></span>
        {entry.exit != null && <span>Exit code <code>{entry.exit}</code></span>}
      </div>
      {entry.target && <code className="select-text whitespace-pre-wrap">{entry.target}</code>}
      {entry.output ? <pre><Message text={entry.output} preview={preview} /></pre> : <span className={shared.muted}>No result content recorded</span>}
    </div>
  </details>;
}

function Message({ text, preview }: { text: string; preview: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const excerpt = preview ? text.slice(0, 480).split(/\r?\n/, 4).join('\n').replace(/[\uD800-\uDBFF]$/, '') : text;
  const shortened = excerpt.length < text.length;
  return <span className="min-w-0 whitespace-pre-wrap">
    {expanded || !shortened ? text : excerpt + '…'}
    {shortened && <button type="button" className="ml-2 text-caption font-caption-bold underline underline-offset-2"
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Show less' : 'Show more'}</button>}
  </span>;
}

// Keep imported evidence literal, including line breaks and source timestamps.
function ChatTurn({ entry, session, preview }: {
  entry: AgentSessionMessage; session: Session; preview: boolean;
}) {
  const user = entry.type === 'user';
  const speaker = user ? session.user || 'User' : session.agent || 'Assistant';
  return <div className={styles.turn} data-speaker={entry.type}>
    <div className={styles.byline}>
      <IconWrapper aria-hidden="true">{user ? <UserRound /> : <Bot />}</IconWrapper>
      <strong>{speaker}</strong>
      <SessionTime value={entry.time} />
    </div>
    <div className={cn(styles.bubble, user ? 'bg-brand-primary text-black' : 'bg-neutral-100 text-default-font')}>
      <Message text={entry.text} preview={preview} />
    </div>
  </div>;
}

function Transcript({ session, showTools, setShowTools, fullscreen = false }: {
  session: Session; showTools: boolean; setShowTools: (checked: boolean) => void; fullscreen?: boolean;
}) {
  const id = useId();
  const [showAll, setShowAll] = useState(fullscreen);
  const tools = session.entries.filter(isTool);
  const failures = tools.filter(entry => entry.outcome === 'Failed').length;
  const entries = showTools ? session.entries : session.entries.filter(entry => !isTool(entry));
  const limited = !showAll && entries.length > 6;
  return <section aria-label="Session transcript" className={shared.stack}>
    <div className={cn(shared.flow, 'text-caption')}>
      <span className="mr-auto font-caption-bold">Transcript · {limited ? '6 of ' : ''}{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>
      {tools.length > 0 && <label htmlFor={id} className={cn(styles.context, 'gap-2')}>Show tool calls
        <Switch id={id} checked={showTools} onCheckedChange={setShowTools} />
      </label>}
    </div>
    {!showTools && tools.length > 0 && <button type="button" className={cn(shared.signal, 'justify-self-start text-caption hover:underline')}
      onClick={() => setShowTools(true)}>
      {tools.length} tool {tools.length === 1 ? 'call' : 'calls'} hidden{failures > 0 && ` · ${failures} failed`}
    </button>}
    {!session.entries.length && <p className={shared.muted}>No transcript entries recorded</p>}
    {entries.length > 0 && <ol className={styles.transcript}>
      {(limited ? entries.slice(0, 6) : entries).map(entry => (
        <li key={entry.id}>
          {isTool(entry)
            ? <ToolEntry entry={entry} preview={!showAll} />
            : <ChatTurn entry={entry} session={session} preview={!showAll} />}
        </li>
      ))}
    </ol>}
    {!fullscreen && entries.length > 6 && <Button className="justify-self-start" variant="neutral-tertiary" size="small"
      aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer entries' : `Show all ${entries.length} entries`}</Button>}
  </section>;
}

export function WorkflowSession({ session, size, harness }: {
  session: Session; size: TimelineEvidenceProps['size']; harness?: string | null;
}) {
  const viewer = useFullscreenViewer();
  const { timezonePreference } = useTimezonePreference();
  const [showTools, setShowTools] = useState(true);
  const tools = session.entries.filter(isTool);
  const prompts = session.entries.filter(entry => entry.type === 'user').length;
  const failed = tools.filter(tool => tool.outcome === 'Failed').length;
  const blocked = tools.filter(tool => tool.outcome === 'Blocked').length;
  const name = session.agent || harness || session.model || 'Session';
  const window = [session.started, session.ended].filter(Boolean).join(' – ');
  const shortTime = (value?: string | null) => value && (/^\d{4}-/.test(value)
    ? formatAbsoluteTime(value, 'MMM d HH:mm', timezonePreference) || value : value);
  const shortWindow = [shortTime(session.started), shortTime(session.ended)].filter(Boolean).join(' – ');
  const elapsed = instant(session.ended) - instant(session.started);
  const duration = elapsed >= 0 && (elapsed < 60000 ? '<1 min' : `${Math.round(elapsed / 60000)} min`);
  const counts = <>
    <span className={shared.muted}>{prompts} {prompts === 1 ? 'prompt' : 'prompts'} · {tools.length} {tools.length === 1 ? 'call' : 'calls'}</span>
    {failed > 0 && <span className={cn(styles.issue, 'shrink-0')}>{failed} failed</span>}
    {blocked > 0 && <span className={cn(styles.issue, 'shrink-0')}>{blocked} blocked</span>}
  </>;
  const participants = <span className={styles.participants}>
    <strong className={shared.title} title={name}>{name}</strong>
    {session.user && <>
      <IconWrapper aria-hidden="true"><MessagesSquare /></IconWrapper>
      <span className={shared.muted} title={session.user}>{session.user}</span>
    </>}
  </span>;
  if (size === 'row') return <div className={shared.line}>
    {participants}{counts}
  </div>;
  const transcript = { session, showTools, setShowTools };
  return <div className={shared.stack}>
    <div className={shared.flow}>
      {size === 'compact' ? participants : <strong className="text-body-bold font-body-bold">{name}</strong>}
      {harness && harness !== name && <span className={shared.muted}>{harness}</span>}
      {counts}
    </div>
    {size === 'compact' ? <div className={cn(shared.flow, 'empty:hidden')}>
      {shortWindow && <span className={shared.mono} title={window}>{shortWindow}</span>}
      {duration && <span className={shared.muted}>{duration}</span>}
      {session.model && session.model !== name && <span className={shared.muted}>{session.model}</span>}
    </div> : <>
      <dl className={shared.facts}>
        {(session.user || session.userEmail) && <div><dt>User</dt><dd>{[session.user, session.userEmail].filter(Boolean).join(' · ')}</dd></div>}
        {session.model && session.model !== name && <div><dt>Model</dt><dd>{session.model}</dd></div>}
        {window && <div><dt>Window{duration && ` · ${duration}`}</dt><dd title={window}>{window}</dd></div>}
        {session.source && <div><dt>Source</dt><dd>{session.source}</dd></div>}
        <div><dt>Session ID</dt><dd>{session.id}</dd></div>
      </dl>
      <Transcript {...transcript} />
    </>}
    <TimelineViewerAction label="Session transcript" onOpen={viewer.openFrom} />
    <FullscreenViewer open={viewer.isOpen} onOpenChange={viewer.setIsOpen} interactive returnFocus={viewer.returnFocus}
      title={`Session transcript · ${name}`} downloadAction={{ label: 'Export JSON', onAction: () => exportAgentSession(session) }}>
      <div className="h-full overflow-auto">
        <div className="mx-auto max-w-5xl p-4 [container:evidence/inline-size]">
          <Transcript {...transcript} fullscreen />
        </div>
      </div>
    </FullscreenViewer>
  </div>;
}
