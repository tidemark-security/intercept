import type { AgentSessionTranscript } from '@/types/generated/models/AgentSessionTranscript';
import { downloadJson } from '@/utils/downloadJson';

const sessionText = ['harness', 'agent', 'source', 'user', 'userEmail', 'model', 'started', 'ended'];
const toolText = ['time', 'target', 'output'];
const kinds = ['read', 'write', 'shell', 'call', 'other'];
const outcomes = ['Succeeded', 'Failed', 'Blocked'];

function checkObject<K extends string>(value: unknown, name: string, required: readonly K[], optional: string[], other: string[]): asserts value is Record<string, unknown> & Record<K, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${name} must be an object.`);
  const obj = value as Record<string, unknown>;
  for (const key of required) {
    if (typeof obj[key] !== 'string' || (key !== 'text' && !obj[key])) throw new Error(`${name} needs a string for "${key}".`);
  }
  for (const key of optional) {
    if (obj[key] != null && typeof obj[key] !== 'string') throw new Error(`${name}: "${key}" must be text.`);
  }
  const unknown = Object.keys(obj).find(key => !required.some(field => field === key) && !optional.includes(key) && !other.includes(key));
  if (unknown) throw new Error(`${name} has an unrecognized field "${unknown}".`);
}

export function parseSessionJson(raw: string): AgentSessionTranscript {
  let session: unknown;
  try { session = JSON.parse(raw); } catch { throw new Error('Enter valid session JSON.'); }
  checkObject(session, 'Session', ['id'], sessionText, ['entries']);
  if (!Array.isArray(session.entries)) throw new Error('Session needs an ordered "entries" array.');
  const ids = new Set<string>();
  for (const [index, entry] of session.entries.entries()) {
    const name = `Entry ${index + 1}`;
    if (entry?.type === 'tool') {
      checkObject(entry, name, ['id', 'type', 'kind', 'tool'], toolText, ['outcome', 'exit']);
      if (!kinds.includes(entry.kind)) throw new Error(`${name}: use ${kinds.join(', ')} for "kind".`);
      if (entry.outcome != null && !outcomes.includes(entry.outcome as string)) throw new Error(`${name}: use ${outcomes.join(', ')} for "outcome".`);
      if (entry.exit != null && !Number.isSafeInteger(entry.exit)) throw new Error(`${name}: "exit" must be an integer.`);
    } else {
      checkObject(entry, name, ['id', 'type', 'text'], ['time'], []);
      if (entry.type !== 'user' && entry.type !== 'assistant') throw new Error(`${name}: use user, assistant, or tool for "type".`);
    }
    if (ids.has(entry.id)) throw new Error(`${name} repeats the ID "${entry.id}".`);
    ids.add(entry.id);
  }
  return session as AgentSessionTranscript;
}

export function exportAgentSession(session: AgentSessionTranscript) {
  downloadJson(`${session.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.session.json`, session);
}
