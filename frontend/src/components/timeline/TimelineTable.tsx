import { Fragment, useId, useRef, useState, type ReactNode } from 'react';
import { Copy, Eye, EyeOff, Flag, Highlighter, MessageSquare, MoreHorizontal, Pencil, Trash, ZoomIn, ZoomOut } from 'lucide-react';
import { Table } from '@tidemark-security/ux';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import { RelativeTime } from '@/components/data-display/RelativeTime';
import { TimelineRail, TimelineStatusIndicators, TimelineTypeIcon, timelineItemStatusClass } from '@/components/data-display/TimelineItemAppearance';
import { IconButton } from '@/components/buttons/IconButton';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { useToast } from '@/contexts/ToastContext';
import { isDeletedItem, type TimelineItem } from '@/types/timeline';
import { cn } from '@/utils/cn';
import { formatTimestampForPreference } from '@/utils/timezonePreference';
import { getTimelineItemSortValue } from '@/utils/timelineHelpers';
import { getTimelineItemIcon, getTimelineItemLabel } from '@/utils/timelineMapping';
import { getLinkedEntityCollapseKey, isLinkedEntityTimelineItem } from './linkedEntityCollapse';
import { TimelineItemRenderer, type TimelineItemRendererProps } from './TimelineItemRenderer';
import { getTimelineThread, timelineItemAuthor, type TimelineThreadContext, type TimelineThreadEntry } from './timelineDetail';
import { getTimelineItemPreview } from './timelineItemPreview';
import { TimelineThreadGuide } from './TimelineThreadGuide';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import styles from './TimelineTable.module.css';

type Actions = Pick<TimelineItemRendererProps, 'onReply' | 'onFlag' | 'onHighlight' | 'onEdit' | 'onEditLinkedTask' | 'onDelete' | 'onLinkedEntityCollapseChange'>;

const ROW_CONTROL_SELECTOR = [
  'a[href], button, input, select, textarea, label, summary',
  '[contenteditable]:not([contenteditable="false"]), [tabindex]',
  '[role="button"], [role="link"], [role="menuitem"], [role="tooltip"]',
].join(', ');

function RowTime({ item, sortBy }: { item: TimelineItem; sortBy: 'timestamp' | 'created_at' }) {
  const time = getTimelineItemSortValue(item, sortBy);
  const { timezonePreference } = useTimezonePreference();
  const [open, setOpen] = useState(false);
  const id = useId();
  const eventTime = isDeletedItem(item) ? item.original_timestamp : item.timestamp;
  const createdTime = isDeletedItem(item) ? item.original_created_at : item.created_at;
  const format = (value?: string | null) => {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime()) ? formatTimestampForPreference(date, timezonePreference) : 'Unavailable';
  };
  if (!time || !Number.isFinite(new Date(time).getTime())) return <span aria-label="Time unavailable">—</span>;

  return (
    <span className={styles.time}>
      <button
        type="button"
        aria-describedby={id}
        className="max-w-full text-left text-caption text-subtext-color focus-visible:outline focus-visible:outline-focus-border"
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
        onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
      >
        <RelativeTime value={time} />
      </button>
      <span id={id} role="tooltip" className={cn(styles.timeDetails, open && styles.timeOpen, 'rounded border border-neutral-border bg-default-background p-2 text-caption shadow-md')}>
        <span className="block">Event {format(eventTime)}</span>
        <span className="block">Created {format(createdTime)}</span>
      </span>
    </span>
  );
}

function Menu({ label, children, onReply, replyLabel }: {
  label: string;
  children: ReactNode;
  onReply?: () => void;
  replyLabel: string;
}) {
  const openingReply = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton size="small" variant="neutral-tertiary" icon={<MoreHorizontal />} aria-label={label} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} onCloseAutoFocus={event => {
        if (openingReply.current) event.preventDefault();
        openingReply.current = false;
      }}>
        {onReply && <DropdownMenu.DropdownItem label={replyLabel} icon={<MessageSquare />} onSelect={() => {
          openingReply.current = true;
          onReply();
        }} />}
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

