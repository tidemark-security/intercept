import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { TimelineItem } from '@/types/timeline';
import { ProviderEvidence } from './ProviderEvidence';

function show(size: 'row' | 'compact' | 'full', enrichments: Record<string, unknown>) {
  const item: TimelineItem = { type: 'process', process_name: 'worker', enrichments };
  return render(<ProviderEvidence size={size} item={item}>worker</ProviderEvidence>);
}

describe('Provider evidence', () => {
  it('accepts an unregistered source on any item and keeps Row short', () => {
    show('row', { example_source: { version: '1.2.3' }, another: 2, system: { error: 'internal' } });
    expect(screen.getByText('Example source')).toBeVisible();
    expect(screen.getByText('+1')).toBeVisible();
    expect(screen.queryByText('1.2.3')).toBeNull();
    expect(screen.queryByText('internal')).toBeNull();
  });

  it('keeps false and zero meaningful and does not infer a verdict', () => {
    show('compact', { example_source: { observations: 0, signed: false, more: 'Later' } });
    expect(screen.getByText('0')).toBeVisible();
    expect(screen.getByText('No')).toBeVisible();
    expect(screen.queryByText('Later')).toBeNull();
  });

  it('summarizes nested lists without mounting their contents in Compact', () => {
    show('compact', { inventory: { assets: [{ name: 'worker A' }, { name: 'worker B' }] } });
    expect(screen.getByText('Assets · 2 entries')).toBeVisible();
    expect(screen.queryByText('worker A')).toBeNull();
  });

  it('uses the fallback when a known source appears on a different type', () => {
    show('compact', { maxmind: { country_code: 'NZ' }, ldap: { status: 'not_found' } });
    expect(screen.getByText('NZ').closest('[data-country-code]')).toBeVisible();
    expect(screen.getByText('Not found')).toBeVisible();
  });

  it('keeps additional fields on a specialized provider accessible without duplicating the summary', async () => {
    const user = userEvent.setup();
    render(<ProviderEvidence size="full" item={{ type: 'system', hostname: 'system',
      enrichments: { servicenow: { additional_info: { reference: 'LT-123' } }, another: { error: 'internal exception' } },
    }}>Existing asset details</ProviderEvidence>);
    expect(screen.getByText('Provider error')).toBeVisible();
    expect(screen.queryByText('internal exception')).toBeNull();
    expect(screen.queryByText('LT-123')).toBeNull();
    await user.click(screen.getByText('ServiceNow record'));
    await user.click(await screen.findByText('Additional info'));
    expect(await screen.findByText('LT-123')).toBeVisible();
  });

  it('keeps records inert, hides credential fields, and pages long lists', async () => {
    const user = userEvent.setup();
    const { container } = show('full', { sample: {
      access_token: 'private-1', command: '<a href="https://example.com">Inspect</a>',
      mapped: { field: 'api_key', value: 'private-2' }, uri: 'https://example.test/?token=private-3',
      records: Array.from({ length: 25 }, (_, i) => 'item-' + i),
    } });
    await user.click(screen.getByText('Sample record'));
    await user.click(await screen.findByText('Mapped'));
    expect(await screen.findByText('api_key')).toBeVisible();
    expect(container.textContent).not.toContain('private-');
    expect(screen.getByText(/<a href/)).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
    await user.click(screen.getByText('25 entries'));
    expect(await screen.findByText('item-19')).toBeVisible();
    expect(screen.queryByText('item-20')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Show more/ }));
    expect(screen.getByText('item-24')).toBeVisible();
  });

  it('expands just the chosen record, including paged lists, while keeping secrets masked', async () => {
    const user = userEvent.setup();
    const { container } = show('full', {
      maxmind: { endpoints: Array.from({ length: 25 }, (_, i) => ({
        location: { city: 'City ' + i }, api_key: { value: 'private' },
      })) },
      cross_case_observable: { matches: [{ title: 'Other case' }] },
    });
    const record = screen.getByText('MaxMind record');
    fireEvent.click(record, { ctrlKey: true });
    expect(screen.getByText('City 0')).toBeVisible();
    expect(screen.getByText('City 24')).toBeVisible();
    expect(container.textContent).not.toContain('private');
    expect(screen.queryByText('Other case')).toBeNull();
    await user.click(record);
    await user.click(record);
    expect(await screen.findByText('Endpoints')).toBeVisible();
    expect(screen.queryByText('City 0')).toBeNull();
  });

  it('can expand a single branch or reopen descendants of a partially open record', async () => {
    const user = userEvent.setup();
    show('full', { inventory: { first: { nested: { value: 'A' } }, second: { value: 'B' } } });
    const record = screen.getByText('Inventory record');
    await user.click(record);
    fireEvent.click(await screen.findByText('First'), { metaKey: true });
    expect(screen.getByText('A')).toBeVisible();
    expect(screen.queryByText('B')).toBeNull();
    fireEvent.click(record, { ctrlKey: true });
    expect(screen.getByText('B')).toBeVisible();
    await user.click(screen.getByText('Nested'));
    expect(screen.queryByText('A')).toBeNull();
    fireEvent.click(record, { ctrlKey: true });
    expect(screen.getByText('A')).toBeVisible();
  });

  it('keeps the remaining fields accessible when a large tree reaches the expansion limit', async () => {
    const user = userEvent.setup();
    show('full', { inventory: { records: Array.from({ length: 1001 }, (_, i) => 'row-' + i) } });
    fireEvent.click(screen.getByText('Inventory record'), { ctrlKey: true });
    expect(screen.queryByText('row-1000')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Show more/ }));
    expect(screen.getByText('row-1000')).toBeVisible();
  });

  it('never exposes enrichments on a deleted item', () => {
    const item = { type: '_deleted', original_type: 'note', enrichments: { sample: { name: 'hidden' } } } as TimelineItem;
    render(<ProviderEvidence item={item} size="full">Deleted</ProviderEvidence>);
    expect(screen.queryByText('Sample record')).toBeNull();
  });
});
