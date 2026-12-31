import { filtersToURLParams } from "@/hooks/useURLFilters";
import type { FilterState } from "@/types/filters";
import type { SavedFilterQueue } from "@/types/generated/models/SavedFilterQueue";
import type { SavedFilterRead } from "@/types/generated/models/SavedFilterRead";
import type { SavedFilterSnapshot } from "@/types/generated/models/SavedFilterSnapshot";
import { ALERT_STATUS_OPTIONS, CASE_STATUS_OPTIONS, TASK_STATUS_OPTIONS } from "@/utils/statusLabels";

export const savedFilterQueues = [
  { queue: "alerts", label: "Alerts" },
  { queue: "cases", label: "Cases" },
  { queue: "tasks", label: "Tasks" },
] as const satisfies ReadonlyArray<{ queue: SavedFilterQueue; label: string }>;

const queueStatusOptions = {
  alerts: ALERT_STATUS_OPTIONS,
  cases: CASE_STATUS_OPTIONS,
  tasks: TASK_STATUS_OPTIONS,
};

export function savedFilterToState(snapshot: SavedFilterSnapshot, allStatuses: string[]): FilterState {
  return {
    search: snapshot.search ?? "",
    status: (snapshot.status?.length ? snapshot.status : allStatuses) as FilterState["status"],
    assignee: snapshot.assignee ?? null,
    priority: snapshot.priority ?? null,
    includeTags: snapshot.include_tags ?? null,
    excludeTags: snapshot.exclude_tags ?? null,
    dateRange: snapshot.date_range
      ? { ...snapshot.date_range, preset: snapshot.date_range.preset ?? undefined }
      : null,
    sortBy: snapshot.sort_by ?? null,
    sortOrder: snapshot.sort_order ?? null,
  };
}

export function savedFilterHref(filter: SavedFilterRead) {
  const statuses = queueStatusOptions[filter.queue].map(({ value }) => value);
  const params = filtersToURLParams(savedFilterToState(filter.filters, statuses));
  if (filter.navigation_icon) params.set("saved_filter", filter.id);
  return `/${filter.queue}?${params}`;
}
