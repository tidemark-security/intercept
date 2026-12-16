
"use client";

import React from "react";
import styles from "./ActivityItem.module.css";
import { cn } from "@/utils/cn";
import { useTheme } from "@/contexts/ThemeContext";
import { CopyableTimestamp } from "@/components/data-display/CopyableTimestamp";
import { QueueSearchText } from "@/components/search/QueueSearchHighlight";
import { RelativeTime } from "@/components/data-display/RelativeTime";
import { TimelineRail, TimelineStatusIndicators, TimelineTypeIcon, timelineItemStatusClass } from "./TimelineItemAppearance";

import { Check, Copy, MessageSquare } from 'lucide-react';
interface ActivityItemRootProps extends React.HTMLAttributes<HTMLDivElement> {
  username?: React.ReactNode;
  action?: React.ReactNode;
  /** Display the timeline item ID/UUID with click-to-copy */
  displayItemId?: string | null;
  timestamp?: React.ReactNode;
  /** Raw timestamp value for event time */
  timestampValue?: string | null;
  /** Raw created_at value */
  createdAtValue?: string | null;
  /** Sort field to determine which timestamp to display */
  sortBy?: 'created_at' | 'timestamp';
  edited?: boolean;
  icon?: React.ReactNode;
  contents?: React.ReactNode;
  replies?: React.ReactNode;
  threadStart?: React.ReactNode;
  threadBranch?: React.ReactNode;
  isReply?: boolean;
  hasReplies?: boolean;
  hideRail?: boolean;
  hideAttribution?: boolean;
  detail?: 'compact' | 'full';
  flagged?: boolean;
  highlighted?: boolean;
  end?: boolean;
  attributionActions?: React.ReactNode;
  className?: string;
}

export function CopyableItemId({ displayItemId, className }: { displayItemId: string; className?: string }) {
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === "dark";

  const [isItemIdCopied, setIsItemIdCopied] = React.useState(false);

  // Handle copying item ID to clipboard
  const handleCopyItemId = React.useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (displayItemId) {
      navigator.clipboard.writeText(displayItemId)
        .then(() => {
          setIsItemIdCopied(true);
          // Reset after 2 seconds
          setTimeout(() => setIsItemIdCopied(false), 2000);
        })
        .catch(err => {
          console.error('Failed to copy item ID:', err);
        });
    }
  }, [displayItemId]);

  return (
    <button type="button"
      className={cn(className, "group/item-id flex min-w-0 items-center gap-1 text-left text-caption font-mono",
        isDarkTheme ? "text-neutral-400 hover:text-neutral-500" : "text-neutral-600 hover:text-neutral-700")}
      title={displayItemId} aria-label={`Copy item ID ${displayItemId}`}
      onClick={handleCopyItemId}
    >
      {isItemIdCopied ? <Check className="h-3 w-3" /> :
        <Copy className="h-3 w-3 opacity-0 group-hover/item-id:opacity-100 group-focus-visible/item-id:opacity-100" />}
      <span className="truncate"><QueueSearchText>{displayItemId}</QueueSearchText></span>
    </button>
  );
}

export function ActivityAttribution({ username, action, displayItemId, timestamp, timestampValue, createdAtValue,
  sortBy = 'timestamp', edited, flagged, highlighted }: ActivityItemRootProps) {
  // Calculate the timestamp to display based on sortBy
  const displayTimestampValue = React.useMemo(() => {
    if (sortBy === 'created_at') {
      return createdAtValue;
    }
    return timestampValue || createdAtValue;
  }, [sortBy, timestampValue, createdAtValue]);

  // Use timestamp prop if provided (for backward compatibility), otherwise use calculated value
  const displayTimestamp = timestamp || (displayTimestampValue ? <RelativeTime value={displayTimestampValue} /> : null);

  return (
    <div className={styles.header} data-timeline-attribution>
      <div className={cn(styles.author, "flex min-w-0 flex-wrap items-baseline gap-1 [overflow-wrap:anywhere]")}>
        {username ? (
          <span className="text-body-bold font-body-bold text-default-font">
            <QueueSearchText>{username}</QueueSearchText>
          </span>
        ) : null}
        {action ? (
          <span className="text-body font-body text-subtext-color">
            {action}
          </span>
        ) : null}
        {edited && <span className="text-caption font-caption text-subtext-color">(edited)</span>}
        <TimelineStatusIndicators flagged={flagged} highlighted={highlighted} />
      </div>
      {displayItemId && <CopyableItemId displayItemId={displayItemId} className={styles.itemId} />}
      {displayTimestampValue && <CopyableTimestamp className={styles.exact} value={displayTimestampValue} showFull={false} variant="accent-1-left" />}
      {displayTimestamp && <span data-timeline-age className={cn(styles.age, "text-caption font-caption text-subtext-color")}>
        {displayTimestamp}
      </span>}
    </div>
  );
}

const ActivityItemRoot = React.forwardRef<
  HTMLDivElement,
  ActivityItemRootProps
>(function ActivityItemRoot(
  {
    username,
    action,
    displayItemId,
    timestamp,
    timestampValue,
    createdAtValue,
    sortBy = 'timestamp',
    edited = false,
    icon = <MessageSquare />,
    contents,
    replies,
    threadStart,
    threadBranch,
    isReply = false,
    hasReplies = false,
    hideRail = false,
    hideAttribution = false,
    detail = 'full',
    flagged = false,
    highlighted = false,
    end = false,
    attributionActions,
    className,
    ...otherProps
  }: ActivityItemRootProps,
  ref
) {
  return (
    <div
      className={cn(
        "flex w-full items-start gap-[var(--timeline-rail-gap)] [--timeline-rail-gap:1rem] hover:bg-neutral-0",
        detail === "compact" && "[--timeline-rail-gap:0.5rem]",
        hideRail && "min-h-full self-stretch [--timeline-rail-gap:0px]",
        timelineItemStatusClass({ flagged, highlighted }),
        className
      )}
      ref={ref}
      {...otherProps}
    >
      {threadBranch}
      {!hideRail ? (
        <div className="flex w-8 flex-none flex-col items-center self-stretch">
          <TimelineTypeIcon icon={icon} reply={isReply} parent={hasReplies} flagged={flagged} highlighted={highlighted} />
          {!isReply && !end && <TimelineRail className="relative z-[1] grow" />}
        </div>
      ) : null}
      <div
        className={cn(
          "flex min-w-0 grow shrink-0 basis-0 flex-col items-start self-stretch",
          hideRail && "min-h-full",
        )}
      >
        <div
          className={cn(
            "relative flex w-full grow shrink-0 basis-0 flex-col items-start gap-0",
            hideRail && "min-h-full",
          )}
        >
          {threadStart}
          {!hideRail && !hideAttribution ? (
            <ActivityAttribution username={username} action={action} displayItemId={displayItemId}
              timestamp={timestamp} timestampValue={timestampValue} createdAtValue={createdAtValue}
              sortBy={sortBy} edited={edited} flagged={flagged} highlighted={highlighted} />
          ) : null}
          {attributionActions}
          {contents ? (
            <div data-timeline-item-body className={cn(
              "flex w-full flex-col items-start",
              hideRail ? "min-h-full flex-1" : detail === "compact" ? "pb-3" : "pb-4",
            )}>
              {contents}
            </div>
          ) : null}

        </div>
        {replies ? (
          <div className="flex w-full flex-col items-start pt-[var(--timeline-rail-gap)]">
            {replies}
          </div>
        ) : null}
      </div>
    </div>
  );
});

export const ActivityItem = ActivityItemRoot;
