import { processArguments, renderProcessArguments } from '../eventHandlers/processHandler';
import { AddressEnrichment } from '../AddressEnrichment';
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

export function EntitySummary({ item, state }: {
  item: AlertItem | CaseItem | TaskItem;
  state: React.ComponentProps<typeof State>['state'];
}) {
  const { timezonePreference } = useTimezonePreference();
  const task = isTaskItem(item) ? item : null;
  return <>
    <div className={styles.entity}>
      {item.priority && <Priority priority={priorityToUIPriority(item.priority)} size="mini" title={item.priority} />}
      <strong>{item.title}</strong>
      {item.status && <State state={state} />}
    </div>
    {task && <div className={styles.flow}>
      {task.assignee && <span className="inline-flex min-w-0 items-center gap-1">
        <UserRound size={16} className="shrink-0" />{task.assignee}
      </span>}
      {task.due_date && <span className="inline-flex items-center gap-1 text-caption text-subtext-color">
        <CalendarDays size={16} />Due {formatAbsoluteTime(task.due_date, 'PP', timezonePreference)}
      </span>}
      {task.picerl_stage && <Badge variant="neutral">{task.picerl_stage}</Badge>}
    </div>}
  </>;
}

export function CompactSummary({ item, config }: { item: TimelineItem; config: CardConfig }) {
  if (isNoteItem(item)) return null;
  if (isNetworkTrafficItem(item)) return <Endpoints item={item} />;
  if (isObservableItem(item)) return <Observable item={item} />;
  if (isInternalActorItem(item)) return <div className={styles.flow}>
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <UserRound size={16} className={styles.signal} /><strong className={styles.title}>{config.title}</strong>
    </span>
    {config.line1 && <span className={styles.tech}>{config.line1}</span>}
    {config.line2 && <span className={styles.soft}>{config.line2}</span>}
    {config.line3 && <span className="inline-flex min-w-0 items-center gap-1.5 text-subtext-color">
      <Building2 size={16} className="shrink-0" />{config.line3}
      {config.line4 && <><ArrowRight size={16} className="shrink-0" />{config.line4}</>}
    </span>}
    {config.characterFlags && <div className="ml-auto">{config.characterFlags}</div>}
    {!!config.metadataItems?.length && <div className={styles.facts}>
      {config.metadataItems.map(field => <span key={field.key}>{field.label} <span className="text-default-font">{field.value}</span></span>)}
    </div>}
  </div>;
  if (isExternalActorItem(item)) {
    const initials = item.org?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    return <div className={styles.flow}>
      {initials && <span className="border border-solid border-neutral-border px-1 text-caption">{initials}</span>}
      {item.name && <strong>{item.name}</strong>}
      {item.org && <span className="text-subtext-color">{item.org}</span>}
      <Value className={styles.signal} value={item.contact_email || item.contact_phone} />
    </div>;
  }
  if (isThreatActorItem(item)) {
    const percent = item.confidence == null ? null : Math.max(0, Math.min(100, item.confidence));
    return <div className={styles.flow}>
      {percent != null && <span className={styles.soft}>Possibly</span>}
      <strong>{config.title}</strong>{config.line1}
      {percent != null && <div className="ml-auto flex items-center gap-2">
        <span className={styles.soft}>Confidence</span>
        <span className={styles.meter} role="meter" aria-label="Confidence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span className={styles.signal} style={{ width: `${percent}%` }} />
        </span>
        <span className={styles.signal}>{percent}%</span>
      </div>}
    </div>;
  }
  if (isSystemItem(item)) {
    const Icon = getSystemTypeIcon(item.system_type);
    return <div className={styles.flow}>
      <Icon size={16} aria-label={getSystemTypeLabel(item.system_type)} className={styles.signal} />
      <Value className={styles.title} value={item.hostname || (!item.ip_address ? getSystemTypeLabel(item.system_type) : null)} />
      <Value value={item.ip_address} />
      {config.characterFlags && <div className="ml-auto">{config.characterFlags}</div>}
      <AddressEnrichment item={item} value={item.ip_address} />
    </div>;
  }
  if (isProcessItem(item)) {
    const args = processArguments(item);
    return <>
      <div className={styles.process}>
        <Terminal size={16} className={styles.signal} />
        <strong className={styles.title} title={item.process_name ?? undefined}>{config.title}</strong>
        {args && <span className={`${styles.tech} truncate`} title={item.command_line ?? undefined}>
          {renderProcessArguments(args, styles.signal)}
        </span>}
        {item.process_id != null && <span className="ml-auto shrink-0 font-mono text-caption text-subtext-color">PID {item.process_id}</span>}
      </div>
      <div className={styles.facts}>
        {item.user_account && <span><UserRound size={14} aria-label="Account" />
          <span className="truncate text-default-font" title={item.user_account}>{item.user_account}</span>
        </span>}
        {item.parent_process_id != null && <span>Parent PID <span className="text-default-font">{item.parent_process_id}</span></span>}
        {item.exit_code != null && <span>Exit code <span className="text-default-font">{item.exit_code}</span></span>}
        {item.duration != null && <span>Duration <span className="text-default-font">{item.duration} s</span></span>}
      </div>
    </>;
  }
  if (isProcessTreeItem(item)) return <div className={styles.flow}>{config.line1}<span className={styles.soft}>{config.line2}</span></div>;
  if (isRegistryChangeItem(item)) return <>
    <Value value={item.registry_key} />
    <div className={styles.flow}>
      <strong>{item.registry_value || item.operation}</strong>
      {item.old_data != null && <del className={styles.removed}>{item.old_data || '—'}</del>}
      {item.old_data != null && item.new_data != null && <ArrowRight size={16} />}
      <Value className={styles.added} value={item.new_data} />
    </div>
  </>;
  if (isTTPItem(item)) return <>
    <div className={styles.flow}>
      {item.tactic && <Badge variant="neutral">{item.tactic}</Badge>}
      <Value className={styles.signal} value={item.mitre_id} />
      <strong>{item.title || item.technique}</strong>
    </div>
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
