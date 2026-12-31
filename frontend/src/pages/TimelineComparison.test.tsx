import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../tests/test-utils';
import appearance from '@/components/data-display/TimelineItemAppearance.module.css';
import TimelineComparison from './TimelineComparison';

vi.mock('@/hooks/useCaseDetail', () => ({
  useCaseDetail: () => ({ data: {
    id: 1, human_id: 'CAS-0000001', created_by: 'showcase',
    timeline_items: { demo: { id: 'demo', type: 'process', process_id: 42, process_name: 'worker', created_by: 'showcase' } },
  } }),
}));
vi.mock('@/hooks/useUserLinkTemplates', () => ({ useResolvedLinkTemplates: () => ({ data: [] }) }));

beforeEach(() => {
  window.history.replaceState({}, '', '/dev/timeline?design=proposed#process');
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it('shares the original stripe treatments across sizes and tabs, independently for each example', async () => {
  const user = userEvent.setup();
  renderWithProviders(<TimelineComparison />);
  const row = document.getElementById('process')!;
  const actions = within(row);
  await user.click(actions.getAllByRole('button', { name: 'Flag' })[0]);
  expect(row).toHaveClass(appearance.flagged);
  expect(actions.getAllByRole('button', { name: 'Unflag', pressed: true })).toHaveLength(3);
  expect(document.getElementById('process-long-command')).not.toHaveClass(appearance.flagged);
  await user.click(actions.getAllByRole('button', { name: 'Highlight' })[1]);
  expect(row).toHaveClass(appearance.highlighted, appearance.flagged);
  await user.click(screen.getByRole('tab', { name: 'Current' }));
  expect(row).toHaveClass(appearance.highlighted, appearance.flagged);
  await user.click(screen.getByRole('tab', { name: 'Proposed' }));
  await user.click(actions.getAllByRole('button', { name: 'Unflag' })[2]);
  expect(row).not.toHaveClass(appearance.flagged);
  expect(actions.getAllByRole('button', { name: 'Remove highlight', pressed: true })).toHaveLength(3);
  await user.click(actions.getAllByRole('button', { name: 'Remove highlight' })[0]);
  expect(row).not.toHaveClass(appearance.highlighted);
});

it('collapses expanded summaries from the header while preserving actions, details and standalone Full', async () => {
  const user = userEvent.setup();
  renderWithProviders(<TimelineComparison />);
  const example = document.getElementById('process')!;
  const [row, compact, full] = within(example).getAllByRole('article');
  for (const card of [row, compact]) {
    const button = within(card).getByRole('button', { name: 'Expand Process details' });
    await user.click(within(card).getByText('Process'));
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(card).getByRole('button', { name: /^(Unflag|Flag)$/ }));
    await user.click(card.querySelector('[data-evidence]')!);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.click(card.firstElementChild!);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
  }
  await user.click(full.firstElementChild!);
  expect(full).toHaveAttribute('data-size', 'full');
  expect(within(full).queryByRole('button', { name: /Process details/ })).toBeNull();
});
