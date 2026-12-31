import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import styles from './ItemNavigator.module.css';

interface ItemNavigatorProps<T> {
  items: readonly T[];
  list: RefObject<HTMLElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  targetSelector: string;
  ariaLabel: string;
  selectedIndex?: number;
  onJump?: (viewport: HTMLElement, target: HTMLElement) => void;
  onSelectIndex?: (index: number) => void;
  getLabel: (item: T) => string;
  getMarker: (item: T, index: number) => { accent?: string; className?: string };
  renderPreview: (item: T, index: number) => ReactNode;
}

/** One tick per rendered target, in display order. Position against the scroll viewport's parent. */
export function ItemNavigator<T>({
  items, list, scrollRef, targetSelector, ariaLabel, selectedIndex, onJump, onSelectIndex, getLabel, getMarker, renderPreview,
}: ItemNavigatorProps<T>) {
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
    const cards = Array.from(entries.querySelectorAll<HTMLElement>(targetSelector));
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
  }, [items, list, scrollRef, targetSelector]);

  useLayoutEffect(() => {
    const rail = track.current;
    const tick = rail?.children[active] as HTMLElement | undefined;
    if (!rail || !tick) return;
    if (tick.offsetTop < rail.scrollTop || tick.offsetTop + tick.offsetHeight > rail.scrollTop + rail.clientHeight) {
      rail.scrollTop = tick.offsetTop - rail.clientHeight / 2;
    }
  }, [active, overflow]);

  if (!overflow) return null;

  function jump(index: number, select = true) {
    const viewport = scrollRef.current;
    const card = targets.current[index];
    if (!viewport || !card) return;
    // A floating pane can be scaled while it moves to the front.
    const bounds = viewport.getBoundingClientRect();
    const scale = bounds.height / viewport.offsetHeight || 1;
    viewport.scrollTop += (card.getBoundingClientRect().top - bounds.top) / scale;
    onJump?.(viewport, card);
    setActive(index);
    if (select) onSelectIndex?.(index);
  }

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const rail = event.currentTarget;
    const bounds = rail.getBoundingClientRect();
    const y = (event.clientY - bounds.top) * rail.offsetHeight / bounds.height;
    const index = Math.max(0, Math.min(items.length - 1, Math.floor((rail.scrollTop + y) / rail.scrollHeight * items.length)));
    // Scrub without opening every detail pane crossed during a drag.
    if (event.type === 'pointerup') {
      if (rail.hasPointerCapture(event.pointerId)) onSelectIndex?.(index);
      setPeek(undefined);
      return;
    }
    const center = rail.offsetTop + (index + 0.5) * rail.scrollHeight / items.length - rail.scrollTop;
    setPeek(previous => previous?.index === index && previous.y === center ? previous : { index, y: center });
    if (rail.hasPointerCapture(event.pointerId)) jump(index, false);
  }

  const current = items[active] ?? items[0];
  const preview = peek && items[peek.index];
  const Preview = onSelectIndex ? 'button' : 'div';
  return <div className={styles.navigator} data-item-navigator onPointerLeave={() => setPeek(undefined)}>
    <div className={styles.track} ref={track} role="slider" tabIndex={0} aria-label={ariaLabel}
      aria-orientation="vertical" aria-valuemin={1} aria-valuemax={items.length} aria-valuenow={active + 1}
      aria-valuetext={`${active + 1} of ${items.length}, ${getLabel(current)}`}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        inspect(event);
      }}
      onPointerMove={inspect}
      onPointerUp={onSelectIndex ? inspect : undefined}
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
        const marker = getMarker(item, index);
        const distance = peek && Math.abs(peek.index - index);
        return <span key={index} aria-hidden="true" data-current={index === active || undefined}
          data-distance={distance !== undefined && distance <= 3 ? distance : undefined}
          data-selected={index === selectedIndex || undefined}
          data-accent={marker.accent ?? accents[index]} className={marker.className} />;
      })}
    </div>
    {peek && preview && <Preview
      {...(onSelectIndex ? {
        type: 'button' as const,
        tabIndex: -1,
        onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
        onClick: () => {
          jump(peek.index);
          setPeek(undefined);
        },
      } : { 'aria-hidden': true })}
      className={styles.preview} style={{ top: `clamp(3rem, ${peek.y}px, 100% - 3rem)` }}>
      {renderPreview(preview, peek.index)}
    </Preview>}
  </div>;
}
