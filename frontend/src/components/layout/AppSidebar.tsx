"use client";

import React, { Fragment, useState, useEffect, useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import Logo from "@/assets/TMS-logo-green.svg?react";

import { DropdownMenu } from "@/components/overlays/DropdownMenu";
import { SidebarRailWithLabels } from "@/components/navigation/SidebarRailWithLabels";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { OPEN_GLOBAL_SEARCH_EVENT, type OpenGlobalSearchDetail } from "@/components/search/globalSearchEvents";
import { useSession } from "@/contexts/sessionContext";
import { useTheme, useThemePalette } from "@/contexts/ThemeContext";
import { resolvePalette } from "@/theme/palette";
import { DEFAULT_PALETTE_PREFERENCE, paletteStyles } from "@/theme/palettePreference";
import { useTimezonePreference } from "@/contexts/TimezoneContext";
import { useSidebarBadgeCounts } from "@/hooks/useDashboard";
import { preloadRoute } from "@/routes/routePages";
import { savedFilterHref } from "@/utils/savedQueueFilters";
import { getIconComponent } from "@/utils/iconMapping";
import { cn } from "@/utils/cn";
import type { SidebarBadgeCount } from "@/types/generated/models/SidebarBadgeCount";
import type { PinnedSharedFilterBadge } from "@/types/generated/models/PinnedSharedFilterBadge";
import styles from "./AppSidebar.module.css";
import { IconWrapper, ToggleGroup, Tooltip } from "@tidemark-security/ux";

import {
  BarChart2,
  Bell,
  BrainCircuit,
  CheckSquare,
  ChevronRight,
  ChevronUp,
  Clock,
  Globe,
  Home,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  NotebookPen,
  Search,
  Settings,
  SportShoe,
  Sun,
  User,
} from "lucide-react";

type NavigationItem = {
  key: string;
  label: string;
  icon: React.ComponentType;
  to: string;
  match: (path: string) => boolean;
  mobileClassName?: string;
  badgeKey?: "alerts" | "cases" | "tasks";
};

const navigationItems: NavigationItem[] = [
  {
    key: "home",
    label: "Home",
    icon: Home,
    to: "/",
    match: (path: string) => path === "/",
    mobileClassName: "h-auto min-h-[48px] w-12 flex-none",
  },
  {
    key: "alerts",
    label: "Alerts",
    icon: Bell,
    to: "/alerts",
    match: (path: string) => path === "/alerts" || path.startsWith("/alerts/"),
    badgeKey: "alerts",
  },
  {
    key: "cases",
    label: "Cases",
    icon: NotebookPen,
    to: "/cases",
    match: (path: string) => path.startsWith("/cases"),
    badgeKey: "cases",
  },
  {
    key: "tasks",
    label: "Tasks",
    icon: CheckSquare,
    to: "/tasks",
    match: (path: string) => path.startsWith("/tasks"),
    badgeKey: "tasks",
  },
  {
    key: "ai-chat",
    label: "AI Chat",
    icon: MessageCircle,
    to: "/ai-chat",
    match: (path: string) => path.startsWith("/ai-chat"),
  },
  {
    key: "reports",
    label: "Reports",
    icon: BarChart2,
    to: "/reports",
    match: (path: string) => path.startsWith("/reports"),
  },
  {
    key: "context-entries",
    label: "Context",
    icon: BrainCircuit,
    to: "/context-entries",
    match: (path: string) => path.startsWith("/context-entries"),
  },
  {
    key: "case-runbooks",
    label: "Runbooks",
    icon: SportShoe,
    to: "/case-runbooks",
    match: (path: string) => path.startsWith("/case-runbooks"),
  },
  {
    key: "admin",
    label: "Admin",
    icon: Settings,
    to: "/admin",
    match: (path: string) => path.startsWith("/admin"),
  },
];

type SidebarItemProps = {
  label: string;
  icon: React.ReactNode;
  mobile?: boolean;
  className?: string;
};

function sidebarItemClassName(mobile?: boolean, className?: string) {
  return cn(
    "group relative flex h-12 w-full shrink-0 items-center justify-center rounded-md p-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-border",
    mobile && "w-12 p-1",
    className,
  );
}

function SidebarItemIcon({ icon, selected }: { icon: React.ReactNode; selected?: boolean }) {
  return (
    <IconWrapper
      aria-hidden="true"
      className={cn(
        "text-heading-2 font-heading-2",
        selected ? "text-accent-1-400" : "text-brand-primary group-hover:text-brand-200 group-active:text-brand-200",
      )}
    >
      {icon}
    </IconWrapper>
  );
}

function SidebarItemTooltip({ label, mobile, children }: {
  label: React.ReactNode;
  mobile?: boolean;
  children: React.ReactElement;
}) {
  return (
    <Tooltip.Provider>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Content side={mobile ? "top" : "right"} align="center" sideOffset={4} className="z-[9999]">
          <div className="text-caption font-caption text-default-font">{label}</div>
        </Tooltip.Content>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

function routeIntentProps(to: string) {
  return {
    onFocus: () => { void preloadRoute(to); },
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== "touch") void preloadRoute(to);
    },
  };
}

// The UX rail's NavItem renders a div. Use a router link as the tooltip trigger
// so keyboard, context-menu and modified clicks get native link behavior.
function SidebarLink({
  label,
  icon,
  to,
  selected,
  mobile,
  className,
  children,
}: SidebarItemProps & { to: string; selected?: boolean; children?: React.ReactNode }) {
  return (
    <SidebarItemTooltip label={children ?? label} mobile={mobile}>
      <Link
        to={to}
        viewTransition
        aria-label={label}
        aria-current={selected ? "page" : undefined}
        className={sidebarItemClassName(mobile, className)}
        {...routeIntentProps(to.split("?")[0])}
      >
        <SidebarItemIcon icon={icon} selected={selected} />
      </Link>
    </SidebarItemTooltip>
  );
}

const SidebarMenuButton = React.forwardRef<
  HTMLButtonElement,
  SidebarItemProps & React.ButtonHTMLAttributes<HTMLButtonElement> & {
    selected?: boolean;
    showChevron?: boolean;
    wideBadge?: boolean;
  }
>(function SidebarMenuButton({ label, icon, mobile, className, selected, showChevron, wideBadge, ...props }, ref) {
  const Chevron = mobile ? ChevronUp : ChevronRight;
  return (
    <SidebarItemTooltip label={label} mobile={mobile}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        className={sidebarItemClassName(mobile, className)}
        {...props}
      >
        <SidebarItemIcon icon={icon} selected={selected} />
        {showChevron && (
          <Chevron
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute z-0 size-3 text-brand-primary",
              mobile ? cn("-top-0.5", wideBadge ? "left-0.5" : "left-2") : "bottom-0.5 right-0.5",
            )}
          />
        )}
      </button>
    </SidebarItemTooltip>
  );
});

