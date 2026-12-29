import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVisibleTimelineLinks } from '@/components/timeline/entry/useVisibleTimelineLinks';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Columns3, Maximize2, Moon, Sun, Trash2 } from 'lucide-react';
import { Button, IconButton, ToggleGroup } from '@tidemark-security/ux';
import '@/components/timeline/eventHandlers';
import { timelineItemStatusClass } from '@/components/data-display/TimelineItemAppearance';
import { cn } from '@/utils/cn';
import { TimelineTable } from '@/components/timeline/TimelineTable';
import { TimelineItemRenderer } from '@/components/timeline/TimelineItemRenderer';
import { useTheme } from '@/contexts/ThemeContext';
import { useCaseDetail } from '@/hooks/useCaseDetail';
import {
  isAIAgentItem, isAIAgentSessionItem, isAttachmentItem, isInternalActorItem, isNetworkTrafficItem,
  isNoteItem, isObservableItem, isProcessItem, isProcessTreeItem, isRegistryChangeItem, isSystemItem,
  isTaskItem, isThreatActorItem, type TimelineItem,
} from '@/types/timeline';
import { getTimelineTags } from '@/components/timeline/timelineItemMetadata';
import { getTimelineItems } from '@/utils/timelineHelpers';
import { getTimelineItemIcon, getTimelineItemLabel } from '@/utils/timelineMapping';
import { TimelineEntryCard } from '@/components/timeline/entry/TimelineEntryCard';
import styles from './TimelineComparison.module.css';

const sizes = ['row', 'compact', 'full'] as const;
type Size = typeof sizes[number];
const sizeLabel = { row: 'Row', compact: 'Compact', full: 'Full' };

const caseId = 1;
const context = { entityType: 'case', entityId: caseId, linkedEntityCollapseState: {} } as const;
const types = [
  'system', 'observable', 'network_traffic', 'process', 'process_tree', 'registry_change',
  'internal_actor', 'external_actor', 'threat_actor', 'email', 'note', 'attachment', 'link',
  'forensic_artifact', 'ttp', 'ai_agent', 'ai_agent_session', 'alert', 'case', 'task', '_deleted',
] as const satisfies readonly TimelineItem['type'][];

function itemLabel(type: string) {
  return type === '_deleted' ? 'Deleted item' : getTimelineItemLabel(type);
}

interface Example {
  name: string;
  source: TimelineItem;
}

// All addresses and provider results are local demonstration data.
const workstation = '192.0.2.17';
const relay = '198.51.100.42';
const addresses = {
  [workstation]: { databases: {
    'GeoLite2-City': { city: { name: 'Brisbane' }, country: { iso_code: 'AU', name: 'Australia' } },
    'GeoLite2-ASN': { autonomous_system_number: 64500, autonomous_system_organization: 'Lantern Operations' },
  } },
  [relay]: { databases: {
    'GeoLite2-City': { city: { name: 'Auckland' }, country: { iso_code: 'NZ', name: 'New Zealand' } },
    'GeoLite2-ASN': { autonomous_system_number: 64501, autonomous_system_organization: 'Lantern Hosting' },
    'GeoIP2-Anonymous-IP': { is_anonymous_vpn: true },
  } },
};
function correlation(ip: string) {
  const matches = ip === relay ? [
    { entity_type: 'case', human_id: 'CAS-0000002', title: 'Lantern | Maintenance window', status: 'NEW', priority: 'MEDIUM' },
    { entity_type: 'alert', human_id: 'ALT-0000001', title: 'Lantern | Inventory sync outside baseline', status: 'NEW', priority: 'MEDIUM' },
  ] : [];
  return { observable_type: 'IP', observable_value: ip, max_lookback_days: 30, match_count: matches.length, matches };
}

