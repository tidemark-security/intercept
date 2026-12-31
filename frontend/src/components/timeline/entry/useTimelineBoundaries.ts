import { useEffect, useMemo, useState } from 'react';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import type { TimelineItem } from '@/types/timeline';
import { getTimelineItemSortValue } from '@/utils/timelineHelpers';

const dayMs = 86_400_000;
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });

// Project calendar dates onto UTC midnights so even a 23- or 25-hour day counts as one.
function calendarDay(date: Date, utc: boolean) {
  return utc
    ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    : Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

function period(value: string | null, today: number, utc: boolean) {
  const day = value ? calendarDay(new Date(value), utc) : NaN;
  if (!Number.isFinite(day)) return 'Undated';
  const delta = (day - today) / dayMs;
  if (Math.abs(delta) >= 7) return month.format(day);
  const label = relative.format(delta, 'day');
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

export function useTimelineBoundaries(threads: { root: TimelineItem }[], sortBy?: 'timestamp' | 'created_at') {
  const { timezonePreference } = useTimezonePreference();
  const utc = timezonePreference === 'utc';
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const next = new Date();
    if (utc) next.setUTCHours(24, 0, 0, 0);
    else next.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(() => setNow(Date.now()), next.getTime() - Date.now());
    return () => window.clearTimeout(timer);
  }, [now, utc]);

  return useMemo(() => {
    const boundaries = new Map<number, string>();
    const today = calendarDay(new Date(now), utc);
    let previous: string | undefined;
    threads.forEach(({ root }, index) => {
      const label = period(getTimelineItemSortValue(root, sortBy), today, utc);
      if (label !== previous) boundaries.set(index, label);
      previous = label;
    });
    if (boundaries.size === 1) boundaries.clear();
    return boundaries;
  }, [threads, sortBy, now, utc]);
}
