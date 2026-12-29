import { describe, expect, it } from 'vitest';
import type { TimelineItem } from '@/types/timeline';
import { createTimelineMatcher, EMPTY_FILTERS, selectItemTypes, selectTaskStages } from './timelineFilters';

describe('timeline filters', () => {
  it('requires the selected type, stage and every word on the same entry', () => {
    const base = { type: 'task', title: 'Review logs', tags: ['Endpoint'], task_id: 31 };
    const filters = selectTaskStages({ ...EMPTY_FILTERS, types: ['note'], query: '  endPOINT   TSK-0000031 review ' }, ['Identification']);
    const match = createTimelineMatcher(filters);
    expect(filters.types).toEqual(['task']);
    expect(match({ ...base, picerl_stage: 'Identification' })).toBe(true);
    expect(match({ ...base, picerl_stage: 'Preparation' })).toBe(false);
    expect(match({ ...base, title: 'Collect', picerl_stage: 'Identification' })).toBe(false);
    expect(match({ type: 'note', description: filters.query })).toBe(false);
    expect(selectTaskStages(filters, [])).toEqual({ ...filters, stages: [] });
    expect(selectItemTypes(filters, ['task', 'note'])).toEqual({ ...filters, stages: [], types: ['task', 'note'] });
    expect(selectItemTypes(filters, [])).toEqual({ ...EMPTY_FILTERS, query: filters.query });
  });

  it('matches any selected value within each group and intersects groups with search', () => {
    const filters = selectItemTypes({ ...EMPTY_FILTERS, query: 'logs' }, ['note', 'task']);
    const items: TimelineItem[] = [
      { type: 'note', description: 'logs' },
      { type: 'system', hostname: 'logs' },
      { type: 'task', title: 'Logs', picerl_stage: 'Preparation' },
      { type: 'task', title: 'Logs', picerl_stage: 'Recovery' },
      { type: 'task', title: 'Logs', picerl_stage: 'Identification' },
      { type: 'task', title: 'Alerts', picerl_stage: 'Identification' },
    ];
    expect(items.filter(createTimelineMatcher(filters))).toEqual([items[0], items[2], items[3], items[4]]);
    const staged = selectTaskStages(filters, ['Preparation', 'Identification']);
    expect(items.filter(createTimelineMatcher(staged))).toEqual([items[2], items[4]]);
  });

  it('matches process attributes, visible states and file names, keeping replies separate', () => {
    const parent: TimelineItem = { type: 'system', is_critical: true, hostname: 'Lantern',
      replies: { child: { type: 'note', description: 'unrelated' } } };
    const match = (query: string, item: TimelineItem) => createTimelineMatcher({ ...EMPTY_FILTERS, query })(item);
    expect(match('critical lantern', parent)).toBe(true);
    expect(match('unrelated', parent)).toBe(false);
    expect(match('report.csv', { type: 'attachment', file_name: 'final-report.csv' })).toBe(true);
    expect(match('Tree 123 sync', { type: 'process_tree', processes: [
      { id: 'process', process_name: 'Sync.exe', process_id: 123 },
    ] })).toBe(true);
    expect(match('  ', parent)).toBe(true);
  });
});
