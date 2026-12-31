import React from 'react';
import { Link } from '@/components/navigation/Link';
import { ItemNavigator } from '@/components/navigation/ItemNavigator';
import { TimestampLabel } from './TimestampPopover';
import { Priority } from '@/components/misc/Priority';
import type { UIPriority } from '@/utils/statusHelpers';
import { EntityFilterToolbar } from '@/components/entities/EntityFilterToolbar';
import { MenuCard } from '@/components/cards/MenuCard';
import { PaginationFooter } from '@/components/navigation/PaginationFooter';
import type { EntityListProps } from './EntityList.types';
import type { FilterState } from '@/types/filters';
import { useTheme } from '@/contexts/ThemeContext';
import { Button, Checkbox } from '@tidemark-security/ux';
import { normalizeQueueSearch } from '@/utils/queueSearch';
import { QueueSearchHighlightScope } from '@/components/search/QueueSearchHighlight';

const DOUBLE_CLICK_WINDOW_MS = 250;
const priorityTicks: Record<UIPriority, string> = {
  extreme: "text-p0 before:outline before:outline-1 before:outline-neutral-500",
  critical: "text-p1",
  high: "text-p2",
  medium: "text-p3",
  low: "text-p4",
  info: "text-p5",
};

/**
 * EntityList - Generic component for displaying paginated list of entities with filtering
 */
