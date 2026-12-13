import { useState } from "react";
import { Bell, Save } from "lucide-react";
import { Button, Checkbox } from "@tidemark-security/ux";

import type { SidebarBadgeSettings } from "@/types/generated/models/SidebarBadgeSettings";
import {
  ALERT_STATUS_OPTIONS,
  CASE_STATUS_OPTIONS,
  TASK_STATUS_OPTIONS,
  type StatusOption,
} from "@/utils/statusLabels";

export const SIDEBAR_BADGE_SETTINGS_KEY = "sidebar.badge_counts";

function parseSettings(value: string): SidebarBadgeSettings | null {
  try {
    const settings: SidebarBadgeSettings | null = JSON.parse(value);
    if (
      typeof settings?.include_assigned === "boolean" &&
      Array.isArray(settings.alerts) &&
      Array.isArray(settings.cases) &&
      Array.isArray(settings.tasks)
    ) {
      return settings;
    }
  } catch {
    return null;
  }
  return null;
}

interface SidebarBadgeSettingsSectionProps {
  value: string;
  readOnly: boolean;
  onSave: (settings: SidebarBadgeSettings) => Promise<boolean>;
}

export function SidebarBadgeSettingsSection({ value, readOnly, onSave }: SidebarBadgeSettingsSectionProps) {
  const [saved, setSaved] = useState(() => parseSettings(value));
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const disabled = readOnly || saving;

  async function saveSettings() {
    if (!draft || disabled) return;
    setSaving(true);
    try {
      if (await onSave(draft)) setSaved(draft);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-neutral-border bg-default-background p-4 sm:p-6">
      <div className="flex items-center gap-2 border-b border-neutral-border pb-4">
        <Bell className="h-5 w-5 text-subtext-color" />
        <h3 className="text-heading-3 font-heading-3 text-default-font">Sidebar Badges</h3>
      </div>
      {!draft ? (
        <p className="text-body font-body text-subtext-color">Sidebar badge settings are unavailable.</p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault();
          void saveSettings();
        }}>
          <p className="text-body font-body text-subtext-color">
            Choose what counts toward badges for Alerts, Cases, Tasks, and their pinned Shared Filters. Clear a queue’s statuses to hide its badges.
          </p>
          <div className="flex items-center gap-2 text-body-bold font-body-bold text-default-font">
            <Checkbox
              id="sidebar-include-assigned"
              size="small"
              checked={draft.include_assigned}
              disabled={disabled}
              onCheckedChange={(checked) => setDraft({ ...draft, include_assigned: checked })}
            />
            <label htmlFor="sidebar-include-assigned">Include assigned items</label>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <BadgeStatuses
              label="Alerts"
              options={ALERT_STATUS_OPTIONS}
              value={draft.alerts}
              disabled={disabled}
              onChange={(alerts) => setDraft({ ...draft, alerts })}
            />
            <BadgeStatuses
              label="Cases"
              options={CASE_STATUS_OPTIONS}
              value={draft.cases}
              disabled={disabled}
              onChange={(cases) => setDraft({ ...draft, cases })}
            />
            <BadgeStatuses
              label="Tasks"
              options={TASK_STATUS_OPTIONS}
              value={draft.tasks}
              disabled={disabled}
              onChange={(tasks) => setDraft({ ...draft, tasks })}
            />
          </div>
          {readOnly ? (
            <p className="text-caption font-caption text-subtext-color">Managed by an environment variable.</p>
          ) : (
            <Button type="submit" className="self-start" icon={<Save />} disabled={saving || JSON.stringify(draft) === JSON.stringify(saved)}>
              {saving ? "Saving…" : "Save Sidebar Badges"}
            </Button>
          )}
        </form>
      )}
    </section>
  );
}

function BadgeStatuses<Status extends string>({ label, options, value, disabled, onChange }: {
  label: string;
  options: StatusOption<Status>[];
  value: Status[];
  disabled: boolean;
  onChange: (value: Status[]) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-body-bold font-body-bold text-default-font">{label}</legend>
      {options.map(({ value: status, label: statusLabel }) => {
        const id = `sidebar-badge-${label.toLowerCase()}-${status.toLowerCase()}`;
        return (
          <div key={status} className="flex items-center gap-2 text-body font-body text-default-font">
            <Checkbox
              id={id}
              size="small"
              checked={value.includes(status)}
              disabled={disabled}
              onCheckedChange={(checked) => onChange(checked ? [...value, status] : value.filter((selected) => selected !== status))}
            />
            <label htmlFor={id}>{statusLabel}</label>
          </div>
        );
      })}
    </fieldset>
  );
}
