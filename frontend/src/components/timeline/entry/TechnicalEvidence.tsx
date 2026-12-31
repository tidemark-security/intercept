import { ArrowRight } from 'lucide-react';
import { Badge } from '@tidemark-security/ux';
import { InlineMarkdown } from '@/components/data-display/InlineMarkdown';
import MarkdownContent from '@/components/data-display/MarkdownContent';
import { CopyableInfoText } from '@/components/timeline/EnrichmentBlockShared';
import { Value } from '@/components/timeline/compact/Evidence';
import { processArguments, renderProcessArguments } from '@/components/timeline/eventHandlers/processHandler';
import rowStyles from '@/components/timeline/rows/Row.module.css';
import { timelineNoteExcerpt } from '@/components/timeline/timelineDetail';
import {
  isAttachmentItem, isEmailItem, isForensicArtifactItem, isLinkItem, isNoteItem,
  isProcessItem, isProcessTreeItem, isRegistryChangeItem, isTTPItem,
} from '@/types/timeline';
import type { ProcessItem } from '@/types/generated/models/ProcessItem';
import { cn } from '@/utils/cn';
import { toSafeHref } from '@/utils/safeUrl';
import type { TimelineEvidenceProps } from './types';
import ui from './Content.module.css';
import styles from './TechnicalEvidence.module.css';

type Size = TimelineEvidenceProps['size'];

function Digest({ hash, algorithm, size }: { hash: string; algorithm?: string | null; size: Size }) {
  const short = size === 'row';
  const value = hash.length > 18 ? <>
    <span className={ui.signal}>{hash.slice(0, 8)}</span>{short ? '…' : hash.slice(8, -8)}
    <span className={ui.signal}>{hash.slice(-8)}</span>
  </> : hash;
  return <div className={short ? ui.line : ui.flow}>
    {algorithm && <span className={styles.hashType}>{algorithm.toUpperCase()}</span>}
    {short ? <span className={ui.mono} title={hash}>{value}</span>
      : <Value value={hash} className={styles.digest}>{value}</Value>}
    {size === 'full' && <span className={ui.muted}>{hash.length} characters</span>}
  </div>;
}

