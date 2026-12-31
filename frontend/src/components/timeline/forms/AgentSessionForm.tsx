import { useMemo, useRef, useState } from 'react';
import { Bot, Download, MessagesSquare, Upload } from 'lucide-react';
import { Button, DateTimeManager, TextArea, ToggleGroup } from '@tidemark-security/ux';
import { TagsManager } from '@/components/forms/TagsManager';
import { TimelineFormProvider, useTimelineFormContext } from '@/contexts/TimelineFormContext';
import { useTimelineForm } from '@/hooks/useTimelineForm';
import type { AgentSessionTranscript } from '@/types/generated/models/AgentSessionTranscript';
import type { AIAgentSessionItem } from '@/types/generated/models/AIAgentSessionItem';
import { TimelineFormLayout } from '../TimelineFormLayout';
import { exportAgentSession, parseSessionJson } from '../agentSessionJson';
import { AIAgentActivityForm } from './AIAgentActivityForm';

export function AgentActivityChooser() {
  const context = useTimelineFormContext();
  const [mode, setMode] = useState('ai_agent');
  return <div className="flex h-full min-h-0 flex-col gap-3">
    <ToggleGroup aria-label="Activity format" value={mode} onValueChange={value => value && setMode(value)}>
      <ToggleGroup.Item value="ai_agent" icon={<Bot />}>Single event</ToggleGroup.Item>
      <ToggleGroup.Item value="ai_agent_session" icon={<Upload />}>Import session</ToggleGroup.Item>
    </ToggleGroup>
    <div className="min-h-0 flex-1">
      {mode === 'ai_agent' ? <AIAgentActivityForm /> :
        <TimelineFormProvider {...context} itemType="ai_agent_session"><AgentSessionForm /></TimelineFormProvider>}
    </div>
  </div>;
}

const example: AgentSessionTranscript = {
  id: 'example-session', harness: 'codex_cli', agent: 'Report assistant', user: 'Analyst',
  source: 'Endpoint telemetry', started: '09:31:00', ended: '09:31:12',
  entries: [
    { id: '1', type: 'user', time: '09:31:00', text: 'Review the report.' },
    { id: '2', type: 'tool', time: '09:31:08', kind: 'read', tool: 'read_file',
      target: 'report.json', outcome: 'Failed', exit: 2, output: 'File missing' },
    { id: '3', type: 'assistant', time: '09:31:12', text: 'The report could not be found.' },
  ],
};

export function AgentSessionForm({ initialData }: { initialData?: AIAgentSessionItem }) {
  const { editMode, onCancel } = useTimelineFormContext();
  const [fileError, setFileError] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const readVersion = useRef(0);
  const { formState, setFormState, handleClear, handleSubmit, isSubmitting, initialFlagHighlight } = useTimelineForm({
    initialData,
    defaultState: { raw: '', description: '', tags: [] as string[], timestamp: '' },
    transformInitialData: item => ({
      raw: JSON.stringify(item.session, null, 2), description: item.description ?? '',
      tags: item.tags ?? [], timestamp: item.timestamp ?? '',
    }),
    buildPayload: state => ({
      session: parseSessionJson(state.raw), description: state.description || null,
      tags: state.tags, timestamp: state.timestamp || undefined,
    }),
  });
  const parsed = useMemo(() => {
    try { return { session: parseSessionJson(formState.raw) }; }
    catch (err) { return { error: (err as Error).message }; }
  }, [formState.raw]);

  async function importFile(file: File) {
    const version = ++readVersion.current;
    setFileError('');
    setReadingFile(true);
    try {
      const raw = await file.text();
      if (version !== readVersion.current) return;
      parseSessionJson(raw);
      setFormState(previous => ({ ...previous, raw }));
    } catch (err) {
      if (version === readVersion.current) setFileError(`${file.name}: ${(err as Error).message}`);
    } finally {
      if (version === readVersion.current) setReadingFile(false);
    }
  }
  function cancelImport() {
    readVersion.current++;
    setFileError('');
    setReadingFile(false);
  }
  const offerExample = !editMode && !formState.raw;
  const exportDocument = offerExample ? example : parsed.session;
  const error = fileError || (formState.raw && parsed.error);
  return <TimelineFormLayout icon={<MessagesSquare />} title={editMode ? 'Edit AI agent session' : 'Import AI agent session'}
    editMode={editMode} onCancel={onCancel} onClear={editMode ? undefined : () => { cancelImport(); handleClear(); }}
    onSubmit={handleSubmit} initialFlagHighlight={initialFlagHighlight} isSubmitting={isSubmitting}
    submitLabel={editMode ? 'Save changes' : 'Add session'} submitDisabled={readingFile || !parsed.session || !!fileError}>
    <div className="flex flex-wrap gap-2">
      <input ref={picker} hidden type="file" accept=".json,application/json" aria-label="Session JSON file"
        onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importFile(file); }} />
      <Button type="button" icon={<Upload />} variant="neutral-secondary" onClick={() => picker.current?.click()}>Import JSON</Button>
      <Button type="button" icon={<Download />} variant="neutral-secondary" disabled={readingFile || !exportDocument}
        onClick={() => exportDocument && exportAgentSession(exportDocument)}>
        {offerExample ? 'Download example' : 'Export JSON'}
      </Button>
    </div>
    <TextArea label="Session JSON" className="w-full" helpText="Import a file or paste a session with an id and an ordered entries array. Entry types are user, assistant, and tool.">
      <TextArea.Input aria-label="Session JSON" className="min-h-52 font-mono" spellCheck={false}
        value={formState.raw} placeholder={'{"id": "session-1", "entries": []}'} aria-invalid={!!error} onChange={event => {
          cancelImport(); setFormState({ ...formState, raw: event.target.value });
        }} />
    </TextArea>
    {error && <span role="alert" className="text-caption text-error-color">{error}</span>}
    <TextArea label="Analyst note" className="w-full"><TextArea.Input aria-label="Analyst note" className="min-h-16"
      value={formState.description} onChange={e => setFormState({ ...formState, description: e.target.value })} /></TextArea>
    <DateTimeManager label="Timeline timestamp" value={formState.timestamp} showNowButton onChange={timestamp => setFormState({ ...formState, timestamp })} />
    <TagsManager label="Tags" tags={formState.tags} onTagsChange={tags => setFormState({ ...formState, tags })} />
  </TimelineFormLayout>;
}
