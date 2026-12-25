import { ArrowRight, Building2, CalendarDays, File, Terminal, UserRound } from 'lucide-react';
import { Priority } from '@/components/misc/Priority';
import { State } from '@/components/misc/State';
import { Badge } from '@/components/data-display/Badge';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import type { AlertItem } from '@/types/generated/models/AlertItem';
import type { CaseItem } from '@/types/generated/models/CaseItem';
import type { TaskItem } from '@/types/generated/models/TaskItem';
import {
  isAttachmentItem, isEmailItem, isExternalActorItem, isForensicArtifactItem, isInternalActorItem,
  isLinkItem, isNetworkTrafficItem, isNoteItem, isObservableItem, isProcessItem, isProcessTreeItem,
  isRegistryChangeItem, isSystemItem, isTaskItem, isThreatActorItem, isTTPItem, type TimelineItem,
} from '@/types/timeline';
import { formatAbsoluteTime } from '@/utils/dateFormatters';
import { priorityToUIPriority } from '@/utils/statusHelpers';
import { getSystemTypeIcon, getSystemTypeLabel } from '@/utils/systemTypeIcons';
import type { CardConfig } from '../TimelineCardFactory';
import { Digest, Endpoints, Observable, Value, WebAddress } from './Evidence';
import styles from './Compact.module.css';

export function EntitySummary({ item, identifier, state }: {
  item: AlertItem | CaseItem | TaskItem;
  identifier: string;
  state: React.ComponentProps<typeof State>['state'];
}) {
  const { timezonePreference } = useTimezonePreference();
  const task = isTaskItem(item) ? item : null;
  return <>
    <div className={styles.entity}>
      <div>{item.priority && <Priority priority={priorityToUIPriority(item.priority)} size="mini" title={item.priority} />}</div>
      <strong>{item.title}</strong>
      <div>{item.status && <State state={state} />}</div>
      <span className={styles.signal}>{identifier}</span>
    </div>
    {task && <div className={styles.flow}>
      {task.assignee && <><UserRound size={16} /><span>{task.assignee}</span></>}
      {task.due_date && <><CalendarDays size={16} /><span className={styles.soft}>
        Due {formatAbsoluteTime(task.due_date, 'PP', timezonePreference)}
      </span></>}
      {task.picerl_stage && <Badge variant="neutral">{task.picerl_stage}</Badge>}
    </div>}
  </>;
}

export function CompactSummary({ item, config }: { item: TimelineItem; config: CardConfig }) {
  if (isNoteItem(item)) return null;
  if (isNetworkTrafficItem(item)) return <Endpoints item={item} />;
  if (isObservableItem(item)) return <Observable item={item} />;
  if (isInternalActorItem(item)) return <>
    <div className={styles.flow}>
      {config.line3 && <><Building2 size={16} />{config.line3}</>}
      {config.line4 && <><ArrowRight size={16} />{config.line4}</>}
    </div>
    <div className={styles.flow}>
      <UserRound size={16} className={styles.signal} /><strong>{config.title}</strong>
      {config.line1 && <span className={styles.tech}>{config.line1}</span>}
    </div>
    {config.characterFlags}
  </>;
  if (isExternalActorItem(item)) {
    const initials = item.org?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    return <>
      <div className={styles.flow}>
        {initials && <span className="border border-solid border-neutral-border px-1 text-caption">{initials}</span>}
        {item.org && <strong>{item.org}</strong>}
        {item.name && <span className={item.org ? 'border-l border-solid border-neutral-border pl-2' : ''}>{item.name}</span>}
      </div>
      <Value className={styles.signal} value={item.contact_email || item.contact_phone} />
    </>;
  }
  if (isThreatActorItem(item)) {
    const percent = item.confidence == null ? null : Math.max(0, Math.min(100, item.confidence));
    return <>
      <div className={styles.flow}>
        <span className={styles.soft}>Possibly</span><strong>{config.title}</strong>{config.line1}
      </div>
      {percent != null && <div className={styles.flow}>
        <span className={styles.soft}>Confidence</span>
        <span className={styles.meter} role="meter" aria-label="Confidence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span className={styles.signal} style={{ width: `${percent}%` }} />
        </span>
        <span className={styles.signal}>{percent}%</span>
      </div>}
    </>;
  }
  if (isSystemItem(item)) {
    const Icon = getSystemTypeIcon(item.system_type);
    return <>
      <div className={styles.flow}>
        <Icon size={16} aria-label={getSystemTypeLabel(item.system_type)} className={styles.signal} />
        <Value className="font-body-bold" value={item.hostname || (!item.ip_address ? getSystemTypeLabel(item.system_type) : null)} />
        <Value value={item.ip_address} />
      </div>
      {config.characterFlags}
    </>;
  }
  if (isProcessItem(item)) {
    const command = item.command_line?.trim();
    const args = item.process_name && command?.startsWith(item.process_name + ' ')
      ? command.slice(item.process_name.length + 1) : command;
    return <>
      <div className={styles.flow}>
        <Terminal size={16} className={styles.signal} /><strong>{item.process_name}</strong>
        {item.process_id != null && <span className={styles.tech}>PID {item.process_id}</span>}
      </div>
      <Value value={command}>{args?.split(/(\s+)/).map((token, i) =>
        token.startsWith('-') ? <span key={i} className={styles.signal}>{token}</span> : token)}</Value>
    </>;
  }
  if (isProcessTreeItem(item)) return <div className={styles.flow}>{config.line1}<span className={styles.soft}>{config.line2}</span></div>;
  if (isRegistryChangeItem(item)) return <>
    <Value value={item.registry_key} />
    <div className={styles.flow}>
      <strong>{item.registry_value || item.operation}</strong>
      {item.old_data != null && <del className="font-mono text-error-color">{item.old_data || '—'}</del>}
      {item.old_data != null && item.new_data != null && <ArrowRight size={16} />}
      <Value className={styles.signal} value={item.new_data} />
    </div>
  </>;
  if (isTTPItem(item)) return <>
    <div className={styles.flow}>
      {item.tactic && <Badge variant="neutral">{item.tactic}</Badge>}
      <Value className={styles.signal} value={item.mitre_id} />
    </div>
    <strong>{item.title || item.technique}</strong>
    {item.mitre_description && <span className="line-clamp-2 text-subtext-color">{item.mitre_description}</span>}
  </>;
  if (isEmailItem(item)) return <>
    <strong>{item.subject}</strong>
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      {item.sender && <><span className={styles.soft}>From</span><Value value={item.sender} /></>}
      {item.recipient && <><span className={styles.soft}>To</span><Value value={item.recipient} /></>}
    </div>
  </>;
  if (isLinkItem(item) && item.url) return <WebAddress url={item.url} />;
  if (isAttachmentItem(item)) return <div className={styles.flow}>
    <File size={16} /><strong>{config.title}</strong>
    <span className={styles.soft}>{config.line1}</span>{config.line2}
  </div>;
  if (isForensicArtifactItem(item)) return item.hash
    ? <Digest hash={item.hash} algorithm={item.hash_type} />
    : <Value value={item.url} />;
  return <>{config.title}{config.line1}{config.line2}</>;
}