function Address({ value, size }: { value: string; size: Size }) {
  const safe = toSafeHref(value);
  const url = safe && new URL(safe);
  // Leave the original spelling intact, including any explicit port and percent escapes.
  const parts = url && url.hostname && !url.username && !url.password && /^(https?:\/\/)([^/?#\\]+)(.*)$/i.exec(value);
  const text = parts ? <>{parts[1]}<span className={ui.signal}>{parts[2]}</span>{parts[3]}</> : value;
  if (size === 'row') return <span className={cn('block', ui.mono)} title={value}>{text}</span>;
  return <Value value={value} className={cn(styles.readout, size === 'compact' && 'line-clamp-2')}>{text}</Value>;
}

function RegistryDelta({ before, after }: { before?: string | null; after?: string | null }) {
  if (before == null && after == null) return null;
  return <span className={styles.change}>
    {before != null && <span className={styles.before} title={before}>
      <span className="sr-only">Previous data </span>{before || '(empty)'}
    </span>}
    {before != null && after != null && <ArrowRight size={14} aria-hidden />}
    {after != null && <span className={styles.after} title={after}>
      <span className="sr-only">New data </span>{after || '(empty)'}
    </span>}
  </span>;
}

function ProcessDetails({ item }: { item: ProcessItem }) {
  const fields = [
    ['PID', item.process_id],
    ['Parent PID', item.parent_process_id],
    ['Account', item.user_account],
    ['Exit code', item.exit_code],
    ['Duration', item.duration == null ? null : item.duration + ' s'],
  ] as const;
  const available = fields.filter(([, value]) => value != null && value !== '');
  return <div className={ui.stack}>
    <strong className={styles.heading}>{item.process_name || 'Process'}</strong>
    {available.length > 0 && <dl aria-label="Process execution" className={available.length === 1
      ? styles.metadata : cn(ui.facts, styles.execution)}>
      {available.map(([label, value]) => <div key={label} className={label === 'Account' ? styles.account : undefined}>
        <dt>{label}</dt>
        <dd><CopyableInfoText value={String(value)} tone="primary" /></dd>
      </div>)}
    </dl>}
    {item.command_line && <div className="grid min-w-0 grid-cols-1 gap-1">
      <h4 className="text-caption-bold font-caption-bold text-subtext-color">Command line</h4>
      <pre className={styles.command}>{item.command_line.split(/((?<!\S)--?[\w-]+(?=\s|=|$))/g).map((part, index) =>
        index % 2 ? <span key={index} className={ui.signal}>{part}</span> : part)}</pre>
    </div>}
  </div>;
}

export function TechnicalEvidence({ item, size, config }: TimelineEvidenceProps) {
  const row = size === 'row';
  const full = size === 'full';
  if (isProcessItem(item)) {
    if (full) return <ProcessDetails item={item} />;
    const args = processArguments(item);
    const heading = <div className={ui.line}>
      <strong className={cn(ui.title, args && styles.name)} title={item.process_name ?? undefined}>
        {item.process_name || 'Process'}
      </strong>
      {args && <span className={ui.mono} title={item.command_line ?? undefined}>{renderProcessArguments(args, ui.signal)}</span>}
      {item.process_id != null && <span className={styles.pid}>PID {item.process_id}</span>}
    </div>;
    if (row) return heading;
    return <div className={ui.stack}>
      {heading}
      <dl aria-label="Process execution" className={cn(styles.metadata, 'empty:hidden')}>
        {item.user_account && <div><dt>Account</dt><dd>{item.user_account}</dd></div>}
        {item.parent_process_id != null && <div><dt>Parent PID</dt><dd>{item.parent_process_id}</dd></div>}
        {item.exit_code != null && <div><dt>Exit code</dt><dd>{item.exit_code}</dd></div>}
        {item.duration != null && <div><dt>Duration</dt><dd>{item.duration} s</dd></div>}
      </dl>
    </div>;
  }
  if (row && isAttachmentItem(item)) {
    if (item.upload_status === 'UPLOADING' || item.upload_status === 'FAILED') {
      const file = item.file_name || 'Attachment';
      const extension = /\.[a-z\d]{1,12}$/i.exec(file)?.[0];
      const failed = item.upload_status === 'FAILED';
      return <div className={ui.line}>
        <strong className={styles.uploadName} title={file}>
          <span className="truncate">{extension ? file.slice(0, -extension.length) : file}</span>
          {extension && <span className="shrink-0">{extension}</span>}
        </strong>
        <Badge className={failed ? undefined : ui.label} variant={failed ? 'error' : 'neutral'}>{failed ? 'Upload failed' : 'Uploading'}</Badge>
      </div>;
    }
    return <div className={rowStyles.viewport}>
      <div className={cn(rowStyles.line, styles.path)}>{config.rowContent ?? config.rowSummary}</div>
    </div>;
  }
  if (isProcessTreeItem(item)) {
    const processes = item.processes;
    const source = processes.find(node => node.is_alert_source);
    const malicious = processes.filter(node => node.verdict === 'malicious').length;
    const suspicious = processes.filter(node => node.verdict === 'suspicious').length;
    const verdicts = <>
      {malicious > 0 && <Badge variant="error">{malicious} malicious</Badge>}
      {suspicious > 0 && <Badge variant="warning">{suspicious} suspicious</Badge>}
    </>;
    if (row) return <div className={ui.line}>
      <div className={rowStyles.viewport}>
        <div className={cn(rowStyles.line, styles.path)}>{config.rowContent ?? config.rowSummary}</div>
      </div>
      {verdicts}
    </div>;
    return <div className={cn(ui.stack, full ? styles.fullTree : styles.compactTree,
      !processes.some(node => node.user_account) && styles.noUsers,
      !processes.some(node => node.started_at) && styles.noStarted,
      !processes.some(node => node.is_signed === false || node.file_writes || node.network_connections) && styles.noSignals)}>
      <div className={ui.flow}>
        {item.hostname && <strong className={styles.heading}>{item.hostname}</strong>}
        <span className={ui.muted}>{processes.length} {processes.length === 1 ? 'process' : 'processes'}</span>
        {source && <span className="min-w-0 text-caption"><span className="text-subtext-color">Alert source </span>{source.process_name}</span>}
        {verdicts}
      </div>
      {source && (source.user_account || source.is_signed === false || !!source.file_writes || !!source.network_connections) && (
        <div className={cn(styles.metadata, full && styles.narrowSignals)}>
          {source.user_account && <span>{source.user_account}</span>}
          {source.is_signed === false && <span>Unsigned image</span>}
          {!!source.file_writes && <span>{source.file_writes} {source.file_writes === 1 ? 'file write' : 'file writes'}</span>}
          {!!source.network_connections && <span>{source.network_connections} {source.network_connections === 1 ? 'connection' : 'connections'}</span>}
        </div>
      )}
      {config.children}
    </div>;
  }
  if (isRegistryChangeItem(item)) {
    const { registry_key: key, registry_value: name, user_account: account, old_data: before, new_data: after } = item;
    const operation = item.operation?.toUpperCase();
    const title = name ?? key ?? 'Registry change';
    const heading = <div className={row ? ui.line : ui.flow}>
      <strong title={title} className={row ? cn(ui.title, styles.changedValue) : styles.heading}>{title || '(default)'}</strong>
      {operation && <span title={operation} className={row ? styles.operation : ui.muted}>{operation}</span>}
      {row && name != null && key && <span className={styles.key} title={key}>{key}</span>}
      {!full && <RegistryDelta before={before} after={after} />}
    </div>;
    if (row) return heading;
    return <div className={ui.stack}>
      {heading}
      {name != null && key && <Value value={key} className={full ? styles.readout : cn(ui.mono, 'justify-self-start')} />}
      {full && (before != null || after != null || account) && <dl className={ui.facts}>
        {before != null && <div><dt>Previous data</dt><dd><span className={cn(styles.before, styles.readout)}>{before || '(empty)'}</span></dd></div>}
        {after != null && <div><dt>New data</dt><dd><span className={cn(styles.after, styles.readout)}>{after || '(empty)'}</span></dd></div>}
        {account && <div><dt>Account</dt><dd>{account}</dd></div>}
      </dl>}
      {!full && account && <dl className={styles.metadata}><div><dt>Account</dt><dd>{account}</dd></div></dl>}
    </div>;
  }
  if (isEmailItem(item)) {
    const subject = item.subject || '(No subject)';
    if (row) return <div className={ui.line}>
      <strong className={cn(ui.title, styles.mailSubject)} title={subject}>{subject}</strong>
      {item.sender && <span className={styles.correspondent} title={item.sender}>From {item.sender}</span>}
      {item.recipient && <span className={cn(styles.correspondent, item.sender && styles.recipient)} title={item.recipient}>To {item.recipient}</span>}
    </div>;
    return <div className={ui.stack}>
      <strong className={styles.heading}>{subject}</strong>
      {(item.sender || item.recipient || (full && item.message_id)) && <dl className={full ? ui.facts : ui.flow}>
        {item.sender && <div className={full ? undefined : styles.mailRoute}><dt>From</dt>
          <dd><Value value={item.sender} className={full ? styles.readout : ui.mono} /></dd></div>}
        {item.recipient && <div className={full ? undefined : styles.mailRoute}><dt>To</dt>
          <dd><Value value={item.recipient} className={full ? styles.readout : ui.mono} /></dd></div>}
        {full && item.message_id && <div className={styles.messageId}><dt>Message ID</dt><dd><Value value={item.message_id} className={styles.readout} /></dd></div>}
      </dl>}
    </div>;
  }
  if (isNoteItem(item)) {
    const text = item.description;
    const activity = item.activity_kind?.replaceAll('_', ' ').replace(/^./, initial => initial.toUpperCase());
    if (!text?.trim()) return <span className={ui.muted}>{activity || 'Empty note'}</span>;
    if (full) return <div className={ui.stack}>
      <MarkdownContent content={text} className={styles.preview} />
    </div>;
    return <div className={row ? ui.line : ui.stack}>
      <InlineMarkdown content={text.slice(0, 1500).replace(/\n+\s*[-*+]\s+/g, ' • ').replace(/\n+/g, ' ')} linkStyle={row ? 'plain' : 'badge'}
        className={cn(styles.preview, row ? 'block truncate' : 'line-clamp-3')} />
    </div>;
  }
  if (isAttachmentItem(item)) {
    const sizeText = item.file_size != null ? (full ? config.line2 : config.line1) : null;
    return <div className={cn(ui.stack, full ? styles.fullAttachment : styles.compactAttachment)}>
      <div className={ui.flow}>
        <strong className={styles.heading}>{config.title}</strong>
        {item.mime_type && <span className={ui.muted}>{item.mime_type}</span>}
        {sizeText && <span className={ui.muted}>{sizeText}</span>}
        {item.upload_status === 'UPLOADING' && <Badge className={ui.label} variant="neutral">Uploading</Badge>}
        {item.upload_status === 'FAILED' && <Badge variant="error">Upload failed</Badge>}
        {full && item.upload_status === 'COMPLETE' && <span className={ui.muted}>Upload complete</span>}
        {full && item.uploaded_by && item.uploaded_by !== item.created_by &&
          <span className={ui.muted}>Uploaded by {item.uploaded_by}</span>}
      </div>
      {full && item.file_hash && <Digest size={size} hash={item.file_hash} algorithm="SHA256" />}
      {full && item.url && <Address value={item.url} size={size} />}
      {config.children}
    </div>;
  }
  if (isLinkItem(item)) {
    if (!item.url) return <span className={ui.muted}>No address recorded</span>;
    const address = <Address value={item.url} size={size} />;
    const safe = toSafeHref(item.url);
    if (!full || !safe) return address;
    const parsed = new URL(safe);
    return <div className={ui.stack}>
      {address}
      <dl className={ui.facts}>
        <div><dt>Scheme</dt><dd>{parsed.protocol.slice(0, -1).toUpperCase()}</dd></div>
        {parsed.hostname && <div><dt>Host</dt><dd>{parsed.hostname}</dd></div>}
        {parsed.port && <div><dt>Port</dt><dd>{parsed.port}</dd></div>}
        {parsed.pathname && parsed.pathname !== '/' && <div><dt>{parsed.host ? 'Path' : 'Address'}</dt><dd>{parsed.pathname}</dd></div>}
      </dl>
    </div>;
  }
  if (isForensicArtifactItem(item)) {
    if (!item.hash && !item.url) return <span className={ui.muted}>{item.hash_type || 'No hash recorded'}</span>;
    return <div className={ui.stack}>
      {item.hash && <Digest hash={item.hash} algorithm={item.hash_type} size={size} />}
      {item.url && (!row || !item.hash) && <Address value={item.url} size={size} />}
    </div>;
  }
  if (isTTPItem(item)) {
    const title = item.title || item.technique;
    const reference = item.mitre_description && <InlineMarkdown className="line-clamp-2 text-caption font-caption text-subtext-color"
      linkStyle="plain" content={item.mitre_description.slice(0, 1000)} />;
    const heading = <div className={row ? ui.line : ui.flow}>
      {!item.mitre_id && !title && !item.tactic && <span className={ui.muted}>Unspecified technique</span>}
      {item.mitre_id && <span className={cn(ui.mono, ui.signal, 'shrink-0')}>{item.mitre_id}</span>}
      {title && <strong className={row ? ui.title : styles.heading} title={title}>{title}</strong>}
      {item.tactic && <span className={cn(ui.muted, row && (item.mitre_id || title) && styles.tactic)}>{item.tactic}</span>}
    </div>;
    if (row) return heading;
    return <div className={ui.stack}>
      {heading}
      {item.technique && item.technique !== title && <span className="text-caption text-subtext-color">{item.technique}</span>}
      {!full && reference}
      {full && item.mitre_description && <details className={styles.reference}>
        <summary><span>MITRE reference</span><span aria-hidden>{reference}</span></summary>
        <MarkdownContent content={item.mitre_description} className={styles.preview} linkStyle="inline" />
      </details>}
      {full && item.url && <Address value={item.url} size={size} />}
    </div>;
  }
  return <span className={ui.muted}>{config.rowSummary || timelineNoteExcerpt(item.description)}</span>;
}