function formatBadgeCount(count: number) {
  return count > 99 ? "99+" : count.toString();
}

type SidebarBadge = SidebarBadgeCount & { includeAssigned?: boolean };
type SidebarFilterBadge = Omit<PinnedSharedFilterBadge, "counts"> & { counts: SidebarBadge };

function getSidebarBadgeCount(counts: SidebarBadge) {
  return counts.count ?? counts.unassigned;
}

function describeSidebarBadge(counts: SidebarBadge) {
  const count = getSidebarBadgeCount(counts);
  const items = count === 1 ? "item" : "items";
  return `${count} ${counts.includeAssigned ? "matching" : "unassigned"} ${items}`;
}

type SidebarBadgeGroupProps = {
  counts?: SidebarBadge;
  inline?: boolean;
};

function SidebarNotificationBadge({ counts, inline = false }: SidebarBadgeGroupProps) {
  const count = counts ? getSidebarBadgeCount(counts) : 0;
  if (count <= 0) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex h-4 min-w-4 shrink-0 items-center justify-center border border-black bg-accent-2-primary px-0.5 text-[11px] font-monospace-body font-semibold leading-none text-[color:var(--on-accent-2-primary,black)]",
        !inline && "absolute right-px top-0.5 z-10",
      )}
      aria-hidden="true"
    >
      {formatBadgeCount(count)}
    </span>
  );
}