export function EntityList<T, F = FilterState>({
  items,
  selectedId,
  onSelect,
  canNavigatePreviews,
  onDoubleClick,
  deferPointerSelection = false,
  getItemHref,
  selectable = false,
  selectedIds,
  onSelectionChange,
  onSelectVisible,
  selectVisibleLabel = "Select visible alerts",
  toolbarActions,
  filters,
  onFilterChange,
  onSearchChange,
  retrySearch,
  savedFilterQueue,
  statusOptions,
  sortOptions,
  enableTagFilters = false,
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  alwaysShowPaginator = false,
  paginatorCenterContent,
  isLoading,
  error,
  users,
  usersLoading,
  mapItemToCard,
  getItemIds,
  onTagClick,
  emptyMessage = "No items found"
}: EntityListProps<T, F>) {
  const pendingSelect = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPendingSelect = React.useCallback(() => {
    if (pendingSelect.current !== null) clearTimeout(pendingSelect.current);
    pendingSelect.current = null;
  }, []);
  React.useEffect(() => cancelPendingSelect, [cancelPendingSelect, deferPointerSelection]);

  const hasItems = items.length > 0;
  const searchQuery = normalizeQueueSearch((filters as FilterState).search ?? "");
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === 'dark';
  const visibleIds = items.map((item) => getItemIds(item).id);
  const cards = React.useMemo(() => items.map(item => mapItemToCard(item)), [items, mapItemToCard]);
  const viewport = React.useRef<HTMLDivElement>(null);
  const rows = React.useRef<HTMLDivElement>(null);
  const stepPreview = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (isLoading || error || !hasItems || selectedIds?.size || !canNavigatePreviews?.(event.target)) return;

    // A case/task click may still be waiting for the double-click window.
    const focusedId = event.target instanceof HTMLAnchorElement ? event.target.dataset.queueId : undefined;
    const current = visibleIds.indexOf(focusedId ? Number(focusedId) : selectedId ?? -1);
    const down = event.key === "ArrowDown";
    const next = current < 0 ? (down ? 0 : items.length - 1) : current + (down ? 1 : -1);
    event.preventDefault();
    if (next < 0 || next >= items.length) return;

    cancelPendingSelect();
    const { id, humanId } = getItemIds(items[next]);
    const link = rows.current?.querySelector<HTMLAnchorElement>(`[data-queue-id="${id}"]`);
    link?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (!deferPointerSelection) link?.focus({ preventScroll: true });
    onSelect(id, humanId);
  });
  React.useEffect(() => {
    const handleKey = (event: KeyboardEvent) => stepPreview(event);
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  const visibleTagCounts = React.useMemo(() => {
    const counts = new Map<string, number>();

    cards.forEach(({ tags }) => {
      const tagList = Array.isArray(tags)
        ? tags
        : tags
          ? tags.split(',').map((tag) => tag.trim())
          : [];

      tagList
        .filter(Boolean)
        .forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1));
    });

    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag));
  }, [cards]);
  const selectedVisibleCount = visibleIds.filter((id) => selectedIds?.has(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const queueRows = (
      <div ref={rows} className="flex w-full flex-col items-start gap-3 p-6 mobile:p-2">
        {selectable && hasItems && (
          <div className="flex w-full items-center gap-3 border-b border-solid border-neutral-border pb-3">
            <Checkbox
              aria-label={selectVisibleLabel}
              checked={allVisibleSelected}
              indeterminate={someVisibleSelected}
              onCheckedChange={(checked) => onSelectVisible?.(checked, visibleIds)}
              size="small"
            />
            <span className="text-caption font-caption text-subtext-color">
              {selectedIds?.size ? `${selectedIds.size} selected` : selectVisibleLabel}
            </span>
          </div>
        )}
        {isLoading ? (
          <div className="flex w-full items-center justify-center py-8">
            <span role="status" className="text-body font-body text-subtext-color">{searchQuery ? "Searching…" : "Loading..."}</span>
          </div>
        ) : error ? (
          <div className="flex w-full flex-col items-center justify-center gap-2 py-8">
            <span role="alert" className="text-body font-body text-error-color">
              {searchQuery ? "Couldn’t search this queue." : "Error loading items"}
            </span>
            {searchQuery && retrySearch && <Button size="small" variant="neutral-secondary" onClick={retrySearch}>Try again</Button>}
          </div>
        ) : items.length > 0 ? (
          items.map((item, index) => {
            const cardProps = cards[index];
            const { id, humanId } = getItemIds(item);
            const href = getItemHref?.(id, humanId);
            const isRowSelected = selectedIds?.has(id) ?? false;
            
            /**
             * Handle click events on the menu card.
             * - Regular left-click: prevent default, call onSelect (allows preview mode)
             * - Middle-click / Ctrl+click / Cmd+click: let browser handle natively (opens in new tab)
             */
            const handleClick = (e: React.MouseEvent) => {
              // Let browser handle middle-click or modifier-key clicks natively
              if (e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) {
                return; // Don't prevent default - let the <Link> handle it
              }
              // Regular left-click: use custom handler
              e.preventDefault();
              cancelPendingSelect();
              const isMouse = !('pointerType' in e.nativeEvent) || e.nativeEvent.pointerType === 'mouse';
              if (deferPointerSelection && onDoubleClick && isMouse && e.detail > 0) {
                // An immediate overlay can cover the row before the second click.
                if (e.detail === 1) {
                  pendingSelect.current = setTimeout(() => {
                    pendingSelect.current = null;
                    onSelect(id, humanId);
                  }, DOUBLE_CLICK_WINDOW_MS);
                }
                return;
              }
              onSelect(id, humanId);
            };
            
            const menuCard = (
              <MenuCard
                {...cardProps}
                layout="queue"
                variant={selectedId === id ? 'selected' : undefined}
                onClick={href ? undefined : handleClick}
                onTagClick={onTagClick}
              />
            );
            
            // Wrap in Link if href is provided (enables native new-tab behavior)
            const content = href ? (
              <Link 
                to={href} 
                data-queue-id={id}
                aria-current={selectedId === id ? "true" : undefined}
                className="block w-full rounded-sm no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-border"
                onClick={handleClick}
                onDoubleClick={onDoubleClick ? (e) => {
                  e.preventDefault();
                  cancelPendingSelect();
                  onDoubleClick(id, humanId);
                } : undefined}
              >
                {menuCard}
              </Link>
            ) : (
              <div
                onDoubleClick={onDoubleClick ? () => {
                  cancelPendingSelect();
                  onDoubleClick(id, humanId);
                } : undefined}
                className="w-full"
              >
                {menuCard}
              </div>
            );
            
            return (
              <div key={id} data-queue-row className="flex w-full items-start gap-3">
                {selectable && (
                  <Checkbox
                    aria-label={`Select ${humanId}`}
                    checked={isRowSelected}
                    onCheckedChange={(checked) => onSelectionChange?.(id, checked)}
                    onClick={(event) => event.stopPropagation()}
                    className="mt-4"
                    size="small"
                  />
                )}
                <div className="min-w-0 flex-1">
                {content}
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex w-full items-center justify-center py-8">
            <span role="status" className="text-body font-body text-subtext-color">{searchQuery ? "No matching results" : emptyMessage}</span>
          </div>
        )}
      </div>
  );

  return (
    <QueueSearchHighlightScope query={searchQuery}>
      {/* Filter Header */}
      <div className={`flex w-full flex-col items-start border-b border-solid ${isDarkTheme ? 'border-brand-primary' : 'border-neutral-1000'} px-3 py-3 md:px-6 [[data-palette]_&]:border-focus-border`}>
        <div className="flex w-full flex-col items-start gap-4">
          <EntityFilterToolbar
            filters={filters as unknown as FilterState}
            onFilterChange={onFilterChange as unknown as (filters: FilterState) => void}
            onSearchChange={onSearchChange}
            savedFilterQueue={savedFilterQueue}
            assignees={users}
            assigneesLoading={usersLoading}
            statusOptions={statusOptions}
            sortOptions={sortOptions}
            showTagFilters={enableTagFilters}
            availableTags={visibleTagCounts}
            actions={toolbarActions}
          />
        </div>
      </div>

      {/* Item List */}
      <div className="relative flex min-h-0 w-full flex-1 [container-type:inline-size] has-[[data-item-navigator]]:pl-4 mobile:has-[[data-item-navigator]]:pl-7">
        {!isLoading && !error && cards.length > 1 && (
          <ItemNavigator
            items={cards}
            list={rows}
            scrollRef={viewport}
            targetSelector="[data-queue-row]"
            ariaLabel={`Navigate ${savedFilterQueue ?? "queue items"}`}
            selectedIndex={selectedId === null ? undefined : visibleIds.indexOf(selectedId)}
            onSelectIndex={index => {
              cancelPendingSelect();
              const { id, humanId } = getItemIds(items[index]);
              onSelect(id, humanId);
            }}
            getLabel={card => `${card.id}, ${card.priority} priority, ${card.title}`}
            getMarker={card => ({ accent: card.priority, className: priorityTicks[card.priority] })}
            renderPreview={card => <>
              <span className="flex items-center gap-2">
                <Priority priority={card.priority} size="mini" className="shrink-0" />
                <strong className="min-w-0 flex-1 truncate text-body-bold font-body-bold">{card.id}</strong>
                {typeof card.timestamp === "string" && <TimestampLabel value={card.timestamp} />}
              </span>
              <span className="line-clamp-2 break-words text-subtext-color">{card.title}</span>
            </>}
          />
        )}
        <div ref={viewport} className="min-w-0 flex-1 overflow-auto">
          {queueRows}
        </div>
      </div>

      {/* Pagination Footer */}
      <PaginationFooter
        currentPage={currentPage}
        totalPages={totalPages}
        totalResults={totalItems}
        onPageChange={onPageChange}
        alwaysShow={alwaysShowPaginator}
        centerContent={paginatorCenterContent}
      />
    </QueueSearchHighlightScope>
  );
}
