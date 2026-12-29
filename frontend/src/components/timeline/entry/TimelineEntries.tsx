import { Fragment, memo, useMemo, useRef, type RefObject } from 'react';
import { Copy, Eye, EyeOff, Pencil, RefreshCw, Trash } from 'lucide-react';
import { DropdownMenu } from '@/components/overlays/DropdownMenu';
import { timelineItemStatusClass } from '@/components/data-display/TimelineItemAppearance';
import { useToast } from '@/contexts/ToastContext';
import { useEnqueueItemEnrichment } from '@/hooks/useEnqueueItemEnrichment';
import { isDeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { getLinkedEntityCollapseKey, isLinkedEntityTimelineItem } from '../linkedEntityCollapse';
import { getTimelineThread, type TimelineDetail, type TimelineThreadEntry } from '../timelineDetail';
import { getLinkedTaskData } from '../timelineItemMetadata';
import { isTimelineItemEnrichable, isTimelineItemEnrichmentActive, isTimelineItemEnrichmentFailed } from '../timelineUtils';
import { TimelineEntryMenu } from '../TimelineEntryMenu';
import type { TimelineItemRendererProps } from '../TimelineItemRenderer';
import { TimelineThreadGuide } from '../TimelineThreadGuide';
import { TimelineEntryCard } from './TimelineEntryCard';
import { TimelineNavigator } from './TimelineNavigator';
import { useTimelineBoundaries } from './useTimelineBoundaries';
import { useVisibleTimelineLinks } from './useVisibleTimelineLinks';
import styles from './TimelineEntries.module.css';

type Props = Pick<TimelineItemRendererProps, 'entityId' | 'sortBy' | 'onReply' | 'replyEditor' | 'onEdit' |
  'onEditLinkedTask' | 'onDelete' | 'onFlag' | 'onHighlight' | 'onLinkedEntityCollapseChange'> & {
  entityType: 'alert' | 'case' | 'task';
  items: TimelineItem[];
  scrollRef?: RefObject<HTMLDivElement | null>;
  detail: TimelineDetail;
  matchesItem?: (item: TimelineItem) => boolean;
  linkedEntityCollapseState: Record<string, boolean>;
  editable: boolean;
};

function editableId(item: TimelineItem) {
  return item.created_by && !isDeletedItem(item) && !isLinkedEntityTimelineItem(item) ? item.id : undefined;
}

const Entry = memo(function Entry({ entry, timeline, seen }: { entry: TimelineThreadEntry; timeline: Props; seen: boolean }) {
  const { item, source, sourceOwner, reply, last } = entry;
  const { entityType, entityId, detail, sortBy, onFlag, onHighlight, onReply, onEdit, onEditLinkedTask, onDelete,
    onLinkedEntityCollapseChange, linkedEntityCollapseState } = timeline;
  const { showToast } = useToast();
  const enqueue = useEnqueueItemEnrichment(entityType, entityId);
  const id = item.id;
  const mutable = !source && timeline.editable ? editableId(item) : undefined;
  const replyId = timeline.editable && !source && reply && isDeletedItem(item) ? item.parent_id : mutable;
  const task = timeline.editable && !source && onEditLinkedTask && getLinkedTaskData(item);
  const edit = task && task.id && onEditLinkedTask ? () => onEditLinkedTask(task)
    : mutable && onEdit ? () => onEdit(mutable) : undefined;
  const linkedKey = !source && isLinkedEntityTimelineItem(item) && Object.keys(item.source_timeline_items ?? {}).length
    ? getLinkedEntityCollapseKey(item) : null;
  const collapsed = linkedKey && linkedEntityCollapseState[linkedKey];
  const linkedLabel = collapsed ? 'Show linked timeline' : 'Hide linked timeline';
  const toggleLinked = linkedKey && onLinkedEntityCollapseChange
    ? () => onLinkedEntityCollapseChange(linkedKey, !collapsed) : undefined;
  const refresh = timeline.editable && !source && entityId != null && isTimelineItemEnrichable(item);
  const owner = sourceOwner ?? { entityType, entityId };
  const scope = sourceOwner ? `.source.${sourceOwner.entityType}.${sourceOwner.entityId}` : '';
  const storageKey = id ? `intercept.timeline-item-detail.${entityType}.${entityId}${scope}.${id}` : null;
  const menu = id && <TimelineEntryMenu label={`Actions for ${getTimelineItemLabel(item.type || 'note')}`}
    replyLabel={last ? 'Reply' : 'Reply on thread'} onReply={replyId && onReply ? () => onReply(replyId) : undefined}>
    {edit && <DropdownMenu.DropdownItem icon={<Pencil />} label="Edit" onSelect={edit} />}
    {toggleLinked && <DropdownMenu.DropdownItem icon={collapsed ? <Eye /> : <EyeOff />} label={linkedLabel} onSelect={toggleLinked} />}
    {refresh && <DropdownMenu.DropdownItem icon={<RefreshCw />}
      label={isTimelineItemEnrichmentFailed(item) ? 'Retry enrichment' : 'Refresh enrichment'}
      disabled={isTimelineItemEnrichmentActive(item) || enqueue.isPending} onSelect={() => enqueue.mutate({ itemId: id })} />}
    <DropdownMenu.DropdownItem icon={<Copy />} label="Copy item ID" onSelect={() => {
      void (navigator.clipboard?.writeText(id) ?? Promise.reject()).then(
        () => showToast('Copied item ID', id, 'success'), () => showToast('Copy failed', id, 'error'));
    }} />
    {mutable && onDelete && <>
      <DropdownMenu.DropdownDivider />
      <DropdownMenu.DropdownItem icon={<Trash />} label="Delete" onSelect={() => onDelete(mutable)} />
    </>}
  </TimelineEntryMenu>;

  return <div data-timeline-surface className={timelineItemStatusClass(item)}>
    <TimelineEntryCard item={item} size={detail} {...owner} sortBy={sortBy} linkedSource={source}
      threadRole={reply ? 'reply' : !last ? 'parent' : undefined}
      resolveLinkTemplates={seen} storageKey={storageKey} menu={menu}
      linkedControl={toggleLinked && <button type="button" className="text-caption text-subtext-color hover:underline"
        aria-expanded={!collapsed} onClick={toggleLinked}>{linkedLabel}</button>}
      onFlag={mutable && onFlag ? () => onFlag(mutable) : undefined}
      onHighlight={mutable && onHighlight ? () => onHighlight(mutable) : undefined} />
  </div>;
});

export function TimelineEntries(props: Props) {
  const { items, detail, matchesItem, entityId, entityType, linkedEntityCollapseState, replyEditor } = props;
  const list = useRef<HTMLOListElement>(null);
  const threads = useMemo(() => {
    const anchors = new Set<string>();
    return items.flatMap((root, index) => {
      const key = root.id || String(index);
      let thread = getTimelineThread(root, { entityId, entityType, linkedEntityCollapseState });
      if (matchesItem) {
        // Keep a matching reply's parent for context without bringing along unrelated siblings.
        const replies = thread.slice(1).filter(entry => matchesItem(entry.item));
        if (!matchesItem(root) && !replies.length) return [];
        thread = [thread[0], ...replies];
      }
      const entries = thread.map((original, i) => {
        const entry = { ...original, last: i === thread.length - 1 };
        const id = entry.item.id;
        const anchor = !entry.source && id && !anchors.has(id) ? `timeline-item-${id}` : undefined;
        if (anchor && id) anchors.add(id);
        const scope = `${key}:${entry.source ? 'source' : 'item'}:${id || i}`;
        return { entry, anchor, scope };
      });
      return [{ key, root, entries }];
    });
  }, [items, matchesItem, entityId, entityType, linkedEntityCollapseState]);
  const seen = useVisibleTimelineLinks(list, threads);
  const visible = useMemo(() => threads.flatMap(thread => thread.entries.map(({ entry }) => entry.item)), [threads]);
  const boundaries = useTimelineBoundaries(threads, props.sortBy);

  if (!threads.length) return <p role="status" className="w-full pt-4 text-center text-body text-subtext-color">
    No timeline items match the selected filter
  </p>;

  const content = <ol aria-label="Timeline items" ref={list} className={styles.list} data-detail={detail}>
    {threads.map(({ root, key, entries }, index) => {
      const boundary = boundaries.get(index);
      return <Fragment key={key}>
        {boundary && <li role="presentation" className={styles.boundary}>
          <span role="separator" aria-label={boundary}>{boundary}</span>
        </li>}
        <li className={styles.cluster} id={entries[0].anchor}>
          <div className={styles.thread}>
            {entries.map(({ entry, anchor, scope }) => <div key={scope}
              id={entry.reply ? anchor : undefined} data-link-scope={scope}
              className={entry.reply ? styles.reply : styles.root}
              role={entry.reply ? 'group' : undefined}
              aria-label={entry.reply ? `${entry.source ? 'Linked source item' : 'Reply'}, level 1` : undefined}>
              {entry.reply && <TimelineThreadGuide segment={entry.last ? 'end' : 'reply'} />}
              <Entry entry={entry} timeline={props} seen={seen.has(scope)} />
            </div>)}
            {props.editable && replyEditor && root.id === replyEditor.parentId && <div className={styles.editor}>{replyEditor.content}</div>}
          </div>
        </li>
      </Fragment>;
    })}
  </ol>;

  return <>
    {props.scrollRef && visible.length > 1 && <TimelineNavigator
      items={visible} list={list} scrollRef={props.scrollRef} sortBy={props.sortBy} />}
    {content}
  </>;
}
