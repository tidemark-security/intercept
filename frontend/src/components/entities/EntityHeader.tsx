"use client";

import type { TimelineDetail } from '@/components/timeline/timelineDetail';

import React, { RefObject } from "react";
import * as Popover from "@radix-ui/react-popover";
import { usePortalContainer } from "@/contexts/PortalContainerContext";
import { useBreakpointContext } from "@/contexts/BreakpointContext";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/utils/cn";
import { getOtherViewers, getViewerInitials } from "@/utils/presence";
import { Button } from "@/components/buttons/Button";
import { IconButton } from "@/components/buttons/IconButton";
import { LinkButton } from "@/components/timeline/LinkButton";
import { DropdownMenu, DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuSeparator } from "@/components/overlays/DropdownMenu";
import { AssigneeSelector } from "@/components/forms/AssigneeSelector";
import { QueueSearchText } from "@/components/search/QueueSearchHighlight";
import { TimelineFilter } from "@/components/timeline/TimelineFilter";
import { AdaptiveToggleLabel } from "@/components/timeline/AdaptiveToggleLabel";
import { CaseClosureModal } from "@/components/entities/CaseClosureModal";
import { AlertStatusIcon } from "@/components/entities/AlertStatusIcon";
import { TriageRejectionDialog } from "@/components/triage/TriageRejectionDialog";
import { getDispositionDismissalStatus } from "@/components/triage/dismissalStatus";
import { Avatar, IconWrapper, ToggleGroup, Tooltip } from "@tidemark-security/ux";
import styles from "./EntityHeader.module.css";

import type { AlertStatus } from "@/types/generated/models/AlertStatus";
import type { AcceptRecommendationRequest } from "@/types/generated/models/AcceptRecommendationRequest";
import type { CaseStatus } from "@/types/generated/models/CaseStatus";
import type { RejectionCategory } from "@/types/generated/models/RejectionCategory";
import type { TaskStatus } from "@/types/generated/models/TaskStatus";
import type { TriageRecommendationRead } from "@/types/generated/models/TriageRecommendationRead";
import type { Priority as PriorityType } from "@/types/generated/models/Priority";
import type { TimelineItem } from "@/types/timeline";
import type { PICERLStage } from "@/types/caseRunbooks";
import type { GeneratedLink } from "@/utils/linkTemplates";
import { alertStatusToUIState, type UIState } from "@/utils/statusHelpers";
import { CLOSED_ALERT_STATUS_OPTIONS } from "@/utils/statusLabels";
import type { LinkedAlertResolutionUpdate } from "@/hooks/useResolveLinkedAlerts";

import { ArrowRight, Check, ChevronDown, ChevronLeft, Columns3, Edit2, Link, Link2Off, List, Network, SlidersHorizontal, Sparkles, User, X } from 'lucide-react';
// Unified status type that works for alerts, cases, and tasks (API format: UPPERCASE)
export type EntityStatus = AlertStatus | CaseStatus | TaskStatus;

// Entity type to determine UI behavior
export type EntityType = 'alert' | 'case' | 'task';
export type TimelineViewMode = 'timeline' | 'graph' | 'swimlane';

const TIMELINE_MODE_ITEM_CLASS_NAME = "min-w-0 flex-1 justify-center [&>span]:min-w-0 [&>span]:text-left";
const HEADER_ACTION_COLLAPSE_ORDER = {
  link: 1,
  close: 2,
  assignee: 3,
  primary: 4,
} as const;

function getSharedLabelIndex(keys: readonly string[], labelIndexes: Record<string, number>): number {
  return keys.reduce((sharedIndex, key) => Math.max(sharedIndex, labelIndexes[key] ?? 0), 0);
}

// Timeline filter types
export type SortOption = 'created_at' | 'timestamp';
export type SortDirection = 'asc' | 'desc';

interface LinkedCaseAlert {
  id: number;
  human_id: string;
  title: string;
  status: AlertStatus;
}