function variants(item: TimelineItem, now: number): Example[] {
  if (isSystemItem(item)) {
    const base = { ...item, enrichment_status: null, enrichments: {}, is_critical: false, is_high_risk: false, is_privileged: false, is_internet_facing: false, is_legacy: false };
    return [
      { name: 'Critical', source: { ...base, is_critical: true } },
      { name: 'Privileged', source: { ...base, is_privileged: true } },
      { name: 'High risk', source: { ...base, is_high_risk: true } },
      { name: 'Internet facing', source: { ...base, is_internet_facing: true } },
      { name: 'Legacy', source: { ...base, is_legacy: true } },
      { name: 'Critical + legacy', source: { ...base, is_critical: true, is_legacy: true } },
      { name: 'Default', source: base },
      { name: 'ServiceNow', source: { ...base, ip_address: workstation, enrichments: {
        servicenow: { source_table: 'cmdb_ci_computer', name: item.hostname, asset_tag: 'LT-0417', ci_type: 'Laptop', install_status: 'Installed' },
      } } },
      { name: 'IP enrichment', source: { ...base, ip_address: workstation, is_critical: true, enrichments: {
        maxmind: { results: { [workstation]: addresses[workstation] } },
        cross_case_observable: correlation(workstation),
      } } },
    ];
  }
  if (isObservableItem(item)) {
    const base = { ...item, enrichment_status: null, enrichments: {} };
    const ip = { ...base, observable_type: 'IP' as const, observable_value: relay, description: 'Inventory relay address.' };
    return [
      { name: 'Default', source: base },
      { name: 'IPv6', source: { ...ip, observable_value: '2001:db8:8f31:70a0::42', description: 'Secondary address for the relay.' } },
      { name: 'Hash', source: { ...base, observable_type: 'HASH', observable_value: 'da0e24e8b2d712965c249c8b15573d3159e55a4dbb3c68fc029ee7907f901837', description: 'Inventory manifest digest.' } },
      { name: 'IP matches', source: { ...ip, enrichments: {
        maxmind: { results: { [relay]: addresses[relay] } }, cross_case_observable: correlation(relay),
      } } },
      { name: 'No matches', source: { ...ip, observable_value: workstation, description: 'Workstation address.',
        enrichments: { cross_case_observable: correlation(workstation) } } },
      { name: 'New provider', source: { ...base, enrichments: {
        certificate_inventory: { issuer: 'Lantern Test CA', wildcard: false, country_code: 'AU',
          valid_until: '2027-07-01', alternative_names: ['relay.lantern.example', 'sync.lantern.example'] },
      } } },
      { name: 'Mixed sources', source: { ...ip, enrichments: {
        maxmind: { results: { [relay]: addresses[relay] } }, cross_case_observable: correlation(relay),
        reputation_feed: { classification: 'Shared hosting', report_count: 0, categories: ['Hosting', 'Infrastructure'] },
      } } },
      { name: 'Partial failure', source: { ...ip, enrichments: {
        maxmind: { results: { [relay]: addresses[relay] } }, reputation_feed: { error: 'Lookup timed out' },
      } } },
      { name: 'In progress', source: { ...ip, enrichment_status: 'in_progress' } },
      { name: 'Failed', source: { ...ip, enrichment_status: 'failed' } },
    ];
  }
  if (isNetworkTrafficItem(item)) {
    const base = { ...item, enrichment_status: null, enrichments: {} };
    return [
      { name: 'Default', source: base },
      { name: 'IPv6', source: { ...base, source_ip: '2001:db8:8f31:70a0::17', destination_ip: '2001:db8:8f31:70a0::42' } },
      { name: 'Both endpoints', source: { ...base, source_ip: workstation, destination_ip: relay, enrichments: {
        maxmind: { results: addresses },
        cross_case_observable: { ...correlation(workstation), correlations: [correlation(workstation), correlation(relay)] },
      } } },
    ];
  }
  if (isProcessItem(item)) {
    return [
      { name: 'Default', source: item },
      { name: 'Long command', source: {
        ...item, process_name: 'InventoryReport.exe', process_id: 4212, parent_process_id: 4180,
        command_line: '"InventoryReport.exe" --report "Lantern workstation inventory" --format csv --include hardware,software,services --site north --output "Maintenance window report.csv"',
        exit_code: 2, duration: 0, description: 'The report stopped before writing the inventory file.',
      } },
      { name: 'Partial record', source: {
        ...item, process_id: 1704, process_name: 'InventoryService.exe', command_line: null,
        user_account: null, parent_process_id: null, exit_code: null, duration: null,
        description: 'Only the service name and process ID were captured.',
      } },
    ];
  }
  if (isProcessTreeItem(item)) {
    return [
      { name: 'Default', source: item },
      { name: 'Signals', source: {
        ...item, description: 'Inspect the report worker and its account before closing the alert.',
        processes: item.processes.map((node, index) => ({
          ...node, started_at: item.timestamp, user_account: index ? 'LANTERN\\svc-inventory' : 'SYSTEM',
          ...(node.is_alert_source && { is_signed: false, verdict: 'suspicious' as const,
            verdict_reason: 'Unsigned worker in a scheduled inventory job.', file_writes: 2, network_connections: 1 }),
        })),
      } },
    ];
  }
  if (isRegistryChangeItem(item)) return [
    { name: 'Modified', source: item },
    { name: 'Created', source: { ...item, operation: 'CREATE', old_data: null, new_data: '09:15', description: 'First schedule recorded for this endpoint.' } },
    { name: 'Deleted', source: { ...item, operation: 'DELETE', new_data: null, description: 'The old local schedule was removed.' } },
  ];
  if (isThreatActorItem(item)) return [
    { name: 'Scored', source: item },
    { name: 'Unscored', source: { ...item, confidence: null, description: 'Attribution pending analyst review.' } },
  ];
  if (isNoteItem(item)) return [
    { name: 'Default', source: item },
    { name: 'Formatted', source: { ...item, description: '**Morning review** — compare `InventorySync.exe` with the signed manifest.\n\n- Verify the schedule with Operations.\n- Review the attached report before closing the case.',
      tags: ['lantern', 'handoff', 'maintenance', 'endpoint', 'inventory', 'morning-review'] } },
  ];
  if (isAttachmentItem(item)) {
    const pending = { ...item, file_name: 'lantern-operations-inventory-reconciliation.csv', mime_type: 'text/csv',
      storage_key: null, upload_storage_key: null, file_hash: null, url: null, description: 'Reconciliation report from Operations.' };
    return [
      { name: 'Complete', source: item },
      { name: 'Uploading', source: { ...pending, upload_status: 'UPLOADING' } },
      { name: 'Failed', source: { ...pending, upload_status: 'FAILED' } },
    ];
  }
  if (isAIAgentItem(item)) return [
    { name: 'Default', source: item },
    { name: 'Blocked', source: { ...item, activity: 'file_write', outcome: 'blocked', file_path: 'reports/maintenance-summary.csv',
      tool_name: 'Write', exit_code: null, description: 'The read-only review could not save the report.' } },
  ];
  if (isAIAgentSessionItem(item)) return [
    { name: 'Default', source: item },
    { name: 'Failed tool', source: { ...item, description: 'The report was not available for review.', session: {
      ...item.session, started: '09:24', ended: '09:25', entries: [
        { type: 'user', id: 'request', time: '09:24', text: 'Check the reconciliation report.' },
        { type: 'tool', id: 'lookup', time: '09:24', kind: 'read', tool: 'Read', target: 'reports/maintenance-summary.csv', outcome: 'Failed', output: 'File not found.' },
        { type: 'assistant', id: 'result', time: '09:25', text: 'The report is missing. I could not verify the schedule.' },
      ],
    } } },
  ];
  if (isInternalActorItem(item)) {
    const base = {
      ...item, is_high_risk: false, is_vip: false, is_privileged: false,
      is_contractor: false, is_service_account: false, enrichment_status: null, enrichments: {},
    };
    return [
      { name: 'Default', source: base },
      { name: 'High risk', source: { ...base, is_high_risk: true } },
      { name: 'VIP', source: { ...base, is_vip: true } },
      { name: 'Privileged', source: { ...base, is_privileged: true } },
      { name: 'Contractor', source: { ...base, is_contractor: true } },
      { name: 'Service account', source: { ...base, is_service_account: true } },
      { name: 'Disabled', source: { ...base, enrichments: { entra_id: { account_enabled: false } } } },
      { name: 'VIP + high risk', source: { ...base, is_vip: true, is_high_risk: true } },
      { name: 'Google Workspace', source: { ...base, enrichments: { google_workspace: {
        display_name: 'Mara Chen', primary_email: 'mara@lantern.example', department: 'IT Support',
        job_title: 'Systems analyst', org_unit_path: '/Operations/IT', suspended: true,
      } } } },
      { name: 'ServiceNow', source: { ...base, enrichments: { servicenow: {
        source_table: 'sys_user', user_name: 'mchen', display_name: 'Mara Chen', job_title: 'Asset manager',
        department: 'Technology', company: 'Lantern Operations', active: 'true',
      } } } },
      { name: 'Entra ID', source: { ...base, enrichments: { entra_id: {
        account_enabled: true, department: 'Finance', job_title: 'Analyst', office: 'Brisbane', manager_name: 'Alex Morgan',
      } } } },
      { name: 'LDAP', source: { ...base, enrichments: { ldap: {
        sam_account_name: 'mchen', department: 'Operations', job_title: 'Team lead', office: 'Auckland', manager_cn: 'Alex Morgan',
      } } } },
    ];
  }
  if (isTaskItem(item)) {
    const base = { ...item, status: 'TODO' as const, due_date: null };
    const due = (hours: number) => new Date(now + hours * 3600000).toISOString();
    return [
      { name: 'Default', source: base },
      { name: 'In progress', source: { ...base, status: 'IN_PROGRESS', due_date: due(96) } },
      { name: 'Due soon', source: { ...base, due_date: due(12) } },
      { name: 'Overdue', source: { ...base, due_date: due(-24) } },
      { name: 'Completed', source: { ...base, status: 'DONE', due_date: due(-24) } },
    ];
  }
  return [{ name: '', source: item }];
}