function TimelineTableItem({
  entry, expanded, onToggle, context, sortBy, actions, primaryAnchor,
}: {
  entry: TimelineThreadEntry;
  expanded: boolean;
  onToggle: () => void;
  context: TimelineThreadContext;
  sortBy: 'timestamp' | 'created_at';
  actions: Actions;
  primaryAnchor: boolean;
}) {
  const { showToast } = useToast();
  const { item, source, reply, last } = entry;
  const { flagged, highlighted } = item;
  const statusClassName = timelineItemStatusClass(item);
  const detailsId = useId();
  const type = isDeletedItem(item) ? item.original_type : item.type || 'note';
  const label = getTimelineItemLabel(type);
  const typeLabel = source ? `Linked · ${label}` : label;
  const author = timelineItemAuthor(item);
  const Icon = getTimelineItemIcon(type);
  const { summary, note } = getTimelineItemPreview(item);
  const collapseKey = source ? null : getLinkedEntityCollapseKey(item);
  const collapsed = collapseKey ? Boolean(context.linkedEntityCollapseState[collapseKey]) : false;
  const linkedSource = collapseKey && Object.keys(item.source_timeline_items ?? {}).length > 0;
  const canMutate = Boolean(item.id && !source && !isDeletedItem(item) && item.created_by && !isLinkedEntityTimelineItem(item));
  const replyId = !source && !isLinkedEntityTimelineItem(item)
    ? isDeletedItem(item) ? item.parent_id : item.id && item.created_by ? item.id : null
    : null;
  const segment = reply ? last ? 'end' : 'reply' : last ? null : 'start';
  return (
    <>
      <Table.Row
        id={primaryAnchor && item.id ? `timeline-item-${item.id}` : undefined}
        aria-label={reply ? `${source ? 'Linked source item' : 'Reply'}, level 1` : undefined}
        className={cn('cursor-pointer hover:bg-neutral-100', reply && styles.replyRow, statusClassName)}
        onClick={event => {
          const { currentTarget: row, target } = event;
          if (event.defaultPrevented || !(target instanceof Element) || !row.contains(target)) return;
          const control = target.closest(ROW_CONTROL_SELECTOR);
          if (control && row.contains(control)) return;

          const selection = row.ownerDocument.getSelection();
          if (selection && !selection.isCollapsed && row.contains(selection.anchorNode)) return;
          onToggle();
        }}
      >
        <td className="relative p-0">
          <TimelineRail className={styles.mainRail} />
          {segment && <TimelineThreadGuide row segment={segment} />}
          <div className={cn(styles.type, reply && styles.replyType)}>
            <TimelineTypeIcon icon={<Icon />} reply={reply} parent={segment === 'start'} flagged={flagged} highlighted={highlighted} />
            <span className={styles.typeLabel} title={typeLabel}>{typeLabel}</span>
          </div>
        </td>
        <Table.Cell className="!h-auto min-h-10 !px-1"><RowTime item={item} sortBy={sortBy} /></Table.Cell>
        <Table.Cell className="!h-auto min-h-10 !px-2">
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-body-bold"><QueueSearchText>{summary}</QueueSearchText></span>
              <TimelineStatusIndicators flagged={flagged} highlighted={highlighted} />
            </span>
            {note && <span className="block truncate text-caption text-default-font" title={note}><QueueSearchText>{note}</QueueSearchText></span>}
            <span className={cn(styles.narrow, 'truncate text-caption text-subtext-color')}>{author}</span>
          </span>
        </Table.Cell>
        <Table.Cell data-timeline-wide className="!h-auto min-h-10 !px-2"><span className="truncate text-caption">{author}</span></Table.Cell>
        <Table.Cell className="!h-auto min-h-10 justify-end !gap-0 !px-0">
          {item.id && (
            <Menu label={`Actions for ${label}`} replyLabel={last ? 'Reply' : 'Reply on thread'}
              onReply={replyId && actions.onReply ? () => actions.onReply?.(replyId) : undefined}>
              {canMutate && actions.onFlag && (
                <DropdownMenu.DropdownItem icon={<Flag className={cn(flagged && appearance.flagMarker)} />}
                  label={flagged ? 'Unflag' : 'Flag'} onSelect={() => actions.onFlag?.(item.id!)} />
              )}
              {canMutate && actions.onHighlight && (
                <DropdownMenu.DropdownItem icon={<Highlighter className={cn(highlighted && appearance.highlightMarker)} />}
                  label={highlighted ? 'Remove highlight' : 'Highlight'} onSelect={() => actions.onHighlight?.(item.id!)} />
              )}
              {canMutate && actions.onEdit && (
                <DropdownMenu.DropdownItem icon={<Pencil />} label="Edit" onSelect={() => actions.onEdit?.(item.id!)} />
              )}
              {linkedSource && actions.onLinkedEntityCollapseChange && (
                <DropdownMenu.DropdownItem icon={collapsed ? <Eye /> : <EyeOff />}
                  label={collapsed ? 'Show linked timeline' : 'Hide linked timeline'}
                  onSelect={() => actions.onLinkedEntityCollapseChange?.(collapseKey, !collapsed)} />
              )}
              <DropdownMenu.DropdownItem icon={<Copy />} label="Copy item ID" onSelect={() => {
                void (navigator.clipboard?.writeText(item.id!) ?? Promise.reject()).then(
                  () => showToast('Copied item ID', item.id!, 'success'),
                  () => showToast('Copy failed', item.id!, 'error'),
                );
              }} />
              {canMutate && actions.onDelete && <>
                <DropdownMenu.DropdownDivider />
                <DropdownMenu.DropdownItem icon={<Trash />} label="Delete" onSelect={() => actions.onDelete?.(item.id!)} />
              </>}
            </Menu>
          )}
          <IconButton
            size="small"
            variant="neutral-tertiary"
            icon={expanded ? <ZoomOut /> : <ZoomIn />}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label} details`}
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            onClick={onToggle}
          />
        </Table.Cell>
      </Table.Row>
      {expanded && (
        <Table.Row id={detailsId}>
          <td colSpan={5} className={cn('relative bg-neutral-100/40 p-2 pl-12', statusClassName)}>
            <TimelineRail className={styles.mainRail} />
            {!last && <TimelineThreadGuide row segment="continuation" />}
            <TimelineItemRenderer
              item={item}
              index={0}
              total={1}
              entityId={entry.sourceOwner?.entityId ?? context.entityId}
              entityType={entry.sourceOwner?.entityType ?? context.entityType}
              sortBy={sortBy}
              variant="full"
              bodyOnly
              hideReplies
              replyOnThread={!last}
              onReply={replyId ? actions.onReply : undefined}
              onFlag={canMutate ? actions.onFlag : undefined}
              onHighlight={canMutate ? actions.onHighlight : undefined}
              onEdit={canMutate ? actions.onEdit : undefined}
              onDelete={canMutate ? actions.onDelete : undefined}
              onEditLinkedTask={source ? undefined : actions.onEditLinkedTask}
            />
          </td>
        </Table.Row>
      )}
    </>
  );
}

export function TimelineTable({ items, context, sortBy, actions, replyEditor }: {
  replyEditor?: TimelineItemRendererProps['replyEditor'];
  items: TimelineItem[];
  context: TimelineThreadContext;
  sortBy: 'timestamp' | 'created_at';
  actions: Actions;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const seen = new Set<string>();
  const rows = items.flatMap((root, threadIndex) =>
    getTimelineThread(root, context).map((entry, replyIndex) => ({
      entry,
      rootId: root.id,
      key: `${root.id ?? threadIndex}:${entry.source ? 'source' : 'item'}:${entry.item.id ?? replyIndex}`,
    })),
  );
  if (expanded && !rows.some(row => row.key === expanded)) setExpanded(null);

  return (
    <div className={cn(styles.container, 'w-full min-w-0')}>
      <Table aria-label="Timeline items" className={styles.table} header={
        <Table.HeaderRow>
          <Table.HeaderCell scope="col" className="!pl-9">Type</Table.HeaderCell>
          <Table.HeaderCell scope="col" className="!px-2">Time</Table.HeaderCell>
          <Table.HeaderCell scope="col" className="!px-2">Summary</Table.HeaderCell>
          <Table.HeaderCell scope="col" data-timeline-wide className="!px-2">Author</Table.HeaderCell>
          <Table.HeaderCell scope="col" className="justify-end !px-1">Actions</Table.HeaderCell>
        </Table.HeaderRow>
      }>
        {rows.map(({ entry, key, rootId }) => {
          const id = entry.item.id;
          const primaryAnchor = !entry.source && Boolean(id) && !seen.has(id!);
          if (primaryAnchor) seen.add(id!);
          return (
            <Fragment key={key}>
              <TimelineTableItem
                context={context}
                entry={entry}
                expanded={expanded === key}
                onToggle={() => setExpanded(current => current === key ? null : key)}
                sortBy={sortBy}
                actions={actions}
                primaryAnchor={primaryAnchor}
              />
              {entry.last && replyEditor && replyEditor.parentId === rootId && (
                <Table.Row>
                  <td colSpan={5} className="relative py-0 pl-12 pr-2">
                    <TimelineRail className={styles.mainRail} />
                    {replyEditor.content}
                  </td>
                </Table.Row>
              )}
            </Fragment>
          );
        })}
      </Table>
    </div>
  );
}