type SidebarIconWithBadgeProps = {
  icon: React.ReactNode;
  counts?: SidebarBadge;
};

function SidebarIconWithBadge({ icon, counts }: SidebarIconWithBadgeProps) {
  return (
    <span className="inline-flex">
      {icon}
      <SidebarNotificationBadge counts={counts} />
    </span>
  );
}

type SidebarNavLabelProps = {
  label: string;
  counts?: SidebarBadge;
};

function SidebarNavLabel({ label, counts }: SidebarNavLabelProps) {
  const describedBy = counts
    ? `${label}: ${describeSidebarBadge(counts)}`
    : label;

  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate">{label}</span>
      {counts ? <span className="sr-only">{describedBy}</span> : null}
    </span>
  );
}

function QueueMenuItem({ label, to, icon, counts, selected }: {
  label: string;
  to: string;
  icon: React.ReactNode;
  counts?: SidebarBadge;
  selected: boolean;
}) {
  return (
    <DropdownMenu.DropdownItem
      to={to}
      icon={icon}
      aria-label={label}
      aria-current={selected ? "page" : undefined}
      aria-description={counts ? describeSidebarBadge(counts) : undefined}
      label={(
        <span className="flex min-w-0 items-center justify-between gap-2">
          <span className="truncate">{label}</span>
          <SidebarNotificationBadge counts={counts} inline />
        </span>
      )}
      {...routeIntentProps(to.split("?")[0])}
    />
  );
}

