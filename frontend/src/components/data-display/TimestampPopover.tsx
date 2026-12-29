import { useId } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, Clock3, Copy } from 'lucide-react';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import { cn } from '@/utils/cn';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { formatRelativeTime } from '@/utils/dateFormatters';
import { useFormattedTimestamp } from './CopyableTimestamp';
import styles from './TimestampPopover.module.css';

// Share formatters across the timeline. Let the browser choose month order,
// digits and the hour cycle, with both parts in the user's selected zone.
function createFormatters(timeZone?: string) {
  return {
    date: new Intl.DateTimeFormat(undefined, { timeZone, month: 'short', day: 'numeric' }),
    dateWithYear: new Intl.DateTimeFormat(undefined, { timeZone, year: 'numeric', month: 'short', day: 'numeric' }),
    time: new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit' }),
  };
}

const formatters = { local: createFormatters(), utc: createFormatters('UTC') };

export function TimestampLabel({ value, id, showYear }: { value: string | null; id?: string; showYear?: boolean }) {
  const { timezonePreference } = useTimezonePreference();
  const stamp = value ? new Date(value) : null;
  if (!stamp || Number.isNaN(stamp.getTime())) return <span id={id}>—</span>;
  const { date, dateWithYear, time } = formatters[timezonePreference];
  return (
    <time id={id} dateTime={stamp.toISOString()} dir="auto" className="inline-flex items-end gap-x-1 whitespace-nowrap">
      <span data-date>{(showYear ? dateWithYear : date).format(stamp)}</span>
      {' '}
      <span data-time>{time.format(stamp)}</span>
    </time>
  );
}

interface TimestampField {
  label: string;
  value?: string | null;
  relative?: boolean;
}

interface TimestampMetadataProps {
  author?: string;
  timestamps: TimestampField[];
  itemId?: string | null;
}

interface TimestampPopoverProps extends TimestampMetadataProps {
  value: string | null;
  label: string;
  className?: string;
  showYear?: boolean;
}

function TimestampRow({ label, value, relative }: TimestampField) {
  const { displayTime, relativeTime } = useFormattedTimestamp(value);
  if (!displayTime) return null;
  return <MetadataRow label={label} value={displayTime} relative={relative ? relativeTime : undefined} />;
}

function MetadataRow({ label, value, relative }: { label: string; value: string; relative?: string }) {
  const { handleCopy, copied, feedback } = useCopyFeedback(value);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={`Copy ${label === 'Item ID' ? 'item ID' : label.toLowerCase() + ' timestamp'} ${value}`}
      className={styles.field}
      onClick={handleCopy}
    >
      <span className="text-subtext-color">{label}:</span>
      <span dir="ltr" className="font-mono [overflow-wrap:anywhere]"><QueueSearchText>{value}</QueueSearchText></span>
      <Icon aria-hidden className="self-start justify-self-end text-body text-subtext-color" />
      {relative && <span className={cn(styles.support, 'text-subtext-color')}>{relative}</span>}
      <span role="status" className={feedback && !copied ? styles.support : 'sr-only'}>{feedback}</span>
    </button>
  );
}

export function TimestampMetadata({ author, timestamps, itemId, heading }: TimestampMetadataProps & { heading?: string }) {
  return (
    <div className={styles.metadata}>
      {(author || heading) && (
        <div className="mx-2 mb-1 flex flex-wrap items-baseline justify-between gap-x-2 border-b border-neutral-border pb-2 pt-1">
          {heading && <span className="text-caption-bold font-caption-bold uppercase text-subtext-color">{heading}</span>}
          {author && <strong className="[overflow-wrap:anywhere]">{author}</strong>}
        </div>
      )}
      {timestamps.map(field => <TimestampRow key={field.label} {...field} />)}
      {itemId && <MetadataRow label="Item ID" value={itemId} />}
    </div>
  );
}

export function TimestampPopover({ value, label, className, showYear, ...metadata }: TimestampPopoverProps) {
  const labelId = useId();
  const action = `Show ${label}`;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-mono text-caption tabular-nums text-subtext-color hover:text-default-font hover:underline', className)}
          aria-label={action}
          aria-describedby={labelId}
          title={value ? `${formatRelativeTime(value)} · ${action}` : action}
        >
          <Clock3 size={13} aria-hidden />
          <TimestampLabel value={value} id={labelId} showYear={showYear} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end" sideOffset={6} collisionPadding={8} aria-label={label.charAt(0).toUpperCase() + label.slice(1)}
          className={cn(styles.panel, 'z-[var(--z-popover)]')}
        >
          <TimestampMetadata {...metadata} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
