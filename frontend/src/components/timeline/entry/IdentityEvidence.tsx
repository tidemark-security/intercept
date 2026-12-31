import type { ReactNode } from 'react';
import { ArrowRight, GitBranch, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@tidemark-security/ux';
import { CountryCode } from '@/components/data-display/CountryCode';
import { correlationFor } from '@/components/timeline/AddressEnrichment';
import { CorrelationMatches, CrossCaseObservableEnrichmentBlock, getEntityHref } from '@/components/timeline/CrossCaseObservableEnrichmentBlock';
import { asRecord, getNumber, getString } from '@/components/timeline/EnrichmentBlockShared';
import { MaxMindEnrichmentBlock, getMaxMindFields } from '@/components/timeline/MaxMindEnrichmentBlock';
import { NetworkTrafficTable } from '@/components/timeline/NetworkTrafficTable';
import { Value } from '@/components/timeline/compact/Evidence';
import { handleInternalActorItem } from '@/components/timeline/eventHandlers/actorHandlers';
import { formatBytes } from '@/components/timeline/eventHandlers/networkTrafficHandler';
import { handleSystemItem } from '@/components/timeline/eventHandlers/systemHandler';
import {
  isExternalActorItem, isInternalActorItem, isNetworkTrafficItem, isObservableItem, isSystemItem, isThreatActorItem,
  type TimelineItem,
} from '@/types/timeline';
import { cn } from '@/utils/cn';
import { getSystemTypeLabel } from '@/utils/systemTypeIcons';
import type { TimelineEvidenceProps } from './types';
import { SourceLabel } from './ProviderEvidence';
import common from './Content.module.css';
import styles from './IdentityEvidence.module.css';

type Size = TimelineEvidenceProps['size'];
type Fact = [label: string, value: ReactNode];
const rowClass = cn(common.line, styles.row);

function Facts({ fields }: { fields: Fact[] }) {
  const visible = fields.filter(([, value]) => value != null && value !== '' && value !== false);
  if (!visible.length) return null;
  return <dl className={cn(common.facts, styles.facts)}>
    {visible.map(([label, value]) => <div key={label}>
      <dt>{label}</dt>
      <dd>{typeof value === 'string' ? <Value value={value} className="text-body" /> : value}</dd>
    </div>)}
  </dl>;
}

function Flags({ children }: { children: ReactNode }) {
  return children ? <div className={styles.flags}>{children}</div> : null;
}

function AddressFacts({ item, address, size }: { item: TimelineItem; address?: string | null; size: Size }) {
  const key = address?.trim();
  if (!key || !('enrichments' in item)) return null;
  const geo = getMaxMindFields(item, key);
  const correlation = correlationFor(item, key);
  const records = Array.isArray(correlation?.matches) ? correlation.matches : [];
  const lookupCount = isObservableItem(item) ? getNumber(asRecord(item.enrichments?.lookup)?.matches) : undefined;
  const count = getNumber(correlation?.match_count) ?? (records.length || lookupCount);
  const days = getNumber(correlation?.max_lookback_days);
  const countLabel = count == null ? undefined : `${count} ${count === 1 ? 'match' : 'matches'}`;
  const matchLabel = countLabel && (days == null ? countLabel : `${countLabel} in ${days}d`);
  const network = geo.asn == null ? undefined : 'AS' + geo.asn;
  const country = geo.country && <CountryCode code={geo.country} />;
  const hints = [geo.location, network, geo.organization, ...(geo.signals ?? []), matchLabel].filter(Boolean).join(' · ');

  if (size === 'row') {
    if (!country && !hints) return null;
    return <span className={styles.hint} title={hints}>
      {country}
      {geo.signals?.length ? <span className={styles.detail}>{geo.signals[0]}</span> : null}
      {network && !isNetworkTrafficItem(item) && <span className={cn(styles.detail, 'text-subtext-color')}>{network}</span>}
      {count != null && <span className={styles.matches} data-zero={count === 0} aria-label={matchLabel}>
        <GitBranch size={13} aria-hidden />{count}
      </span>}
    </span>;
  }

  const signals = geo.signals?.map(signal => <Badge key={signal} className={common.label} variant="neutral">{signal}</Badge>);
  if (size === 'compact') {
    if (!country && !hints && !geo.network && !geo.domain && !geo.connection) return null;
    return <div className={styles.address}>
      {country}{geo.city && <span>{geo.city}</span>}
      {network && <span className={common.signal}>{network}</span>}
      {geo.organization && <span className={styles.owner}>{geo.organization}</span>}
      {(geo.network || geo.domain || geo.connection) && <span>{geo.network || geo.domain || geo.connection}</span>}
      {signals}
      {matchLabel && <span className="inline-flex items-center gap-1"><GitBranch size={13} aria-hidden />{matchLabel}</span>}
      {records.slice(0, 2).map((entry, index) => {
        const record = asRecord(entry);
        const identifier = getString(record?.human_id);
        const href = getEntityHref(getString(record?.entity_type), identifier);
        return href && <Link key={index} className="font-mono" title={getString(record?.title)} to={href}>{identifier}</Link>;
      })}
    </div>;
  }

  // A single matching IP belongs under its subject. Keep the multi-address
  // provider views when the payload contains other subjects as well.
  const results = asRecord(asRecord(item.enrichments?.maxmind)?.results);
  const payload = asRecord(item.enrichments?.cross_case_observable);
  if (Object.keys(results ?? {}).some(ip => ip !== key) || (payload && !correlation) ||
      (Array.isArray(payload?.correlations) && payload.correlations.length > 1)) {
    return <><MaxMindEnrichmentBlock item={item} /><CrossCaseObservableEnrichmentBlock item={item} /></>;
  }
  if (!hints && !country && !geo.coordinates && !geo.network && !geo.domain && !geo.connection) return null;
  return <div className={common.stack}>
    <Facts fields={[
      ['Location', (country || geo.location) && <div className={styles.address} title={geo.sources?.join(', ')}>
        {country}<Value value={geo.location} className="text-body" />
      </div>],
      ['Coordinates', geo.coordinates],
      ['Network', (network || geo.organization) && <div className={styles.address}>
        <Value value={network} className={cn(styles.code, common.signal)} />
        <Value value={geo.organization} className="text-body" />
      </div>],
      ['Range', geo.network], ['Domain', geo.domain], ['Connection', geo.connection],
      ['Signals', !!signals?.length && <div className={styles.address}>{signals}</div>],
      ['Matches', matchLabel && <div className={styles.address}>
        <span>{matchLabel}</span>
        <Link className={styles.search} to={'/search?q=' + encodeURIComponent(key)} aria-label={'Live search for ' + key}>
          <Search size={13} aria-hidden />Live search
        </Link>
      </div>],
    ]} />
    <CorrelationMatches matches={records} />
  </div>;
}

function Traffic({ item, size }: TimelineEvidenceProps) {
  if (!isNetworkTrafficItem(item)) return null;
  const endpoints = [
    { label: 'Source', ip: item.source_ip, port: item.source_port },
    { label: 'Destination', ip: item.destination_ip, port: item.destination_port },
  ].filter(({ ip, port }) => ip || port != null);
  const summary = <div className={styles.fine}>
    {item.protocol && <strong className={styles.name}>{item.protocol}</strong>}
    {item.bytes_sent != null && <span>Sent <span className="text-default-font">{formatBytes(item.bytes_sent)}</span></span>}
    {item.bytes_received != null && <span>Received <span className="text-default-font">{formatBytes(item.bytes_received)}</span></span>}
    {item.duration != null && <span>Duration <span className="text-default-font">{item.duration} s</span></span>}
  </div>;
  if (size === 'full') return <div className={cn(common.stack, styles.matchesTable)}>{summary}<NetworkTrafficTable item={item} /></div>;
  if (size === 'row' && !endpoints.length) return <span className={common.title}>{item.protocol || 'Network traffic'}</span>;
  const lines = endpoints.map(({ label, ip, port }, index) => {
    const address = ip?.includes(':') && port != null ? '[' + ip + ']' : ip || '—';
    const portText = port != null && <span className={cn(common.signal, styles.port)}>:{port}</span>;
    // Keep the distinguishing suffix visible when two IPv6 addresses share a prefix.
    const split = address.lastIndexOf(':');
    const facts = <AddressFacts item={item} address={ip} size={size} />;
    if (size === 'row') return <div className={styles.end} key={label}>
      {endpoints.length === 1 && <span className={common.muted}>{label} {item.protocol}</span>}
      {index > 0 && <span className={styles.route}><span>{item.protocol}</span><ArrowRight size={14} aria-label="to" /></span>}
      <span className={cn(styles.socket, styles.code)} title={ip ?? undefined}>
        {split > 0 ? <><span className="truncate">{address.slice(0, split)}</span>
          <span className="shrink-0">{address.slice(split)}</span></> : <span className="truncate">{address}</span>}{portText}
      </span>
      {facts}
    </div>;
    return <div key={label} className={styles.endpoint}>
      <span className={common.muted}>{label}</span>
      <span className={styles.code}>{ip ? <Value value={ip} className={styles.code}>{address}</Value> : '—'}{portText}</span>
      {facts}
    </div>;
  });
  return size === 'row' ? <div className={rowClass}>{lines}</div> :
    <div className={common.stack}>{summary}<div className="grid min-w-0 gap-1">{lines}</div></div>;
}

function Confidence({ value }: { value?: number | null }) {
  if (value == null) return <span className={common.muted}>Unscored</span>;
  const percent = Math.min(100, Math.max(0, value));
  return <span className={styles.meter} role="meter" aria-label="Confidence" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
    Confidence
    <span className={styles.meterTrack}><span className={common.signal} style={{ width: percent + '%' }} /></span>
    <span className={styles.code}>{percent}%</span>
  </span>;
}

function Actor({ item, size, config }: TimelineEvidenceProps) {
  if (!isInternalActorItem(item) && !isExternalActorItem(item) && !isThreatActorItem(item)) return null;
  // Reuse the same resolution and priority rules at all three sizes, including
  // disabled directories, service accounts and conflicting source attributes.
  const actor = isInternalActorItem(item)
    ? handleInternalActorItem(item, { variant: 'compact', multiline: true }) : null;
  const threat = isThreatActorItem(item) ? item : null;
  const name = getString(actor?.title) || item.name || threat?.tag_id || item.org || item.contact_email || item.contact_phone || 'Unknown actor';
  const identifier = getString(actor?.line1) || threat?.tag_id;
  const org = getString(actor?.line3) || item.org;
  const department = getString(actor?.line4);
  const role = getString(actor?.line2) || item.title;
  const email = item.contact_email || getString(actor?.metadataItems?.find(field => field.key === 'email')?.value);
  const flags = <Flags>{actor?.characterFlags}</Flags>;
  const confidence = threat && <Confidence value={threat.confidence} />;
  const sources = [
    item.enrichments?.google_workspace && 'Google Workspace', item.enrichments?.servicenow && 'ServiceNow',
    item.enrichments?.entra_id && 'Entra ID', item.enrichments?.ldap && 'LDAP',
  ].filter(Boolean).join(' · ');
  const source = sources && <span className={styles.source}><SourceLabel name={sources} /></span>;
  if (size === 'row') return <div className={rowClass}>
    <span className={cn(common.title, styles.primary)} title={name}>{name}</span>
    {identifier && identifier !== name && <span className={common.mono} title={identifier}>{identifier}</span>}
    {org && org !== name && <span className={department ? styles.extra : styles.secondary} title={org}>{org}</span>}
    {department && <span className={cn(styles.secondary, styles.department)} title={department}>{department}</span>}
    {!actor && email && email !== name && <span className={styles.secondary} title={email}>{email}</span>}
    {source}
    {flags}{confidence}
  </div>;

  const directoryFields: Fact[] = (actor?.metadataItems ?? []).filter(field => field.key !== 'email').map(field => [field.label, field.value]);
  const phone = item.contact_phone || getString(config.metadataItems?.find(field => field.key === 'phone')?.value);
  const fields: Fact[] = [
    ['Organization', org !== name && org], ['Department', department], ['Role', role],
    ['Email', email !== name && email], ['Phone', phone !== name && phone], ...directoryFields,
  ];
  return <div className={common.stack}>
    <div className={styles.heading}>
      {size === 'compact' ? <strong className={styles.name}>{name}</strong> : <Value className={styles.name} value={name} />}
      {identifier !== name && <Value value={identifier} className={styles.code} />}
      {size === 'compact' && org !== name && org && <span className="text-caption text-subtext-color">{org}</span>}
      {size === 'compact' && department && <span className={cn(org && styles.department, 'text-caption')}>{department}</span>}
      {source}
      {confidence}{flags}
    </div>
    {size === 'compact' ? <div className={styles.fine}>
      {role && <span>{role}</span>}
      {email !== name && <Value className={styles.code} value={email} />}
      {!email && phone !== name && <Value value={phone} className={styles.code} />}
      {directoryFields.map(([label, value]) => <span key={label}>{label} <span className="text-default-font">{value}</span></span>)}
    </div> : <Facts fields={fields} />}
  </div>;
}

export function IdentityEvidence({ item, size, config }: TimelineEvidenceProps) {
  if (isNetworkTrafficItem(item)) return <Traffic item={item} size={size} config={config} />;
  if (isInternalActorItem(item) || isExternalActorItem(item) || isThreatActorItem(item)) {
    return <Actor item={item} size={size} config={config} />;
  }
  if (!isObservableItem(item) && !isSystemItem(item)) return null;
  const system = isSystemItem(item) ? item : null;
  const observable = isObservableItem(item) ? item : null;
  const address = system?.ip_address || observable?.observable_value;
  const subject = system?.hostname || address || (system ? 'Unknown system' : 'Unknown observable');
  const type = observable?.observable_type;
  const category = system?.system_type ? getSystemTypeLabel(system.system_type)
    : type === 'IP' && address?.includes(':') ? 'IPv6'
    : type === 'IP' && address && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address) ? 'IPv4'
    : type?.replaceAll('_', ' ');
  const asset = asRecord(system?.enrichments?.servicenow);
  const tag = getString(asset?.asset_tag);
  const flags = system && <Flags>{size === 'row'
    ? handleSystemItem(system, { variant: 'compact', multiline: true }).characterFlags : config.characterFlags}</Flags>;
  const enrichment = <AddressFacts item={item} address={address} size={size} />;
  const digest = type === 'HASH' && subject.length > 18;
  const value = digest ? <>
    <span className={common.signal}>{subject.slice(0, 8)}</span>{size === 'row' ? '…' : subject.slice(8, -8)}
    <span className={common.signal}>{subject.slice(-8)}</span>
  </> : subject;
  if (size === 'row') return <div className={rowClass}>
    <span title={subject} className={cn(system ? common.title : common.mono, system && styles.primary)}>{value}</span>
    {address && address !== subject && <span className={cn(common.mono, styles.number)} title={address}>{address}</span>}
    {category && <span className={system ? styles.extra : styles.indicator}>{category}</span>}
    {tag && <span className={common.mono}>{tag}</span>}
    {enrichment}{flags}
  </div>;
  return <div className={common.stack}>
    <div className={styles.heading}>
      {system && size === 'compact' ? <strong className={styles.name}>{subject}</strong> :
        <Value value={subject} className={system ? styles.name : styles.code}>{value}</Value>}
      {address !== subject && <Value className={styles.code} value={address} />}
      {category && <span className="text-caption text-subtext-color">{category}</span>}
      {digest && size === 'full' && <span className={common.muted}>{subject.length} characters</span>}
      {size === 'full' && !asset && system?.cmdb_id && <span className={styles.fine}>
        CMDB <Value value={system.cmdb_id} className={styles.code} />
      </span>}
      {flags}
    </div>
    {size === 'compact' ? <div className={styles.fine}>
      {tag && <span>Asset <span className={styles.code}>{tag}</span></span>}
      {getString(asset?.ci_type) && <span>{getString(asset?.ci_type)}</span>}
      {getString(asset?.install_status) && <span>{getString(asset?.install_status)}</span>}
    </div> : <Facts fields={[
      ['CMDB ID', asset && system?.cmdb_id], ['Asset tag', tag], ['CI type', getString(asset?.ci_type) || getString(asset?.ci_class)],
      ['Install status', getString(asset?.install_status)], ['Criticality', getString(asset?.criticality)],
    ]} />}
    {enrichment}
  </div>;
}