function SidebarQueueMenu({ item, counts, pinned, selected, activePinId, mobile }: {
  item: NavigationItem;
  counts?: SidebarBadge;
  pinned: SidebarFilterBadge[];
  selected: boolean;
  activePinId?: string;
  mobile: boolean;
}) {
  const Icon = item.icon;
  const queueLink = (
    <QueueMenuItem label={item.label} icon={<Icon />} to={item.to} counts={counts} selected={selected && !activePinId} />
  );
  const separator = <DropdownMenu.Separator className="my-1 h-px w-full shrink-0 bg-neutral-border" />;
  const filterLinks = pinned.map(({ filter, counts: filterCounts }) => filter.navigation_icon && (
    <QueueMenuItem
      key={filter.id}
      label={filter.name}
      icon={getIconComponent(filter.navigation_icon)}
      to={savedFilterHref(filter)}
      counts={filterCounts}
      selected={activePinId === filter.id}
    />
  ));

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <SidebarMenuButton
          label={item.label}
          icon={<SidebarIconWithBadge icon={<Icon />} counts={counts} />}
          aria-description={counts ? describeSidebarBadge(counts) : undefined}
          selected={selected}
          mobile={mobile}
          showChevron
          wideBadge={counts && formatBadgeCount(getSidebarBadgeCount(counts)).length > 2}
          {...routeIntentProps(item.to)}
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        side={mobile ? "top" : "right"}
        align="start"
        className={cn(
          styles.fullWidthMenu,
          "w-60 min-w-0 max-w-[calc(100vw-1rem)] max-h-[var(--radix-dropdown-menu-content-available-height)]",
          mobile ? "overflow-hidden" : "overflow-y-auto",
        )}
      >
        {mobile ? (
          <>
            <div className="min-h-0 w-full overflow-y-auto">{filterLinks}</div>
            <div className="w-full shrink-0">
              {separator}
              {queueLink}
            </div>
          </>
        ) : (
          <>
            {queueLink}
            {separator}
            {filterLinks}
          </>
        )}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

const desktopFooterSlots = 3;

function SidebarPreferences({ inOverflow = false }: { inOverflow?: boolean }) {
  const { timezonePreference, setTimezonePreference } = useTimezonePreference();
  const { resolvedTheme, setThemePreference } = useTheme();
  const timezoneLabel = timezonePreference === "utc" ? "Timezone (UTC)" : "Timezone (Local)";

  const settings = [
    {
      label: "Display Timezone",
      value: timezonePreference,
      options: [
        { value: "local", label: "Local", icon: MapPin },
        { value: "utc", label: "UTC", icon: Globe },
      ],
      onChange: (value: string) => {
        if (value === "utc" || value === "local") setTimezonePreference(value);
      },
      help: "Datetime inputs are always in your local timezone regardless of this setting.",
    },
    {
      label: "Display Theme",
      value: resolvedTheme,
      options: [
        { value: "light", label: "Light", icon: Sun },
        { value: "dark", label: "Dark", icon: Moon },
      ],
      onChange: (value: string) => {
        if (value === "dark" || value === "light") setThemePreference(value);
      },
    },
  ];

  if (inOverflow) {
    return (
      <DropdownMenu.Sub>
        <DropdownMenu.SubTrigger className="flex h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-body font-body text-default-font outline-none data-[highlighted]:bg-neutral-100">
          <IconWrapper aria-hidden="true"><Clock /></IconWrapper>
          <span className="flex-1">{timezoneLabel}</span>
          <IconWrapper aria-hidden="true"><ChevronRight /></IconWrapper>
        </DropdownMenu.SubTrigger>
        <DropdownMenu.Portal>
          <DropdownMenu.SubContent
            sideOffset={4}
            collisionPadding={8}
            className="z-[var(--z-popover)] min-w-48 rounded-md border border-neutral-border bg-neutral-50 p-1 shadow-overlay"
          >
            {settings.map(({ label, value, options, onChange }) => (
              <DropdownMenu.Group key={label} aria-label={label}>
                <DropdownMenu.Label className="px-3 py-1 text-caption-bold font-caption-bold text-subtext-color">
                  {label}
                </DropdownMenu.Label>
                {options.map((option) => (
                  <DropdownMenu.DropdownItem
                    key={option.value}
                    role="menuitemradio"
                    aria-checked={value === option.value}
                    icon={<option.icon />}
                    label={option.label}
                    onSelect={(event) => {
                      event.preventDefault();
                      onChange(option.value);
                    }}
                  />
                ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.SubContent>
        </DropdownMenu.Portal>
      </DropdownMenu.Sub>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <SidebarMenuButton label={timezoneLabel} icon={<Clock />} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content side="right" align="end" sideOffset={8}>
        <div className="flex max-w-[256px] flex-col gap-3 px-2 py-2">
          {settings.map(({ label, value, options, onChange, help }, index) => (
            <Fragment key={label}>
              {index > 0 && <div className="h-px w-full bg-neutral-border" />}
              <span className="text-caption-bold font-caption-bold text-default-font">{label}</span>
              <ToggleGroup type="single" value={value} onValueChange={onChange} className="w-full justify-start">
                {options.map((option) => (
                  <ToggleGroup.Item
                    key={option.value}
                    value={option.value}
                    icon={<option.icon />}
                    className="flex-1 justify-center"
                  >
                    {option.label}
                  </ToggleGroup.Item>
                ))}
              </ToggleGroup>
              {help && <span className="text-caption text-default-font">{help}</span>}
            </Fragment>
          ))}
        </div>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

function SidebarOverflowMenu({ mobile, isAdmin, pathname, selected, children }: {
  mobile: boolean;
  isAdmin: boolean;
  pathname: string;
  selected: boolean;
  children: React.ReactNode[];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <SidebarMenuButton
          label="More navigation"
          icon={<Menu />}
          mobile={mobile}
          selected={selected}
          className={mobile ? "only:ml-auto" : "mt-auto"}
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content
        side={mobile ? "top" : "right"}
        align="end"
        className={cn(styles.fullWidthMenu, "w-60 min-w-0 max-w-[calc(100vw-1rem)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto")}
      >
        {children}
        {children.length > 0 && <DropdownMenu.Separator className="my-1 h-px w-full shrink-0 bg-neutral-border" />}
        {mobile ? (
          <>
            <QueueMenuItem label="Search" to="/search" icon={<Search />} selected={pathname === "/search"} />
            {isAdmin && <QueueMenuItem label="Admin" to="/admin" icon={<Settings />} selected={pathname.startsWith("/admin")} />}
          </>
        ) : <SidebarPreferences inOverflow />}
        <QueueMenuItem label="Profile" to="/profile" icon={<User />} selected={pathname === "/profile"} />
        <QueueMenuItem label="Logout" to="/logout" icon={<Lock />} selected={pathname === "/logout"} />
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

function SidebarNavigation({ mobile = false }: { mobile?: boolean }) {
  const { pathname, search } = useLocation();
  const { isAdmin } = useSession();
  const { data: sidebarBadgeCounts } = useSidebarBadgeCounts();
  const items = navigationItems.filter((item) => item.key !== "admin" || (isAdmin && !mobile));
  const listRef = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState(Infinity);

  const includeAssigned = sidebarBadgeCounts?.settings?.include_assigned;
  const pinned = (sidebarBadgeCounts?.pinned_shared_filters ?? sidebarBadgeCounts?.pinned_alert_filters ?? [])
    .filter(({ filter }) => filter.navigation_icon)
    .map(({ filter, counts }) => ({ filter, counts: { ...counts, includeAssigned } }));
  const utilitySlots = mobile ? 1 : desktopFooterSlots;
  const pinsInMenus = slots < items.length + pinned.length + utilitySlots;
  const footerInMenu = !mobile && slots < items.length + desktopFooterSlots;
  const showMenu = mobile || footerInMenu;
  const visibleCount = showMenu ? Math.max(0, slots - 1) : items.length;
  const hiddenItems = items.slice(visibleCount);
  const pinId = new URLSearchParams(search).get("saved_filter");

  useLayoutEffect(() => {
    const list = listRef.current;
    const viewport = list?.parentElement;
    if (!list || !viewport || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const viewportSize = mobile ? viewport.clientWidth : viewport.clientHeight;
      const firstItem = list.firstElementChild;
      if (!viewportSize || !firstItem) return;
      const { paddingTop, paddingBottom, paddingLeft, paddingRight } = getComputedStyle(viewport);
      const padding = mobile
        ? parseFloat(paddingLeft) + parseFloat(paddingRight)
        : parseFloat(paddingTop) + parseFloat(paddingBottom);
      const { columnGap, rowGap } = getComputedStyle(list);
      const gap = parseFloat(mobile ? columnGap : rowGap) || 0;
      const { width, height } = firstItem.getBoundingClientRect();
      const itemSize = mobile ? width : height;
      if (itemSize) setSlots(Math.max(0, Math.floor((viewportSize - padding + gap) / (itemSize + gap))));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(list);
    return () => observer.disconnect();
  }, [mobile]);

  const itemState = (item: NavigationItem) => {
    const queueCounts = item.badgeKey ? sidebarBadgeCounts?.[item.badgeKey] : undefined;
    const counts = queueCounts ? { ...queueCounts, includeAssigned } : undefined;
    const queuePins = pinned.filter(({ filter }) => filter.queue === item.badgeKey);
    const selected = item.match(pathname);
    const activePinId = selected ? queuePins.find(({ filter }) => filter.id === pinId)?.filter.id : undefined;
    return { counts, queuePins, selected, activePinId };
  };

  const links = items.slice(0, visibleCount).map((item) => {
    const Icon = item.icon;
    const { counts, queuePins, selected, activePinId } = itemState(item);
    if (pinsInMenus && queuePins.length > 0) {
      return <SidebarQueueMenu key={item.key} item={item} counts={counts} pinned={queuePins} selected={selected} activePinId={activePinId} mobile={mobile} />;
    }
    const queueLinks = (
      <>
        <SidebarLink
          label={item.label}
          to={item.to}
          className={cn(mobile && item.mobileClassName, queuePins.length > 0 && styles.queueParent)}
          icon={<SidebarIconWithBadge icon={<Icon />} counts={counts} />}
          selected={selected && !activePinId}
          mobile={mobile}
        >
          <SidebarNavLabel label={item.label} counts={counts} />
        </SidebarLink>
        {queuePins.map(({ filter, counts }, index) => filter.navigation_icon && (
          <SidebarLink
            key={filter.id}
            label={filter.name}
            to={savedFilterHref(filter)}
            className={cn(!mobile && "ps-4", styles.pinnedLink, index === queuePins.length - 1 && styles.lastPinnedLink)}
            icon={<SidebarIconWithBadge icon={getIconComponent(filter.navigation_icon)} counts={counts} />}
            selected={activePinId === filter.id}
            mobile={mobile}
          >
            <SidebarNavLabel label={filter.name} counts={counts} />
          </SidebarLink>
        ))}
      </>
    );
    return queuePins.length > 0
      ? <div key={item.key} className={styles.queueGroup}>{queueLinks}</div>
      : <Fragment key={item.key}>{queueLinks}</Fragment>;
  });

  return (
    <div
      ref={listRef}
      className={cn(
        styles.queueLinks,
        "flex w-full shrink-0",
        mobile ? "items-center justify-between" : "grow flex-col",
        mobile && styles.horizontal,
      )}
    >
      {links}
      {showMenu ? (
        <SidebarOverflowMenu mobile={mobile} isAdmin={isAdmin} pathname={pathname} selected={hiddenItems.some((item) => item.match(pathname))}>
          {hiddenItems.map((item) => {
            const Icon = item.icon;
            const { counts, queuePins, selected, activePinId } = itemState(item);
            return (
              <DropdownMenu.Group key={item.key} aria-label={item.label} className="w-full shrink-0">
                <QueueMenuItem label={item.label} to={item.to} icon={<Icon />} counts={counts} selected={selected && !activePinId} />
                {queuePins.map(({ filter, counts }) => filter.navigation_icon && (
                  <QueueMenuItem
                    key={filter.id}
                    label={filter.name}
                    to={savedFilterHref(filter)}
                    icon={<span className="inline-flex ps-3">{getIconComponent(filter.navigation_icon)}</span>}
                    counts={counts}
                    selected={activePinId === filter.id}
                  />
                ))}
              </DropdownMenu.Group>
            );
          })}
        </SidebarOverflowMenu>
      ) : (
        <div className="mt-auto flex w-full shrink-0 flex-col gap-1">
          <SidebarPreferences />
          <SidebarLink label="Profile" icon={<User />} to="/profile" selected={pathname === "/profile"} />
          <SidebarLink label="Logout" icon={<Lock />} to="/logout" />
        </div>
      )}
    </div>
  );
}

// Scope the palette to the rail. Portalled menus and appearance controls
// continue to use the page's actual appearance preference.
function SidebarRail(props: React.ComponentProps<typeof SidebarRailWithLabels>) {
  const { palettePreference } = useThemePalette();
  const preference = palettePreference ?? DEFAULT_PALETTE_PREFERENCE;
  const style = React.useMemo(() => ({
    ...paletteStyles(resolvePalette(preference.method, "dark", preference.draft)),
    colorScheme: "dark",
  }), [preference]);
  return <SidebarRailWithLabels {...props} className={cn("text-default-font", props.className)} style={style} />;
}

export function DesktopSidebar() {
  const { pathname } = useLocation();

  return (
    <SidebarRail
      className="mobile:hidden"
      header={
        <>
          <Link
            to="/"
            viewTransition
            aria-label="Tidemark home"
            className="block flex-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-border"
            {...routeIntentProps("/")}
          >
            <Logo width="64" height="64" aria-hidden="true" focusable="false" />
          </Link>
          <SidebarLink label="Search" icon={<Search />} to="/search" selected={pathname === "/search"} />
        </>
      }
    >
      <SidebarNavigation />
    </SidebarRail>
  );
}

export function MobileSidebar() {
  return (
    <SidebarRail className="hidden mobile:flex mobile:flex-none mobile:z-50" mobile>
      <SidebarNavigation mobile />
    </SidebarRail>
  );
}

export function SearchOverlay() {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [initialTags, setInitialTags] = useState<string[]>([]);
  const [searchRequestKey, setSearchRequestKey] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const handleOpenSearch = (event: Event) => {
      const detail = (event as CustomEvent<OpenGlobalSearchDetail>).detail;

      setInitialTags(detail?.tags ?? []);
      setSearchRequestKey((current) => current + 1);
      setIsSearchOpen(true);
    };

    window.addEventListener(OPEN_GLOBAL_SEARCH_EVENT, handleOpenSearch);
    return () => window.removeEventListener(OPEN_GLOBAL_SEARCH_EVENT, handleOpenSearch);
  }, []);

  return (
    <GlobalSearch
      open={isSearchOpen}
      onOpenChange={setIsSearchOpen}
      initialTags={initialTags}
      searchRequestKey={searchRequestKey}
    />
  );
}