interface EntityHeaderRootProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "id"> {
  createdDate?: React.ReactNode;
  updatedDate?: React.ReactNode;
  id?: React.ReactNode;
  description?: React.ReactNode;
  // Entity type determines button labels and available actions
  entityType?: EntityType;
  // Entity state props (works for both alerts and cases)
  status?: EntityStatus;
  assignee?: string | null;
  priority?: PriorityType | null;
  // Case ID for alerts that have been escalated
  caseId?: number | null;
  // User data
  currentUser?: string | null;
  users?: any[];
  isLoadingUsers?: boolean;
  // Mutation state
  isUpdating?: boolean;
  presenceViewers?: readonly string[];
  // Mode: 'editable' shows full controls, 'readonly' is preview mode (assignment works, close/reopen hidden)
  mode?: 'editable' | 'readonly';
  // Callbacks
  onAssignToMe?: () => void;
  onAssignToUser?: (username: string) => void;
  onUnassign?: () => void;
  // onCloseAlert receives UIState (lowercase) values - caller should convert to API format
  onCloseAlert?: (status: UIState) => void;
  onCloseCaseWithDetails?: (payload: {
    alert_updates: LinkedAlertResolutionUpdate[];
    tags: string[];
    note?: string;
  }) => void;
  onReopenAlert?: () => void;
  onPrimaryAction?: () => void;
  triageRecommendation?: TriageRecommendationRead | null;
  onAcceptTriageRecommendation?: (options: AcceptRecommendationRequest) => void;
  onRejectTriageRecommendation?: (category: RejectionCategory, reason?: string) => void;
  isAcceptingRecommendation?: boolean;
  isRejectingRecommendation?: boolean;
  onLinkToCase?: () => void;
  onUnlinkFromCase?: () => void;
  onEdit?: () => void;
  // Timeline view toggle props
  showTimelineViewToggle?: boolean;
  timelineViewMode?: TimelineViewMode;
  onTimelineViewModeChange?: (viewMode: TimelineViewMode) => void;
  graphViewDisabled?: boolean;
  swimlaneViewDisabled?: boolean;
  // Timeline filter props
  showTimelineFilter?: boolean;
  timelineItems?: TimelineItem[];
  selectedType?: string;
  onTypeChange?: (type: string | undefined) => void;
  sortBy?: SortOption;
  sortDirection?: SortDirection;
  onSortChange?: (sortBy: SortOption, direction: SortDirection) => void;
  groupSimilar?: boolean;
  onGroupSimilarChange?: (enabled: boolean) => void;
  picerlStages?: PICERLStage[];
  selectedPICERLStage?: PICERLStage;
  onPICERLStageChange?: (stage: PICERLStage | undefined) => void;
  timelineDetail?: TimelineDetail;
  onTimelineDetailChange?: (detail: TimelineDetail) => void;
  // Mobile back button
  showBackButton?: boolean;
  onBackClick?: () => void;
  // Scroll container ref for hiding/showing on mobile scroll
  scrollContainerRef?: RefObject<HTMLElement | null>;
  linkedCaseAlerts?: LinkedCaseAlert[];
  linkedTaskCount?: number;
  caseTags?: string[];
  customLinks?: GeneratedLink[];
  className?: string;
}

const EntityHeaderRoot = React.forwardRef<
  HTMLDivElement,
  EntityHeaderRootProps
