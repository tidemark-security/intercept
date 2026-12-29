import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { TimestampLabel } from '@/components/data-display/TimestampPopover';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import { isAIAgentItem, isAIAgentSessionItem, isDeletedItem, type TimelineItem } from '@/types/timeline';
import { getTimelineItemSortValue } from '@/utils/timelineHelpers';
import { getTimelineItemLabel } from '@/utils/timelineMapping';
import { createTimelineCard } from '../TimelineCardFactory';
import { getNoteActivity } from '../timelineItemMetadata';
import { timelineNoteExcerpt } from '../timelineDetail';
import styles from './TimelineNavigator.module.css';

interface Props {
  items: TimelineItem[];
  list: RefObject<HTMLOListElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  sortBy?: 'timestamp' | 'created_at';
}

function label(item: TimelineItem) {
  return isDeletedItem(item) ? 'Deleted item' : getNoteActivity(item)?.label ?? getTimelineItemLabel(item.type || 'note');
}

// Only build a summary for the inspected item. Never mount another interactive card.
function summary(item: TimelineItem) {
  if (isDeletedItem(item)) return item.deleted_by;
  if (isAIAgentItem(item)) return item.command_line || item.file_path || item.endpoint || item.tool_name || item.agent_name;
  if (isAIAgentSessionItem(item)) return item.session.agent || item.session.harness;
  if (item.type === 'note') return timelineNoteExcerpt(item.description);
  return createTimelineCard(item, { variant: 'row' }).rowSummary || timelineNoteExcerpt(item.description);
}

export function TimelineNavigator({ items, list, scrollRef, sortBy }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const targets = useRef<HTMLElement[]>([]);
  const [accents, setAccents] = useState<(string | undefined)[]>([]);
  const [active, setActive] = useState(0);
  const [peek, setPeek] = useState<{ index: number; y: number }>();
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const viewport = scrollRef.current;
    const entries = list.current;
    if (!viewport || !entries) return;
    // Use rendered order, including linked items that can share IDs with other threads.
    const cards = Array.from(entries.querySelectorAll<HTMLElement>('[data-link-scope] > [data-timeline-surface] > [data-timeline-card]'));
    targets.current = cards;
    setAccents(cards.map(card => card.dataset.accent));
    setPeek(undefined);
    const sync = () => {
      const top = viewport.getBoundingClientRect().top + 1;
      let lo = 0, hi = cards.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cards[mid].getBoundingClientRect().bottom <= top) lo = mid + 1;
        else hi = mid;
      }
      // Several final entries can share the same clamped scroll position.
      const atEnd = viewport.scrollHeight - viewport.scrollTop <= viewport.clientHeight + 1;
      setActive(previous => {
        if (!atEnd) return lo;
        return previous >= lo && previous < items.length ? previous : items.length - 1;
      });
    };
    const measure = () => {
      setOverflow(viewport.clientHeight > 0 && entries.offsetHeight > viewport.clientHeight);
      sync();
    };
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(viewport);
    resize?.observe(entries);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('scroll', sync);
      resize?.disconnect();
    };
  }, [items, list, scrollRef]);

  useLayoutEffect(() => {
    const rail = track.current;
    const tick = rail?.children[active] as HTMLElement | undefined;
    if (!rail || !tick) return;
    if (tick.offsetTop < rail.scrollTop || tick.offsetTop + tick.offsetHeight > rail.scrollTop + rail.clientHeight) {
      rail.scrollTop = tick.offsetTop - rail.clientHeight / 2;
    }
  }, [active, overflow]);

  if (!overflow) return null;

  function jump(index: number) {
    const viewport = scrollRef.current;
    const card = targets.current[index];
    if (!viewport || !card) return;
    viewport.scrollTop += card.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    setActive(index);
  }

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const rail = event.currentTarget;
    const y = event.clientY - rail.getBoundingClientRect().top;
    const index = Math.max(0, Math.min(items.length - 1, Math.floor((rail.scrollTop + y) / rail.scrollHeight * items.length)));
    const center = rail.offsetTop + (index + 0.5) * rail.scrollHeight / items.length - rail.scrollTop;
    setPeek(previous => previous?.index === index && previous.y === center ? previous : { index, y: center });
    if (rail.hasPointerCapture(event.pointerId)) jump(index);
  }

  const current = items[active] ?? items[0];
  const preview = peek && items[peek.index];
  return <div className={styles.navigator} data-item-navigator>
    <div className={styles.track} ref={track} role="slider" tabIndex={0} aria-label="Navigate timeline items"
      aria-orientation="vertical" aria-valuemin={1} aria-valuemax={items.length} aria-valuenow={active + 1}
      aria-valuetext={`${active + 1} of ${items.length}, ${label(current)}`}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        inspect(event);
      }}
      onPointerMove={inspect} onPointerLeave={() => setPeek(undefined)}
      onPointerCancel={() => setPeek(undefined)}
      onScroll={() => setPeek(undefined)} onBlur={() => setPeek(undefined)}
      onKeyDown={event => {
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
          : event.key === 'ArrowUp' ? active - 1 : event.key === 'ArrowDown' ? active + 1 : null;
        if (index === null) return;
        event.preventDefault();
        setPeek(undefined);
        jump(index);
      }}>
      {items.map((item, index) => {
        const distance = peek && Math.abs(peek.index - index);
        return <span key={index} aria-hidden="true" data-current={index === active || undefined}
          data-distance={distance !== undefined && distance <= 3 ? distance : undefined}
          data-accent={item.flagged ? 'flagged' : item.highlighted ? 'highlighted' : accents[index]}
          className={item.flagged ? appearance.flagMarker : item.highlighted ? appearance.highlightMarker : undefined} />;
      })}
    </div>
    {peek && preview && <div className={styles.preview} style={{ top: `clamp(3rem, ${peek.y}px, 100% - 3rem)` }}>
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate text-body-bold font-body-bold">{label(preview)}</strong>
        <TimestampLabel value={getTimelineItemSortValue(preview, sortBy)} />
      </div>
      <div className="line-clamp-2 break-words text-subtext-color">{summary(preview)}</div>
    </div>}
  </div>;
}
