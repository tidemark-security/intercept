import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../tests/test-utils';
import '@/components/timeline/eventHandlers';
import { createTimelineCard } from '@/components/timeline/TimelineCardFactory';
import { TechnicalEvidence } from './TechnicalEvidence';
import type { TimelineEvidenceProps } from './types';

function renderEvidence(item: TimelineEvidenceProps['item'], size: TimelineEvidenceProps['size']) {
  const config = createTimelineCard(item, {
    variant: size, size: size === 'full' ? 'x-large' : 'small', multiline: true, entityType: 'case', alertId: 1,
  });
  return renderWithProviders(<TechnicalEvidence item={item} config={config} size={size} />);
}

describe('Timeline technical evidence', () => {
  it.each(['row', 'compact', 'full'] as const)('keeps commands read-only and preserves zero values in %s', async size => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    const command = '"report.exe"   --output nightly.csv';
    const { container } = renderEvidence({
      type: 'process', process_name: 'report.exe', process_id: 0, command_line: command,
      parent_process_id: 0, exit_code: 0, duration: 0,
    }, size);
    const text = screen.getByText(/--output/);
    expect(text.closest('button')).toBeNull();
    await user.click(text);
    expect(copy).not.toHaveBeenCalled();
    expect(container).toHaveTextContent(/PID\s*0/);
    if (size === 'full') expect(text.closest('pre')?.textContent).toBe(command);
    if (size !== 'row') {
      expect(container).toHaveTextContent(/Exit code\s*0/);
      expect(container).toHaveTextContent(/Duration\s*0 s/);
    }
  });

  it.each(['row', 'compact', 'full'] as const)('distinguishes empty and missing registry values in %s', size => {
    const { container } = renderEvidence({
      type: 'registry_change', registry_value: 'Schedule', old_data: '', operation: 'delete',
    }, size);
    expect(container).toHaveTextContent('Schedule');
    expect(container).toHaveTextContent('DELETE');
    expect(container).toHaveTextContent('(empty)');
    expect(container).not.toHaveTextContent('New data');
  });

  it('keeps alert signals and zero counts distinct in a compact process tree', () => {
    renderEvidence({ type: 'process_tree', processes: [
      { id: 'report', process_id: 3, process_name: 'report.exe', is_alert_source: true,
        verdict: 'suspicious', is_signed: false, file_writes: 0, network_connections: 1 },
    ] }, 'compact');
    expect(screen.getByText('1 suspicious')).toBeVisible();
    expect(screen.getByText('Unsigned image')).toBeVisible();
    expect(screen.getByText('1 connection')).toBeVisible();
    expect(screen.queryByText(/file write/)).toBeNull();
  });

  it('preserves both digest ends in Row and the exact digest in Compact', async () => {
    const user = userEvent.setup();
    const hash = '12345678' + 'f'.repeat(48) + '90abcdef';
    const item = { type: 'forensic_artifact', hash_type: 'sha256', hash };
    const row = renderEvidence(item, 'row');
    expect(row.container).toHaveTextContent('12345678…90abcdef');
    row.unmount();
    renderEvidence(item, 'compact');
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(screen.getByRole('button', { name: hash }));
    expect(copy).toHaveBeenCalledWith(hash);
  });

  it('retains the complete MITRE reference behind native disclosure', async () => {
    const user = userEvent.setup();
    renderEvidence({ type: 'ttp', mitre_id: 'T1112', title: 'Modify Registry', mitre_description: 'Reference body' }, 'full');
    const summary = screen.getByText('MITRE reference');
    const reference = screen.getAllByText('Reference body').find(node => !node.closest('summary'));
    expect(reference).not.toBeVisible();
    await user.click(summary);
    expect(reference).toBeVisible();
  });
});
