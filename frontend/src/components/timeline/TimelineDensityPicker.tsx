import { ToggleGroup } from '@tidemark-security/ux';
import { Search, ZoomIn, ZoomOut } from 'lucide-react';
import { timelineDetails, type TimelineDetail } from './timelineDetail';

const DETAIL_OPTIONS = {
  row: { label: 'Row', icon: ZoomOut },
  compact: { label: 'Compact', icon: Search },
  full: { label: 'Full', icon: ZoomIn },
};

interface TimelineDensityPickerProps {
  value: TimelineDetail;
  onChange: (value: TimelineDetail) => void;
  labelDisplay?: 'inline' | 'tooltip';
  disabled?: boolean;
}

export function TimelineDensityPicker({ value, onChange, labelDisplay, disabled }: TimelineDensityPickerProps) {
  return (
    <ToggleGroup value={value} labelDisplay={labelDisplay} className="border border-neutral-border p-px"
      onValueChange={next => {
        const density = timelineDetails.find(option => option === next);
        if (density) onChange(density);
      }}>
      {timelineDetails.map(option => {
        const { icon: Icon, label } = DETAIL_OPTIONS[option];
        return <ToggleGroup.Item key={option} value={option} icon={<Icon />} disabled={disabled}>{label}</ToggleGroup.Item>;
      })}
    </ToggleGroup>
  );
}
