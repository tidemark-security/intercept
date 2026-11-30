import { Bot } from 'lucide-react';
import { DateTimeManager, Select, TextArea, TextField } from '@tidemark-security/ux';
import { TagsManager } from '@/components/forms/TagsManager';
import { TimelineFormLayout } from '@/components/timeline/TimelineFormLayout';
import { useTimelineFormContext } from '@/contexts/TimelineFormContext';
import { useTimelineForm } from '@/hooks/useTimelineForm';
import type { AIAgentItem } from '@/types/generated/models/AIAgentItem';

const activities = {
  tool_call: 'Tool call', file_read: 'File read', file_write: 'File write', shell_command: 'Shell command', other: 'Other',
} satisfies Record<AIAgentItem['activity'], string>;

const attributionFields = [
  ['harness', 'Harness'], ['agent_name', 'Agent name'], ['tool_name', 'Tool name'],
  ['endpoint', 'Endpoint'], ['source_event_id', 'Source event ID'], ['file_path', 'File path'],
] as const;

function eventFields(item?: AIAgentItem) {
  return {
    activity: item?.activity ?? '', harness: item?.harness ?? '', agent_name: item?.agent_name ?? '',
    tool_name: item?.tool_name ?? '', file_path: item?.file_path ?? '', command_line: item?.command_line ?? '',
    endpoint: item?.endpoint ?? '', source_event_id: item?.source_event_id ?? '',
    outcome: item?.outcome ?? '', exit_code: item?.exit_code?.toString() ?? '',
    description: item?.description ?? '', tags: item?.tags ?? [], timestamp: item?.timestamp ?? '',
  };
}

function validExitCode(value: string) {
  return value === '' || (/^[+-]?\d+$/.test(value) && Number.isSafeInteger(Number(value)));
}

export function AIAgentActivityForm({ initialData }: { initialData?: AIAgentItem }) {
  const { editMode, onCancel } = useTimelineFormContext();
  const { formState, setFormState, handleClear, handleSubmit, isSubmitting, initialFlagHighlight } = useTimelineForm({
    initialData,
    defaultState: eventFields(),
    transformInitialData: eventFields,
    validate: state => ({
      valid: Object.hasOwn(activities, state.activity) && validExitCode(state.exit_code),
      error: 'Choose an activity and enter a whole number for the exit code, or leave it blank.',
    }),
    buildPayload: state => ({
      activity: state.activity, harness: state.harness || null, agent_name: state.agent_name || null,
      tool_name: state.tool_name || null, file_path: state.file_path || null, command_line: state.command_line || null,
      endpoint: state.endpoint || null, source_event_id: state.source_event_id || null,
      outcome: state.outcome || null, exit_code: state.exit_code === '' ? null : Number(state.exit_code),
      description: state.description || null, timestamp: state.timestamp || undefined, tags: state.tags,
    }),
  });
  function update<K extends keyof typeof formState>(key: K, value: typeof formState[K]) {
    setFormState(previous => ({ ...previous, [key]: value }));
  }
  const invalidExitCode = !validExitCode(formState.exit_code);
  return (
    <TimelineFormLayout
      title={editMode ? 'Edit AI agent activity' : 'Add AI agent activity'} icon={<Bot />}
      editMode={editMode} initialFlagHighlight={initialFlagHighlight} isSubmitting={isSubmitting}
      onSubmit={handleSubmit} onCancel={onCancel} onClear={editMode ? undefined : handleClear}
      submitLabel={editMode ? 'Save changes' : 'Add AI agent activity'} submitDisabled={!formState.activity || invalidExitCode}
    >
      <Select className="w-full" label="Activity" required placeholder="Choose an activity"
        value={formState.activity} onValueChange={value => update('activity', value)}>
        {Object.entries(activities).map(([value, label]) => <Select.Item key={value} value={value}>{label}</Select.Item>)}
      </Select>
      {attributionFields.map(([key, label]) => (
        <TextField key={key} label={label} className="w-full">
          <TextField.Input aria-label={label} value={formState[key]} onChange={e => update(key, e.target.value)} />
        </TextField>
      ))}
      <TextArea label="Command line" className="w-full">
        <TextArea.Input aria-label="Command line" spellCheck={false} className="min-h-16 font-mono"
          value={formState.command_line} onChange={e => update('command_line', e.target.value)} />
      </TextArea>
      <Select className="w-full" label="Outcome" value={formState.outcome || 'unspecified'}
        onValueChange={value => update('outcome', value === 'unspecified' ? '' : value)}>
        <Select.Item value="unspecified">Unspecified</Select.Item>
        <Select.Item value="succeeded">Succeeded</Select.Item>
        <Select.Item value="failed">Failed</Select.Item>
        <Select.Item value="blocked">Blocked</Select.Item>
      </Select>
      <TextField label="Exit code" className="w-full" error={invalidExitCode} helpText={invalidExitCode ? 'Enter a whole number.' : undefined}>
        <TextField.Input aria-label="Exit code" aria-invalid={invalidExitCode} value={formState.exit_code}
          onChange={e => update('exit_code', e.target.value)} />
      </TextField>
      <TextArea label="Note" className="w-full">
        <TextArea.Input aria-label="Note" className="min-h-20" value={formState.description} onChange={e => update('description', e.target.value)} />
      </TextArea>
      <DateTimeManager label="Event time" value={formState.timestamp} onChange={value => update('timestamp', value)} showNowButton />
      <TagsManager label="Tags" tags={formState.tags} onTagsChange={tags => update('tags', tags)} />
    </TimelineFormLayout>
  );
}
