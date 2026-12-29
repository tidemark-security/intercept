import { GitBranch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CountryCode } from '@/components/data-display/CountryCode';
import type { TimelineItem } from '@/types/timeline';
import { getEntityHref } from './CrossCaseObservableEnrichmentBlock';
import { asRecord, getNumber, getString } from './EnrichmentBlockShared';
import { getMaxMindFields } from './MaxMindEnrichmentBlock';
import rowStyles from './rows/Row.module.css';
import compactStyles from './compact/Compact.module.css';

// Network events have one correlation per address. The top-level result
// mirrors the first address and must never be applied to the other endpoint.
export function correlationFor(item: TimelineItem, value: string) {
  if (!('enrichments' in item)) return;
  const payload = asRecord(item.enrichments?.cross_case_observable);
  const key = value.trim().toLowerCase();
  if (Array.isArray(payload?.correlations) && payload.correlations.length) {
    return payload.correlations.map(asRecord).find(entry =>
      getString(entry?.observable_value)?.toLowerCase() === key);
  }
  const primary = getString(payload?.observable_value)?.toLowerCase();
  if (primary ? primary !== key : item.type === 'network_traffic') return;
  return payload;
}

export function AddressEnrichment({ item, value, row = false }: {
  item: TimelineItem;
  value?: string | null;
  row?: boolean;
}) {
  const asset = item.type === 'system' ? asRecord(item.enrichments?.servicenow) : null;
  const tag = getString(asset?.asset_tag);
  const model = getString(asset?.ci_type) || getString(asset?.ci_class);
  const installed = getString(asset?.install_status);
  const address = value?.trim();
  const { country, city, asn, organization, signals, network, connection, domain } =
    address ? getMaxMindFields(item, address) : {};
  const result = address ? correlationFor(item, address) : null;
  const hits = getNumber(result?.match_count) ?? (item.type === 'observable'
    ? getNumber(asRecord(item.enrichments?.lookup)?.matches) : undefined);
  const count = hits == null ? undefined : `${hits} ${hits === 1 ? 'hit' : 'hits'}`;
  const details = [tag && 'Asset ' + tag, model, installed, city, country, ...(signals ?? []), count,
    asn != null && 'ASN ' + asn, organization, network, connection, domain].filter(Boolean).join(' · ');
  if (!details) return null;

  if (row) {
    const endpoint = item.type === 'network_traffic';
    const summary = [signals?.[0], !endpoint && count && 'Lookup ' + count, !endpoint && asn != null && 'ASN ' + asn]
      .filter(Boolean).join(' · ');
    return <span className={rowStyles.enrichment} title={details}>
      {tag && <span>Asset {tag}</span>}
      {country && <span>{!endpoint && <span className="sr-only">CC </span>}<CountryCode code={country} /></span>}
      {endpoint && count && <span className={rowStyles.hits} aria-label={count}><GitBranch size={12} />{hits}</span>}
      {summary && <span className={rowStyles.extra}>{summary}</span>}
      {!tag && !country && !count && !summary && <span>{details}</span>}
    </span>;
  }

  const matches = Array.isArray(result?.matches) ? result.matches : [];
  const lookback = getNumber(result?.max_lookback_days);
  return <span className={compactStyles.facts}>
    {tag && <span>Asset <span className={compactStyles.signal}>{tag}</span></span>}
    {model && <span>{model}</span>}
    {installed && <span>{installed}</span>}
    {(country || city) && <span>{country && <CountryCode code={country} />}{city}</span>}
    {asn != null && <span>ASN <span className={compactStyles.signal}>{asn}</span></span>}
    {organization && <span>{organization}</span>}
    {signals?.map(signal => <span key={signal} className="text-default-font">{signal}</span>)}
    {(domain || network || connection) && <span>{domain || network || connection}</span>}
    {count && <span><GitBranch size={13} /><span className={compactStyles.signal}>{count}</span>
      {lookback != null && <span>in {lookback}d</span>}
    </span>}
    {matches.slice(0, 2).map((match, index) => {
      const record = asRecord(match);
      const id = getString(record?.human_id);
      const href = getEntityHref(getString(record?.entity_type), id);
      return id && href ? <Link key={id + index} to={href} title={getString(record?.title)}
        className="font-mono text-default-font underline decoration-neutral-400 underline-offset-2">{id}</Link> : null;
    })}
  </span>;
}