const ComparisonRow = memo(function ComparisonRow({ source, name, anchor, proposed, focus, seen }: Example & {
  anchor: string;
  seen: boolean;
  proposed: boolean;
  focus?: Size;
}) {
  const [changes, setChanges] = useState<{ flagged?: boolean; highlighted?: boolean }>({});
  const item = { ...source, ...changes, replies: {} };
  const actions = {
    isolatedPreview: true,
    onFlag: () => setChanges({ ...changes, flagged: !item.flagged }),
    onHighlight: () => setChanges({ ...changes, highlighted: !item.highlighted }),
  };

  const type = source.type ?? 'note';
  return <section data-link-scope={anchor} id={anchor} aria-label={[itemLabel(type), name].filter(Boolean).join(' · ')}
    className={cn(styles.row, timelineItemStatusClass(item))}>
    {proposed ? sizes.map(size => (!focus || focus === size) && <div key={size}>
      <TimelineEntryCard item={item} entityId={caseId} entityType="case" size={size} resolveLinkTemplates={seen} {...actions} />
    </div>) : <>
      <div>
        <TimelineTable items={[item]} context={context} sortBy="timestamp" actions={actions} />
      </div>
      {(['compact', 'full'] as const).map(variant => (
        <div key={variant}>
          <TimelineItemRenderer
            {...context}
            {...actions}
            item={item}
            variant={variant}
            resolveLinkTemplates={seen}
            index={0}
            total={1}
            sortBy="timestamp"
            hideReplies
          />
        </div>
      ))}
    </>}
  </section>;
});

