import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../tests/test-utils';
import '@/components/timeline/eventHandlers';
import { createTimelineCard } from '@/components/timeline/TimelineCardFactory';
import { ProviderEvidence } from './ProviderEvidence';
import { IdentityEvidence } from './IdentityEvidence';
import type { TimelineEvidenceProps } from './types';

function show(item: TimelineEvidenceProps['item'], size: TimelineEvidenceProps['size']) {
  const config = createTimelineCard(item, { variant: size, multiline: true, size: size === 'full' ? 'x-large' : 'small' });
  return renderWithProviders(<ProviderEvidence item={item} size={size}>
    <IdentityEvidence item={item} config={config} size={size} />
  </ProviderEvidence>);
}

describe('Timeline identity and network evidence', () => {
  it.each(['row', 'compact', 'full'] as const)('preserves combined risk, account and directory information in %s', size => {
    show({
      type: 'internal_actor', name: 'Taylor', user_id: 'taylor', org: 'Example', is_vip: true, is_high_risk: true,
      enrichments: { entra_id: { account_enabled: false, department: 'Support', office: 'Perth' } },
    }, size);
    for (const label of ['Taylor', 'taylor', 'At Risk', 'VIP', 'Disabled', 'Support', 'Entra ID']) {
      expect(screen.getByText(label)).toBeVisible();
    }
    if (size !== 'row') expect(screen.getByText('Perth')).toBeVisible();
  });

  it.each(['row', 'compact', 'full'] as const)('distinguishes zero confidence from no score in %s', size => {
    const unscored = show({ type: 'threat_actor', name: 'Placeholder' }, size);
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.getByText('Unscored')).toBeVisible();
    unscored.unmount();
    show({ type: 'threat_actor', name: 'Placeholder', confidence: 0 }, size);
    expect(screen.getByRole('meter', { name: 'Confidence' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('shows a system asset tag and retains the original provider record on demand', async () => {
    const user = userEvent.setup();
    show({ type: 'system', hostname: 'fixture', is_critical: true, is_legacy: true,
      enrichments: { servicenow: { asset_tag: 'A-10', record_id: 'asset-42', install_status: 'Installed' } },
    }, 'full');
    expect(screen.getByText('Critical')).toBeVisible();
    expect(screen.getByText('Legacy')).toBeVisible();
    expect(screen.getAllByText('A-10')[0]).toBeVisible();
    expect(screen.queryByText('asset-42')).toBeNull();
    await user.click(screen.getByText('ServiceNow record'));
    expect(await screen.findByText('asset-42')).toBeVisible();
  });

  it('keeps an enriched observable in one place and preserves live search for a zero count', () => {
    const ip = '192.0.2.3';
    show({ type: 'observable', observable_type: 'IP', observable_value: ip, enrichments: {
      cross_case_observable: { observable_value: ip, match_count: 0, max_lookback_days: 30 },
      maxmind: { results: { [ip]: { databases: { 'GeoLite2-Country': { country: { iso_code: 'AU' } } } } } },
    } }, 'full');
    expect(screen.getByText(ip)).toBeVisible();
    expect(screen.getByText('AU').closest('[data-country-code]')).toBeVisible();
    expect(screen.getByText('0 matches in 30d')).toBeVisible();
    expect(screen.getByRole('link', { name: /Live search/ })).toHaveAttribute('href', '/search?q=' + ip);
  });

  it('keeps both ends of a long hash and the distinct suffixes of IPv6 sockets in Row', () => {
    const hash = '12345678' + 'a'.repeat(48) + '90abcdef';
    const hashRow = show({ type: 'observable', observable_type: 'HASH', observable_value: hash }, 'row');
    expect(screen.getByTitle(hash)).toHaveTextContent('12345678…90abcdef');
    hashRow.unmount();
    show({ type: 'network_traffic', source_ip: '2001:db8::17', source_port: 0, destination_ip: '2001:db8::42', destination_port: 443 }, 'row');
    expect(screen.getByTitle('2001:db8::17')).toHaveTextContent('[2001:db8::17]:0');
    expect(screen.getByTitle('2001:db8::42')).toHaveTextContent('[2001:db8::42]:443');
  });

  it('associates signals and links with their own endpoint even when the payload is reversed', () => {
    const source = '192.0.2.1';
    const destination = '198.51.100.7';
    show({ type: 'network_traffic', source_ip: source, destination_ip: destination, source_port: 0, enrichments: {
      cross_case_observable: { correlations: [
        { observable_value: destination, match_count: 1, matches: [{ entity_type: 'case', human_id: 'CAS-0000002' }] },
        { observable_value: source, match_count: 0 },
      ] },
      maxmind: { results: { [destination]: { databases: { 'GeoIP2-Anonymous-IP': { is_anonymous_vpn: true } } } } },
    } }, 'compact');
    const from = within(screen.getByText('Source').parentElement!);
    const to = within(screen.getByText('Destination').parentElement!);
    expect(from.getByText(':0')).toBeVisible();
    expect(from.getByText('0 matches')).toBeVisible();
    expect(from.queryByText('VPN')).toBeNull();
    expect(from.queryByRole('link')).toBeNull();
    expect(to.getByText('VPN')).toBeVisible();
    expect(to.getByRole('link', { name: 'CAS-0000002' })).toHaveAttribute('href', '/cases/CAS-0000002');
  });
});
