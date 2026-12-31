import { Check, Diamond, File, MessageSquare, Search, X } from 'lucide-react';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { useQueueSearchPattern } from '@/components/search/queueSearchMatches';
import type { AgentSessionTranscript } from '@/types/generated/models/AgentSessionTranscript';
import { isAIAgentItem, isAIAgentSessionItem, isDeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { createTimelineCard, type CardConfig, type CardFactoryOptions } from '../TimelineCardFactory';
import { DeletedTimelineItem } from '../DeletedTimelineItem';
import styles from './Row.module.css';

function SessionTrace({ session }: { session: AgentSessionTranscript }) {
  const { entries, agent, harness, started, ended } = session;
  let prompts = 0, calls = 0, failed = 0, blocked = 0;
  for (const entry of entries) {
    if (entry.type === 'user') prompts++;
    if (entry.type !== 'tool') continue;
    calls++;
    if (entry.outcome === 'Failed') failed++;
    if (entry.outcome === 'Blocked') blocked++;
  }
  return (
    <>
      <span className={styles.primary}><QueueSearchText>{agent || harness || 'Session'}</QueueSearchText></span>
      {started && <span className={styles.mono}>{started}</span>}
      <span className={styles.trace} aria-hidden="true">
        {entries.slice(0, 6).map((entry, index) => {
          if (entry.type !== 'tool') return <MessageSquare key={index} />;
          return entry.outcome === 'Failed' || entry.outcome === 'Blocked'
            ? <X key={index} className={styles.negative} /> : <Diamond key={index} className={styles.accent} />;
        })}
        {entries.length > 6 && <span>…</span>}
      </span>
      {ended && <span className={styles.mono}>{ended}</span>}
      <span className={styles.secondary}>
        {prompts} prompt{prompts === 1 ? '' : 's'} · {calls} call{calls === 1 ? '' : 's'}
      </span>
      {failed > 0 && <span className={styles.negative}>{failed} failed</span>}
      {blocked > 0 && <span className={styles.negative}>{blocked} blocked</span>}
    </>
  );
}

type RowProps = { item: TimelineItem; entityId: number | null; entityType: CardFactoryOptions['entityType'] };

function specialContent(item: TimelineItem) {
  if (isDeletedItem(item)) return (
    <>
      <File className={styles.ghost} />
      <i><DeletedTimelineItem item={item} variant="row" /></i>
      <span className={styles.secondary}>· {item.deleted_by || 'System'}</span>
    </>
  );
  if (isAIAgentSessionItem(item)) return <SessionTrace session={item.session} />;
  if (isAIAgentItem(item)) {
    const operation = { file_read: 'READ', file_write: 'WRITE', shell_command: 'RUN', tool_call: 'CALL', other: 'OTHER' }[item.activity];
    const target = item.command_line || item.file_path || item.endpoint || item.tool_name;
    return (
      <>
        <span className={styles.primary}>{item.harness || item.agent_name || 'Agent'}</span>
        <span className={styles.operation}>{item.activity === 'file_read' && <Search />}{operation}</span>
        {item.file_path && <File />}
        {target && <span className={styles.mono} title={target}>
          {target === item.file_path ? target.split(/[\\/]/).pop() : target}
        </span>}
        {item.outcome === 'succeeded' && <Check className={styles.positive} role="img" aria-label="Succeeded" />}
        {(item.outcome === 'blocked' || item.outcome === 'failed') && <span className={styles.negative}>{item.outcome}</span>}
      </>
    );
  }
}

export function createRowCard({ item, entityId, entityType }: RowProps): CardConfig {
  const content = specialContent(item);
  if (content) return { rowContent: content };
  return createTimelineCard(item, { variant: 'row', alertId: entityId, entityType });
}

export function TimelineRowSummary({ item, config }: { item: TimelineItem; config: CardConfig }) {
  const pattern = useQueueSearchPattern();
  // QueueSearchText can highlight the plain excerpt, but cannot see inside InlineMarkdown.
  const content = pattern && item.type === 'note'
    ? <span className={styles.note}>{config.rowSummary}</span>
    : config.rowContent ?? <span className={styles.cut} title={config.rowSummary}>
      {config.rowSummary ?? getTimelineItemLabel(item.type || 'note')}
    </span>;
  return (
    <div className={styles.viewport}>
      <div className={styles.line}><QueueSearchText>{content}</QueueSearchText></div>
    </div>
  );
}
