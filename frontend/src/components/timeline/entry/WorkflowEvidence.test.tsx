import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../tests/test-utils';
import type { TimelineEvidenceProps } from './types';
import { downloadJson } from '@/utils/downloadJson';
import { WorkflowSessionExport } from './WorkflowSession';
import { WorkflowEvidence } from './WorkflowEvidence';

vi.mock('@/utils/downloadJson', () => ({ downloadJson: vi.fn() }));

function show(item: TimelineEvidenceProps['item'], size: TimelineEvidenceProps['size']) {
  return renderWithProviders(<WorkflowEvidence item={item} size={size} config={{}} />);
}

describe('Timeline workflow evidence', () => {
  it.each(['row', 'compact', 'full'] as const)('retains the record destination and muted completion in %s', size => {
    const { container } = show({
      type: 'task', task_id: 6, title: 'Validate sync', priority: 'HIGH', status: 'DONE',
      due_date: '2025-05-01T10:00:00Z', entity_description: 'Review logs',
    }, size);
    expect(screen.getByRole('link', { name: 'Open task TSK-0000006' })).toHaveAttribute('href', '/tasks/TSK-0000006');
    expect(screen.getByTitle('Done')).toBeVisible();
    expect(container).not.toHaveTextContent('Overdue');
    expect(Boolean(screen.queryByText('Original due date'))).toBe(size === 'full');
    expect(Boolean(screen.queryByText('Review logs'))).toBe(size === 'full');
  });

  it.each(['row', 'compact', 'full'] as const)('shows blocked commands without a copy shortcut in %s', async size => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    show({
      type: 'ai_agent', activity: 'shell_command', outcome: 'blocked', harness: 'codex_cli',
      command_line: 'inventory --report', exit_code: 0,
    }, size);
    expect(screen.getByText('Codex CLI')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    await user.click(screen.getByText('inventory --report'));
    expect(copy).not.toHaveBeenCalled();
  });

  it.each(['row', 'compact', 'full'] as const)('never exposes original deleted content in %s', size => {
    const { container } = show({
      type: '_deleted', id: 'removed', original_type: 'note', original_created_by: 'original author',
      description: 'hidden text', deleted_at: '2025-06-04T10:00:00Z', deleted_by: 'analyst',
    }, size);
    expect(container).toHaveTextContent('Note removed');
    expect(container).not.toHaveTextContent(/original author|hidden text/);
  });

  it('discloses long messages and later entries without losing their original order', async () => {
    const user = userEvent.setup();
    const entries = Array.from({ length: 7 }, (_, i) => ({
      id: String(i), type: 'assistant' as const, text: i ? 'Message ' + i : 'Line one\nLine two\nLine three\nLine four\nFinal line',
    }));
    show({ type: 'ai_agent_session', session: { id: 'demo', entries } }, 'full');
    expect(screen.queryByText(/Final line/)).toBeNull();
    expect(screen.queryByText('Message 6')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(screen.getByText(/Final line/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Show all 7 entries/ }));
    expect(screen.getAllByRole('listitem')[6]).toHaveTextContent('Message 6');
  });

  it('exports the complete original session and shows elapsed time for ISO timestamps', async () => {
    const user = userEvent.setup();
    const session = {
      id: 'demo/review', started: '2026-01-01T23:58:00Z', ended: '2026-01-02T00:04:00Z',
      entries: [{ id: 'a', type: 'user' as const, text: 'Check inventory' }],
    };
    const item = { type: 'ai_agent_session', session };
    show(item, 'compact');
    expect(screen.getByText('6 min')).toBeVisible();
    renderWithProviders(<WorkflowSessionExport item={item} />);
    await user.click(screen.getByRole('button', { name: 'Export JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('demo_review.session.json', session);
  });

  it('keeps transcript content out of summaries and reports blocked and failed calls independently', async () => {
    const user = userEvent.setup();
    const item = { type: 'ai_agent_session', session: {
      id: 'demo', agent: 'Reviewer', entries: [
        { id: '1', type: 'user', text: 'Check inventory' },
        { id: '2', type: 'tool', tool: 'read', kind: 'read', outcome: 'Failed', output: 'No result' },
        { id: '3', type: 'tool', tool: 'write', kind: 'write', outcome: 'Blocked' },
      ],
    } } satisfies TimelineEvidenceProps['item'];
    for (const size of ['row', 'compact'] as const) {
      const view = show(item, size);
      expect(screen.getByText('1 failed')).toBeVisible();
      expect(screen.getByText('1 blocked')).toBeVisible();
      expect(screen.queryByText('Check inventory')).toBeNull();
      view.unmount();
    }
    show(item, 'full');
    const transcript = within(screen.getByRole('region', { name: 'Session transcript' }));
    expect(transcript.getByText('Check inventory')).toBeVisible();
    await user.click(transcript.getByText('Read'));
    expect(transcript.getByText('No result')).toBeVisible();
    await user.click(transcript.getByRole('switch', { name: 'Show tool calls' }));
    expect(transcript.queryByText('Read')).toBeNull();
    expect(screen.getByText('1 failed')).toBeVisible();
  });
});