export default function TimelineComparison() {
  const { data, isLoading, error, refetch } = useCaseDetail(caseId);
  const { resolvedTheme, setThemePreference } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const query = new URLSearchParams(location.search);
  const proposed = query.get('design') === 'proposed';
  const focus = proposed ? sizes.find(size => size === query.get('size')) : undefined;
  const [now] = useState(Date.now);
  const [width, setWidth] = useState('fit');
  const [active, setActive] = useState<string>(types[0]);
  const viewport = useRef<HTMLDivElement>(null);
  const headings = useRef<HTMLDivElement>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const index = useRef<HTMLElement>(null);
  const indexToggle = useRef<HTMLButtonElement>(null);
  const restore = useRef<{ id: string; offset: number; button?: Size | 'all' } | null>(null);
  const comparisonScrollLeft = useRef(0);
  const pinned = useRef<{ top: number; observer: ResizeObserver | null } | null>(null);
  const dark = resolvedTheme === 'dark';
  const groups = useMemo(() => {
    const items = getTimelineItems(data ?? null);
    // Pin each example to the original Lantern evidence. Newly uploaded files,
    // imported mail and saved variants should never become the next base sample.
    const examples = new Map<TimelineItem['type'], TimelineItem>();
    for (const item of items) {
      const tags = getTimelineTags(item);
      if (tags.includes('lantern-variant')) continue;
      const current = examples.get(item.type);
      if (!current || (tags.includes('lantern') && !getTimelineTags(current).includes('lantern'))) {
        examples.set(item.type, item);
      }
    }
    if (data && !examples.has('_deleted')) {
      examples.set('_deleted', {
        type: '_deleted', id: 'deleted-preview', original_type: 'note',
        deleted_by: data.created_by, deleted_at: data.updated_at, original_timestamp: data.created_at,
      });
    }

    return types.map(type => {
      const item = examples.get(type);
      const rows = item ? variants(item, now).map((example, index) => ({
        ...example,
        anchor: index === 0 ? type : type + '-' + example.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      })) : [];
      return { type, rows };
    });
  }, [data, now]);
  const seen = useVisibleTimelineLinks(viewport, groups);

  // Keep the same part of the selected example on screen when its layout changes.
  function rememberPosition(button?: Size | 'all') {
    const section = document.getElementById(active);
    const offset = section && headings.current
      ? headings.current.getBoundingClientRect().bottom - section.getBoundingClientRect().top : 0;
    restore.current = { id: active, offset: Math.max(0, offset), button };
  }

  useLayoutEffect(() => {
    const root = viewport.current;
    const bar = headings.current;
    if (!root || !bar) return;
    const pending = restore.current;
    restore.current = null;
    const id = pending?.id || location.hash.slice(1);
    const section = document.getElementById(id);
    if (pending?.button) {
      root.scrollLeft = pending.button === 'all' ? 0 : comparisonScrollLeft.current;
      const button = bar.querySelector<HTMLButtonElement>(`[data-view="${pending.button}"]`);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    if (!section || !root.contains(section)) return;
    setActive(id);

    // Baseline cards can grow once an offscreen preview or template link loads.
    // Keep the selected variant anchored until the user scrolls away.
    const align = () => {
      const bounds = section.getBoundingClientRect();
      const offset = Math.min(pending?.offset ?? 0, bounds.height - 2);
      root.scrollTop += bounds.top - bar.getBoundingClientRect().bottom + offset;
      pinned.current = { top: root.scrollTop, observer };
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(align);
    align();
    if (bar.parentElement) observer?.observe(bar.parentElement);
    return () => {
      observer?.disconnect();
      pinned.current = null;
    };
  }, [location, data?.id, width]);

  useLayoutEffect(() => {
    const current = index.current?.querySelector<HTMLElement>('[aria-current]');
    const parent = index.current?.querySelector<HTMLElement>('[data-selected]');
    const target = current?.offsetHeight ? current : parent;
    target?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active, indexOpen, data?.id]);

  useEffect(() => {
    if (!indexOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !index.current?.contains(event.target)) setIndexOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [indexOpen]);

  function changeView(next: boolean, size?: Size) {
    if (size) comparisonScrollLeft.current = viewport.current?.scrollLeft ?? 0;
    rememberPosition(size ? 'all' : next && focus ? focus : undefined);
    const search = next ? '?design=proposed' + (size ? '&size=' + size : '') : '';
    navigate({ search, hash: '#' + active }, { replace: true });
  }

  function changeWidth(value: string) {
    if (!value || value === width) return;
    rememberPosition();
    setWidth(value);
  }

  function closeIndex() {
    if (!indexOpen) return;
    indexToggle.current?.focus({ preventScroll: true });
    setIndexOpen(false);
  }

  function trackSection() {
    const root = viewport.current;
    if (!root || root.scrollTop === pinned.current?.top) return;
    pinned.current?.observer?.disconnect();
    pinned.current = null;
    const top = root.getBoundingClientRect().top + (headings.current?.offsetHeight ?? 40) + 1;
    const sections = Array.from(root.querySelectorAll('section[id]'));
    const current = sections.reverse().find(section => section.getBoundingClientRect().top <= top);
    if (current) setActive(current.id);
  }

  return (
    <main className="fixed inset-0 flex flex-col overflow-clip bg-default-background text-body font-body text-default-font">
      <header className="flex flex-wrap items-center gap-3 border-b border-neutral-border px-4 py-2">
        <Columns3 size={19} />
        <h1 className="text-heading-2 font-heading-2">Timeline comparison</h1>
        {data && <Link className="flex items-center gap-1 text-caption text-subtext-color hover:underline" to={`/cases/${data.human_id}`}>
          {data.human_id} <ArrowUpRight size={14} />
        </Link>}
        <div role="tablist" aria-label="Timeline design" className={styles.tabs}>
          {(['Current', 'Proposed'] as const).map((name, index) => {
            const selected = proposed === !!index;
            return <button key={name} type="button" role="tab" id={'tab-' + name} aria-controls="timeline-examples"
              aria-selected={selected} tabIndex={selected ? 0 : -1} onClick={() => { if (!selected) changeView(!!index); }}
              onKeyDown={event => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'Home' ? false : event.key === 'End' ? true : !proposed;
                document.getElementById(next ? 'tab-Proposed' : 'tab-Current')?.focus();
                if (next !== proposed) changeView(next);
              }}>{name}</button>;
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <span className="text-caption text-subtext-color">Column width</span>
          <ToggleGroup value={width} onValueChange={changeWidth} aria-label="Column width">
            {['fit', '480', '720', '960'].map(value => (
              <ToggleGroup.Item icon={null} key={value} value={value}>{value === 'fit' ? 'Fit' : value + ' px'}</ToggleGroup.Item>
            ))}
          </ToggleGroup>
          <IconButton variant="neutral-tertiary" icon={dark ? <Sun /> : <Moon />}
            aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            onClick={() => setThemePreference(dark ? 'light' : 'dark')} />
        </div>
      </header>
      {isLoading && <div className="m-auto">Loading timeline…</div>}
      {error && !data && <div className="m-auto flex items-center gap-3">Could not load the showcase case.
        <Button onClick={() => refetch()}>Retry</Button>
      </div>}
      {data && <div className="flex min-h-0 flex-1" role="tabpanel" id="timeline-examples"
        aria-labelledby={proposed ? 'tab-Proposed' : 'tab-Current'}>
        <nav ref={index} className={styles.index} aria-label="Timeline item types" data-open={indexOpen || undefined}
          onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIndexOpen(false); }}
          onKeyDown={event => { if (event.key === 'Escape') closeIndex(); }}>
          <div className={styles.indexPanel}>
            <button type="button" ref={indexToggle} className={styles.indexToggle} aria-controls="timeline-index"
              aria-label="Browse timeline variants" title="Browse timeline variants" aria-expanded={indexOpen}
              onClick={() => setIndexOpen(open => !open)}><span>Timeline variants</span></button>
            <div id="timeline-index" className={styles.indexList}>
              {groups.map(({ type, rows }) => {
                const Icon = type === '_deleted' ? Trash2 : getTimelineItemIcon(type);
                const label = itemLabel(type);
                const selected = active === type || active.startsWith(type + '-');
                return <Fragment key={type}>
                  <Link to={{ search: location.search, hash: '#' + type }} title={label} aria-label={label}
                    data-selected={selected || undefined} aria-current={selected && rows.length < 2 ? 'location' : undefined}
                    onClick={() => { if (rows.length < 2) closeIndex(); }}>
                    <Icon size={16} /><span>{label}</span>
                  </Link>
                  {selected && rows.length > 1 && <div className={styles.variants}>
                    {rows.map(row => <Link key={row.anchor} to={{ search: location.search, hash: '#' + row.anchor }}
                      onClick={closeIndex} aria-current={active === row.anchor ? 'location' : undefined}>{row.name}</Link>)}
                  </div>}
                </Fragment>;
              })}
            </div>
          </div>
        </nav>
        <div className={styles.viewport} ref={viewport} onScroll={trackSection}>
          <div className={cn(styles.sheet, proposed && styles.proposed, focus && styles.single)} data-focus={focus}
            style={{ width: width === 'fit' ? '100%' : Number(width) * (focus ? 1 : 3) }}>
            <div ref={headings} className={styles.headings}>
              {focus ? <div>
                <button type="button" data-view="all" onClick={() => changeView(true)}><Columns3 size={16} />All sizes</button>
                <span>{sizeLabel[focus]} timeline</span>
              </div> : sizes.map(size => <div key={size}>
                {proposed ? <button type="button" data-view={size} title={'View ' + sizeLabel[size] + ' timeline'}
                  aria-label={'View ' + sizeLabel[size] + ' timeline'} onClick={() => changeView(true, size)}>
                  {sizeLabel[size]}<Maximize2 size={14} />
                </button> : sizeLabel[size]}
              </div>)}
            </div>
            {groups.map(({ type, rows }) => {
              if (rows.length) return rows.map(row => <ComparisonRow key={row.anchor} {...row} seen={seen.has(row.anchor)} proposed={proposed} focus={focus} />);
              return <section key={type} id={type} className={styles.row}>
                <p className="col-span-3 p-4 text-subtext-color">No {itemLabel(type)} example in this case.</p>
              </section>;
            })}
          </div>
        </div>
      </div>}
    </main>
  );
}
