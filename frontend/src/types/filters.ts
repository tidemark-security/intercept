/**
 * Type definitions for alert and case filtering
 */

import type { AlertStatus } from './generated/models/AlertStatus';
import type { CaseStatus } from './generated/models/CaseStatus';
import type { TaskStatus } from './generated/models/TaskStatus';
import type { Priority } from './generated/models/Priority';

export type SortOrder = 'asc' | 'desc';

export interface SortState {
  sortBy?: string | null;
  sortOrder?: SortOrder | null;
}

/** A fixed UTC date range or a rolling range evaluated at request time. */
export interface DateRange {
  /** ISO 8601 timestamp, rolling expression such as -7d or now, or empty when omitted. */
  start: string;
  /** ISO 8601 timestamp, rolling expression such as -3d or now, or empty when omitted. */
  end: string;
  /** Rolling preset expression or "custom" for explicitly entered bounds. */
  preset?: string;
}

/**
 * Alert list filter state
 * Used to control entity list filters and alert API requests
 */
export interface FilterState extends SortState {
  /** Search query for alert description/source */
  search: string;
  /**
   * Array of selected assignee usernames for multi-select filtering, or null for no filter
   * Supports selecting multiple assignees simultaneously (e.g., ['admin', 'analyst'])
   * Empty array is treated as null (no filter applied)
   */
  assignee: string[] | null;
  /**
   * Array of selected alert statuses for multi-select filtering, or null for no filter
   * Supports selecting multiple statuses simultaneously (e.g., ['new', 'in_progress'])
   * Empty array is treated as null (no filter applied)
   */
  status: AlertStatus[] | null;
  priority?: Priority[] | null;
  /** Tags alerts must include. Empty array is treated as null. */
  includeTags?: string[] | null;
  /** Tags alerts must exclude. Empty array is treated as null. */
  excludeTags?: string[] | null;
  /** 
   * Selected date range, or null for "All time" (no date filtering)
   * When null, the backend will return all alerts regardless of date
   */
  dateRange: DateRange | null;
}

/**
 * Case list filter state
 * Used to control filter components and filter cases API requests
 */
export interface CaseFilterState extends SortState {
  /** Search query for case title/description */
  search: string;
  /**
   * Array of selected assignee usernames for multi-select filtering, or null for no filter
   * Supports selecting multiple assignees simultaneously (e.g., ['admin', 'analyst'])
   * Empty array is treated as null (no filter applied)
   */
  assignee: string[] | null;
  /**
   * Array of selected case statuses for multi-select filtering, or null for no filter
   * Supports selecting multiple statuses simultaneously (e.g., ['new', 'in_progress'])
   * Empty array is treated as null (no filter applied)
   */
  status: CaseStatus[] | null;
  priority?: Priority[] | null;
  /** Tags cases must include. Empty array is treated as null. */
  includeTags?: string[] | null;
  /** Tags cases must exclude. Empty array is treated as null. */
  excludeTags?: string[] | null;
  /** 
   * Selected date range, or null for "All time" (no date filtering)
   * When null, the backend will return all cases regardless of date
   */
  dateRange: DateRange | null;
}

/**
 * Task list filter state
 * Used to control filter components and filter tasks API requests
 */
export interface TaskFilterState extends SortState {
  /** Search query for task title/description */
  search: string;
  /**
   * Array of selected assignee usernames for multi-select filtering, or null for no filter
   * Supports selecting multiple assignees simultaneously (e.g., ['admin', 'analyst'])
   * Empty array is treated as null (no filter applied)
   */
  assignee: string[] | null;
  /**
   * Array of selected task statuses for multi-select filtering, or null for no filter
   * Supports selecting multiple statuses simultaneously (e.g., ['TODO', 'IN_PROGRESS'])
   * Empty array is treated as null (no filter applied)
   */
  status: TaskStatus[] | null;
  priority?: Priority[] | null;
  /** Tags tasks must include. Empty array is treated as null. */
  includeTags?: string[] | null;
  /** Tags tasks must exclude. Empty array is treated as null. */
  excludeTags?: string[] | null;
  /** 
   * Selected date range, or null for "All time" (no date filtering)
   * When null, the backend will return all tasks regardless of date
   */
  dateRange: DateRange | null;
}
