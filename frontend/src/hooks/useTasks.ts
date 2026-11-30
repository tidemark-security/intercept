import { useQuery } from '@tanstack/react-query';
import type { Page_TaskRead_ } from '@/types/generated/models/Page_TaskRead_';
import type { TaskStatus } from '@/types/generated/models/TaskStatus';
import type { Priority } from '@/types/generated/models/Priority';
import { TasksService } from '@/types/generated/services/TasksService';
import { QUERY_STALE_TIMES, QUERY_REFETCH_INTERVALS, QUERY_REFETCH_INTERVALS_WS } from '@/config/queryConfig';
import { useWebSocket } from '@/contexts/WebSocketContext';

export interface UseTasksParams {
  enabled?: boolean;
  page?: number;
  size?: number;
  status?: TaskStatus[] | null;
  priority?: Priority[] | null;
  assignee?: string[] | null;
  caseId?: number | null;
  includeTags?: string[] | null;
  excludeTags?: string[] | null;
  search?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  sortBy?: string;
  sortOrder?: string;
}

/**
 * TanStack Query hook for fetching paginated tasks list with filtering
 * 
 * @example
 * ```tsx
 * const { data, isLoading, error } = useTasks({
 *   page: 1,
 *   size: 50,
 *   status: ['TODO', 'IN_PROGRESS'],
 *   assignee: ['john.doe'],
 *   search: 'urgent'
 * });
 * ```
 */
export function useTasks({
  enabled = true,
  page = 1,
  size = 50,
  status = null,
  priority = null,
  assignee = null,
  caseId = null,
  includeTags = null,
  excludeTags = null,
  search = null,
  startDate = null,
  endDate = null,
  sortBy = 'created_at',
  sortOrder = 'desc',
}: UseTasksParams = {}) {
  const { isConnected } = useWebSocket();

  return useQuery<Page_TaskRead_, Error>({
    enabled,
    queryKey: ['tasks', { page, size, status, priority, assignee, caseId, includeTags, excludeTags, search, startDate, endDate, sortBy, sortOrder }],
    queryFn: async () => {
      const response = await TasksService.getTasksApiV1TasksGet({
        page,
        size,
        status: status || undefined,
        priority: priority || undefined,
        assignee: assignee || undefined,
        caseId: caseId || undefined,
        includeTags: includeTags || undefined,
        excludeTags: excludeTags || undefined,
        search: search || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy,
        sortOrder,
      });

      return response as Page_TaskRead_;
    },
    staleTime: QUERY_STALE_TIMES.LIST, // 1 minute
    refetchInterval: isConnected ? QUERY_REFETCH_INTERVALS_WS.LIST : QUERY_REFETCH_INTERVALS.LIST,
    refetchIntervalInBackground: false, // Pause polling when tab is inactive
  });
}