>(function EntityHeaderRoot(
  {
    createdDate: _createdDate,
    updatedDate: _updatedDate,
    id,
    description,
    entityType = 'alert',
    status,
    assignee,
    priority: _priority,
    caseId,
    currentUser,
    users = [],
    isLoadingUsers = false,
    isUpdating = false,
    presenceViewers = [],
    mode = 'editable',
    onAssignToMe,
    onAssignToUser,
    onUnassign,
    onCloseAlert,
    onCloseCaseWithDetails,
    onReopenAlert,
    onPrimaryAction: onPrimaryAction,
    triageRecommendation,
    onAcceptTriageRecommendation,
    onRejectTriageRecommendation,
    isAcceptingRecommendation = false,
    isRejectingRecommendation = false,
    onLinkToCase,
    onUnlinkFromCase,
    onEdit,
    showTimelineViewToggle = false,
    timelineViewMode = 'timeline',
    onTimelineViewModeChange,
    graphViewDisabled = false,
    swimlaneViewDisabled = false,
    showTimelineFilter = false,
    timelineItems = [],
    selectedType,
    onTypeChange,
    sortBy = 'timestamp',
    sortDirection = 'asc',
    onSortChange,
    groupSimilar = false,
    onGroupSimilarChange,
    picerlStages = [],
    selectedPICERLStage,
    onPICERLStageChange,
    timelineDetail,
    onTimelineDetailChange,
    showBackButton = false,
    onBackClick,
    scrollContainerRef: _scrollContainerRef,
    linkedCaseAlerts = [],
    linkedTaskCount = 0,
    caseTags = [],
    customLinks = [],
    className,
    ...otherProps
  }: EntityHeaderRootProps,
  ref
) {
  const { resolvedTheme } = useTheme();
  const portalContainer = usePortalContainer();
  const { isMobile, isTablet } = useBreakpointContext();
  const isDarkTheme = resolvedTheme === "dark";

  const isAlert = entityType === 'alert';
  const isCase = entityType === 'case';
  const isTask = entityType === 'task';
  const isReadOnly = mode === 'readonly';
  const isEditable = mode === 'editable';
  const isCompactHeader = isMobile || isTablet;
  const otherViewers = getOtherViewers(presenceViewers, currentUser);
  const hasOtherViewers = otherViewers.length > 0;
  const viewerLimit = isMobile ? 1 : isTablet ? 2 : 3;
  const viewerAvatars = otherViewers.slice(0, viewerLimit).map((viewer) => ({
    label: viewer,
    initials: getViewerInitials(viewer),
    names: [viewer],
  }));
  const additionalViewers = otherViewers.slice(viewerLimit);
  if (additionalViewers.length > 0) {
    viewerAvatars.push({
      label: `${additionalViewers.length} more ${additionalViewers.length === 1 ? 'viewer' : 'viewers'}`,
      initials: `+${additionalViewers.length}`,
      names: additionalViewers,
    });
  }
  const [compactActionsInline, setCompactActionsInline] = React.useState(false);
  const titleRowRef = React.useRef<HTMLDivElement>(null);
  const titleBlockRef = React.useRef<HTMLDivElement>(null);
  const viewerGroupRef = React.useRef<HTMLDivElement>(null);
  const inlineActionsRef = React.useRef<HTMLDivElement>(null);
  const timelineControlsRef = React.useRef<HTMLButtonElement>(null);
  const controlsPanelRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const row = titleRowRef.current;
    const title = titleBlockRef.current;
    const actions = inlineActionsRef.current;
    const viewers = viewerGroupRef.current;
    if (!row || !title || !actions) return;

    let collapsibleActions: HTMLElement[] = [];
    let actionWidths: number[] = [];
    let disposed = false;
    let resizeFrame = 0;
    let lastInline: boolean | undefined;
    const fitActions = () => {
      const { width, columnGap } = getComputedStyle(row);
      const gap = Number.parseFloat(columnGap) || 0;
      // On compact headers, reserve room for the title and the separate filter menu.
      // The title allowance also fits the back button on mobile.
      const titleMinWidth = isCompactHeader ? 168 : Number.parseFloat(getComputedStyle(title).minWidth) || 0;
      const controls = timelineControlsRef.current;
      const controlsReserve = controls ? controls.offsetWidth + gap : 0;
      const viewerReserve = viewers ? viewers.offsetWidth + gap : 0;
      const availableWidth = Number.parseFloat(width) - titleMinWidth - gap - controlsReserve - viewerReserve;
      const firstFit = actionWidths.findIndex((actionWidth) => actionWidth <= availableWidth);
      // Use the fewest icon-only buttons that fit. If nothing fits, wrap on
      // desktop but put the actions in Timeline controls on compact screens.
      const iconCount = firstFit === -1 ? collapsibleActions.length : firstFit;
      collapsibleActions.forEach((action, index) => {
        action.toggleAttribute("data-icon-only", index < iconCount);
      });
      if (isCompactHeader) {
        const inline = firstFit !== -1 && actionWidths[0] > 0;
        if (inline !== lastInline) {
          lastInline = inline;
          setCompactActionsInline(inline);
        }
      }
    };
    const collapseOrder = (action: HTMLElement) =>
      Number(action.closest<HTMLElement>("[data-collapse-order]")?.dataset.collapseOrder ?? 0);
    const measureActionWidths = () => {
      if (disposed) return;
      // Measure the collapse sequence independently of the buttons' visual order.
      collapsibleActions = Array.from(actions.querySelectorAll<HTMLElement>(`.${styles.collapsibleAction}`))
        .sort((left, right) => collapseOrder(left) - collapseOrder(right));
      actions.setAttribute("data-measuring", "");
      collapsibleActions.forEach((action) => action.removeAttribute("data-icon-only"));
      const measure = () => Number.parseFloat(getComputedStyle(actions).width);
      actionWidths = [measure()];
      for (const action of collapsibleActions) {
        action.setAttribute("data-icon-only", "");
        actionWidths.push(measure());
      }
      actions.removeAttribute("data-measuring");
      fitActions();
    };

    measureActionWidths();
    const resizeObserver = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(fitActions);
    });
    resizeObserver.observe(row);
    if (viewers) resizeObserver.observe(viewers);
    const contentObserver = new MutationObserver(measureActionWidths);
    contentObserver.observe(actions, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "data-collapse-order"],
    });
    void document.fonts?.ready.then(measureActionWidths);

    return () => {
      disposed = true;
      cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      contentObserver.disconnect();
    };
  }, [hasOtherViewers, isCompactHeader]);

  // Determine if entity is closed (works for alerts, cases, and tasks)
  // Status prop comes from API in UPPERCASE format
  const isClosed = status && (
    status === 'CLOSED' || // Case status
    status === 'DONE' || // Task status
    [
      "CLOSED_TP",
      "CLOSED_BP",
      "CLOSED_FP",
      "CLOSED_UNRESOLVED",
      "CLOSED_DUPLICATE",
    ].includes(status) // Alert statuses
  );

  const isEscalated = status === 'ESCALATED' || (isAlert && !!caseId);
  const [isCaseClosureModalOpen, setIsCaseClosureModalOpen] = React.useState(false);
  const [isTriageRejectDialogOpen, setIsTriageRejectDialogOpen] = React.useState(false);
  const showAssignmentControls = Boolean(onAssignToMe || onAssignToUser || onUnassign);

  const shouldShowTimelineViewToggle = showTimelineViewToggle && Boolean(onTimelineViewModeChange);
  const timelineModeLabelKeys = React.useMemo(() => ['timeline', 'graph', 'swimlane'], []);
  const [timelineModeLabelIndexes, setTimelineModeLabelIndexes] = React.useState<Record<string, number>>({});
  const timelineModeLabelIndex = getSharedLabelIndex(timelineModeLabelKeys, timelineModeLabelIndexes);
  const updateTimelineModeLabelIndex = React.useCallback((key: string, labelIndex: number) => {
    setTimelineModeLabelIndexes((current) => (
      current[key] === labelIndex ? current : { ...current, [key]: labelIndex }
    ));
  }, []);

  React.useEffect(() => {
    const resetAdaptiveLabelIndexes = () => {
      setTimelineModeLabelIndexes({});
    };

    window.addEventListener('resize', resetAdaptiveLabelIndexes);
    return () => window.removeEventListener('resize', resetAdaptiveLabelIndexes);
  }, []);

  // Determine button labels based on entity type
  const closeButtonLabel = isTask
    ? "Close Task"
    : isCase
      ? "Close Case..."
      : "Close Alert...";
  const reopenButtonLabel = isTask ? "Re-Open Task" : isCase ? "Re-Open Case" : "Re-Open Alert";

  // In preview mode (readonly), hide close/reopen buttons but keep assignment
  // In editable mode, show all controls
  const showCloseReopenButtons = isEditable;

  // Determine if we should show the primary action button (Escalate/Open Case/Open Task)
  const showPrimaryAction = (isAlert && !isEscalated && !isClosed) || ((isCase || isTask) && isReadOnly);
  const showAiEscalationDecision = Boolean(
    isAlert &&
    !isEscalated &&
    !isClosed &&
    triageRecommendation?.status === 'PENDING' &&
    triageRecommendation.request_escalate_to_case &&
    !getDispositionDismissalStatus(triageRecommendation.disposition) &&
    onAcceptTriageRecommendation &&
    onRejectTriageRecommendation
  );
  const primaryActionLabel = isTask && isReadOnly
    ? "View Task"
    : isCase && isReadOnly
      ? "View Case"
      : "Escalate to Case";

  const handleAcceptAiEscalation = () => {
    onAcceptTriageRecommendation?.({
      apply_status: true,
      apply_priority: true,
      apply_assignee: true,
      apply_tags: true,
    });
  };

  const handleRejectAiEscalation = (category: RejectionCategory, reason?: string) => {
    onRejectTriageRecommendation?.(category, reason);
    onPrimaryAction?.();
  };

  const renderTimelineViewToggle = (variant: "desktop" | "compact") => {
    if (!shouldShowTimelineViewToggle) {
      return null;
    }

    return (
      <ToggleGroup
        value={timelineViewMode}
        variant="compact-button"
        className={cn(
          "max-w-full border border-neutral-border",
          variant === "compact" ? "w-full" : "w-80",
        )}
        onValueChange={(value: string) => {
          if (value === 'timeline' || value === 'graph' || value === 'swimlane') {
            onTimelineViewModeChange?.(value);
          }
        }}
      >
        {[
          { value: "timeline", label: "Timeline", icon: List, disabled: false },
          { value: "graph", label: "Graph", icon: Network, disabled: graphViewDisabled },
          { value: "swimlane", label: "Swimlane", icon: Columns3, disabled: swimlaneViewDisabled },
        ].map(({ value, label, icon: Icon, disabled }) => (
          <ToggleGroup.Item
            key={value}
            value={value}
            icon={<Icon />}
            disabled={disabled}
            aria-label={label}
            tooltip={variant === "desktop" && timelineModeLabelIndex > 0 ? label : undefined}
            className={variant === "compact" ? "flex-auto" : cn(TIMELINE_MODE_ITEM_CLASS_NAME, timelineModeLabelIndex >= 1 && "gap-0")}
          >
            {variant === "compact" ? label : (
              <AdaptiveToggleLabel
                labels={[label]}
                labelIndex={timelineModeLabelIndex}
                onLabelIndexChange={(labelIndex) => updateTimelineModeLabelIndex(value, labelIndex)}
                srLabel={label}
              />
            )}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup>
    );
  };

  const renderTimelineFilter = (variant: "desktop" | "compact") => (
    showTimelineFilter && onSortChange && onTypeChange ? (
      <TimelineFilter
        items={timelineItems}
        selectedType={selectedType}
        onTypeChange={onTypeChange}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={onSortChange}
        groupSimilar={groupSimilar}
        onGroupSimilarChange={onGroupSimilarChange}
        picerlStages={picerlStages}
        selectedPICERLStage={selectedPICERLStage}
        onPICERLStageChange={onPICERLStageChange}
        detail={timelineDetail}
        onDetailChange={onTimelineDetailChange}
        inPopover={variant === "compact"}
        disabled={timelineItems.length === 0}
        leadingContent={renderTimelineViewToggle(variant)}
      />
    ) : null
  );

  const renderHeaderActions = (variant: "inline" | "compact") => {
    const compact = variant === "compact";
    const inlineButtonClassName = "h-9 w-auto flex-none";
    const actionButtonClassName = compact ? "h-8 w-full" : cn(inlineButtonClassName, styles.collapsibleAction);
    const linkButtonClassName = compact ? "h-8 flex-1" : inlineButtonClassName;
    const controlGroupClassName = compact
      ? "flex w-full min-w-0 items-center justify-stretch gap-2"
      : "contents";
    const customLinksClassName = compact
      ? "flex w-full min-w-0 items-center justify-stretch gap-1"
      : "flex flex-none items-center justify-end gap-1 self-stretch";
    const actionsButtonSize = compact ? "small" : "medium";

    return (
      <div
        ref={compact ? undefined : inlineActionsRef}
        className={cn(
          "flex min-h-9 flex-wrap items-stretch justify-end gap-2",
          compact ? "w-full justify-stretch" : cn(styles.inlineActions, "max-w-full items-center"),
          !compact && isCompactHeader && !compactActionsInline && "hidden",
        )}
      >
        {isAlert && isEscalated && onUnlinkFromCase && (
          <Button
            className={actionButtonClassName}
            variant="neutral-secondary"
            size={actionsButtonSize}
            icon={<Link2Off />}
            title={compact ? undefined : "Unlink from Case"}
            onClick={onUnlinkFromCase}
            disabled={isUpdating}
          >
            {compact ? "Unlink" : "Unlink from Case"}
          </Button>
        )}
        {customLinks.length > 0 ? (
          <div className={customLinksClassName}>
            {customLinks.map((link) => (
              <LinkButton
                key={link.id}
                href={link.url}
                icon={link.icon}
                tooltip={link.tooltip || link.name}
                size={actionsButtonSize}
                variant="brand-tertiary"
                className={linkButtonClassName}
              />
            ))}
          </div>
        ) : null}
        {showAssignmentControls && (
          <div
            className={controlGroupClassName}
            title={compact ? undefined : `Assignee: ${assignee || "Unassigned"}`}
            data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.assignee}
          >
            <AssigneeSelector
              mode="assign"
              size={actionsButtonSize}
              className={cn(actionButtonClassName, !compact && styles.assigneeAction)}
              currentAssignee={assignee || null}
              currentUser={currentUser || null}
              users={users}
              isLoadingUsers={isLoadingUsers}
              disabled={isUpdating}
              onUnassign={onUnassign}
              onAssignToMe={onAssignToMe}
              onAssignToUser={onAssignToUser}
            />
          </div>
        )}
        {(showCloseReopenButtons || showPrimaryAction) && (
          <div className={controlGroupClassName}>
            {onEdit && (
              <Button
                className={actionButtonClassName}
                variant="neutral-secondary"
                size={actionsButtonSize}
                icon={<Edit2 />}
                title={compact ? undefined : "Edit"}
                onClick={onEdit}
                disabled={isUpdating}
              >
                Edit
              </Button>
            )}
            {showCloseReopenButtons && (
              <>
                {isClosed ? (
                  <Button
                    className={actionButtonClassName}
                    data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.primary}
                    variant="brand-primary"
                    size={actionsButtonSize}
                    icon={<Check />}
                    title={compact ? undefined : reopenButtonLabel}
                    onClick={onReopenAlert}
                    disabled={isUpdating}
                  >
                    {reopenButtonLabel}
                  </Button>
                ) : isCase ? (
                  <Button
                    className={actionButtonClassName}
                    data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.close}
                    variant="neutral-secondary"
                    size={actionsButtonSize}
                    icon={<X />}
                    title={compact ? undefined : closeButtonLabel}
                    disabled={isUpdating}
                    onClick={() => {
                      if (onCloseCaseWithDetails) {
                        setIsCaseClosureModalOpen(true);
                        return;
                      }
                      onCloseAlert?.("closed");
                    }}
                  >
                    {compact ? "Close" : closeButtonLabel}
                  </Button>
                ) : (
                  <DropdownMenuRoot modal={false}>
                    <DropdownMenuTrigger asChild={true}>
                      <Button
                        className={actionButtonClassName}
                        data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.close}
                        variant="neutral-secondary"
                        size={actionsButtonSize}
                        icon={<X />}
                        title={compact ? undefined : closeButtonLabel}
                        disabled={isUpdating}
                      >
                        {compact ? "Close" : closeButtonLabel}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="bottom" align="start" sideOffset={4}>
                      {isAlert ? CLOSED_ALERT_STATUS_OPTIONS.map(({ value, label }) => (
                        <DropdownMenu.DropdownItem
                          key={value}
                          icon={<AlertStatusIcon status={value} />}
                          label={label}
                          onClick={() => onCloseAlert?.(alertStatusToUIState(value))}
                        />
                      )) : (
                        <DropdownMenu.DropdownItem
                          icon={<Check />}
                          label="Mark as Done"
                          onClick={() => onCloseAlert?.("tsk_done" as UIState)}
                        />
                      )}
                    </DropdownMenuContent>
                  </DropdownMenuRoot>
                )}
              </>
            )}
            {isAlert && !isEscalated && !isClosed && onLinkToCase && (
              <Button
                className={actionButtonClassName}
                data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.link}
                variant="neutral-secondary"
                size={actionsButtonSize}
                icon={<Link />}
                title={compact ? undefined : "Link to Case"}
                onClick={onLinkToCase}
                disabled={isUpdating}
              >
                {compact ? "Link" : "Link to Case"}
              </Button>
            )}
            {showAiEscalationDecision ? (
              <DropdownMenuRoot modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    className={actionButtonClassName}
                    data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.primary}
                    size={actionsButtonSize}
                    iconRight={(
                      <>
                        <ChevronDown className={styles.escalationChevron} />
                        <ArrowRight className={styles.escalationIcon} />
                      </>
                    )}
                    title={compact ? undefined : "Escalate to case"}
                    disabled={isUpdating || isAcceptingRecommendation || isRejectingRecommendation}
                    loading={isAcceptingRecommendation || isRejectingRecommendation}
                  >
                    Escalate to case
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="bottom" align="end" collisionPadding={8} className="max-w-[calc(100vw-1rem)]">
                  {[
                    {
                      label: "Use AI recommendation",
                      description: "Apply suggested changes",
                      icon: <Sparkles />,
                      onSelect: handleAcceptAiEscalation,
                    },
                    {
                      label: "Escalate manually",
                      description: "Reject the recommendation",
                      icon: <User />,
                      onSelect: () => setIsTriageRejectDialogOpen(true),
                    },
                  ].map(({ label, description, icon, onSelect }, index) => (
                    <React.Fragment key={label}>
                      {index > 0 && <DropdownMenuSeparator className="my-1 w-full border-t border-neutral-border" />}
                      <DropdownMenu.Item
                        textValue={label}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-default-font outline-none data-[highlighted]:bg-neutral-100",
                          index === 0 && "bg-brand-primary/10",
                        )}
                        onSelect={onSelect}
                      >
                        <IconWrapper className={cn(
                          "flex-none text-body",
                          index === 0 && (isDarkTheme ? "text-brand-primary" : "text-brand-800"),
                        )}>
                          {icon}
                        </IconWrapper>
                        <span className="flex flex-col">
                          <span className="text-body-bold font-body-bold">{label}</span>
                          <span className="text-caption font-caption text-subtext-color">{description}</span>
                        </span>
                      </DropdownMenu.Item>
                    </React.Fragment>
                  ))}
                </DropdownMenuContent>
              </DropdownMenuRoot>
            ) : showPrimaryAction && onPrimaryAction && (
              <Button
                className={actionButtonClassName}
                data-collapse-order={HEADER_ACTION_COLLAPSE_ORDER.primary}
                size={actionsButtonSize}
                iconRight={<ArrowRight />}
                title={compact ? undefined : primaryActionLabel}
                onClick={onPrimaryAction}
                disabled={isUpdating}
              >
                {primaryActionLabel}
              </Button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={cn("flex w-full flex-col flex-wrap items-center gap-2 mobile:gap-0", className)}
      ref={ref}
      {...otherProps}
    >
      <div ref={titleRowRef} className="flex w-full flex-wrap items-center gap-4 mobile:gap-2 ">
        <div ref={titleBlockRef} className={cn(
          "flex grow shrink-0 basis-0 flex-col items-start gap-1",
          isCompactHeader ? "min-w-0" : "min-w-48",
        )}>
          {/* Row with back button and ID/description block */}
          <div className="flex w-full items-start gap-2">
            {/* Mobile back button */}
            {showBackButton && onBackClick && (
              <div className="hidden mobile:flex">
                <IconButton
                  size="large"
                  icon={<ChevronLeft />}
                  aria-label="Back to list"
                  onClick={onBackClick}
                  variant="neutral-primary"
                />
              </div>
            )}

            {/* ID and Description block */}
            <div className="flex min-w-0 flex-1 flex-col gap-1 mobile:gap-0">
              {id ? (
                <h1 className="w-full break-words text-[26px]/8 font-heading-1 font-semibold text-default-font">
                  <QueueSearchText>{id}</QueueSearchText>
                </h1>
              ) : null}

              {description ? (
                <div
                  className={cn("w-full truncate text-body font-body", isDarkTheme ? "text-brand-primary" : "text-default-font")}
                  title={typeof description === "string" ? description : undefined}
                >
                  <QueueSearchText>{description}</QueueSearchText>
                </div>
              ) : null}
            </div>
          </div>

        </div>
        {hasOtherViewers && (
          <div
            ref={viewerGroupRef}
            className="flex flex-none items-center -space-x-1"
            role="group"
            aria-label="Other viewers"
            aria-live="polite"
          >
            <Tooltip.Provider>
              {viewerAvatars.map(({ label, initials, names }) => (
                <Tooltip.Root key={label}>
                  <Tooltip.Trigger asChild>
                    <Avatar
                      size="medium"
                      variant="neutral"
                      role="img"
                      aria-label={label}
                      tabIndex={0}
                      className="cursor-help ring-2 ring-default-background hover:z-10 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-border"
                    >
                      {initials}
                    </Avatar>
                  </Tooltip.Trigger>
                  <Tooltip.Content
                    side="bottom"
                    className="max-w-[min(24rem,var(--radix-tooltip-content-available-width))] border-neutral-border bg-default-background"
                  >
                    <div className="break-words text-caption font-caption text-default-font">
                      {names.map((name) => <div key={name}>{name}</div>)}
                    </div>
                  </Tooltip.Content>
                </Tooltip.Root>
              ))}
            </Tooltip.Provider>
          </div>
        )}
        {renderHeaderActions("inline")}
        {isCompactHeader ? (
          <Popover.Root>
            <Popover.Trigger asChild>
              <IconButton
                ref={timelineControlsRef}
                className="ml-auto h-9 w-9 flex-none bg-default-background active:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-border"
                icon={<SlidersHorizontal />}
                aria-label="Timeline controls"
                title="Timeline controls"
                variant="neutral-secondary"
              />
            </Popover.Trigger>
            <Popover.Portal container={portalContainer}>
              <Popover.Content
                ref={controlsPanelRef}
                tabIndex={-1}
                onOpenAutoFocus={(event) => {
                  // Announce the panel before tabbing into controls that open tooltips on focus.
                  event.preventDefault();
                  controlsPanelRef.current?.focus();
                }}
                aria-label="Timeline controls"
                align="end"
                side="bottom"
                sideOffset={8}
                collisionPadding={8}
                className="z-[var(--z-popover)] max-h-[var(--radix-popover-content-available-height)] w-[min(42rem,var(--radix-popover-content-available-width))] overflow-y-auto overscroll-contain rounded-md border border-neutral-border bg-default-background p-3 shadow-neutral-200-shadow-medium"
              >
                <div className="flex w-full min-w-0 flex-col gap-3">
                  {!compactActionsInline && renderHeaderActions("compact")}
                  {renderTimelineFilter("compact")}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        ) : null}
      </div>
      {!isCompactHeader ? (
        <div className="w-full">
          {renderTimelineFilter("desktop")}
        </div>
      ) : null}

      {isCase && onCloseCaseWithDetails && (
        <CaseClosureModal
          open={isCaseClosureModalOpen}
          onOpenChange={setIsCaseClosureModalOpen}
          linkedAlerts={linkedCaseAlerts}
          linkedTaskCount={linkedTaskCount}
          initialTags={caseTags}
          isSubmitting={isUpdating}
          onConfirm={(payload) => {
            onCloseCaseWithDetails(payload);
            setIsCaseClosureModalOpen(false);
          }}
        />
      )}
      <TriageRejectionDialog
        open={showAiEscalationDecision && isTriageRejectDialogOpen}
        onOpenChange={setIsTriageRejectDialogOpen}
        onReject={handleRejectAiEscalation}
      />
    </div>
  );
});

export const EntityHeader = EntityHeaderRoot;
