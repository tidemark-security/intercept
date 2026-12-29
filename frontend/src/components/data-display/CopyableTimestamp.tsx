/**
 * CopyableTimestamp - Displays a timestamp with click-to-copy functionality
 * 
 * Shows relative time by default with optional label, and copies ISO8601 timestamp to clipboard.
 * Includes visual feedback (copy icon on hover, check mark after copy).
 */

import { useState, useMemo } from 'react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';

import { useTheme } from '@/contexts/ThemeContext';
import { QueueSearchText } from '@/components/search/QueueSearchHighlight';
import { useTimezonePreference } from '@/contexts/TimezoneContext';
import { cn } from '@/utils/cn';
import { parseISO8601 } from '@/utils/dateFilters';
import { formatRelativeTime } from '@/utils/dateFormatters';
import { formatTimestampForPreference } from '@/utils/timezonePreference';

import { Check, Copy } from 'lucide-react';

export interface CopyableTimestampProps {
  /** Raw timestamp value (ISO8601 string or Date-parseable string) */
  value: string | null | undefined;
  /** Optional label to display before the timestamp (e.g., "Created", "Modified") */
  label?: string;
  /** Whether to show the full ISO8601 timestamp with relative time in brackets (default: true) */
  showFull?: boolean;
  /** Show only the relative time while retaining the exact timestamp for copying. */
  relativeOnly?: boolean;
  /** Show hours, minutes and the preferred offset. Copy the full timestamp. */
  timeOnly?: boolean;
  /** Visual variant controlling color and icon placement (default: "accent-1-left") */
  variant?: 'accent-1-left' | 'accent-1-right' | 'default-left' | 'default-right';
  /** Additional CSS classes */
  className?: string;
  /** Overrides timestamp, relative-time, label, and icon color classes */
  textClassName?: string;
}

export function useFormattedTimestamp(value: CopyableTimestampProps['value']) {
  const { timezonePreference } = useTimezonePreference();
  return useMemo(() => {
    const parsed = value && parseISO8601(value);
    if (!parsed) return { relativeTime: '', displayTime: '' };
    return {
      relativeTime: formatRelativeTime(value),
      displayTime: formatTimestampForPreference(parsed, timezonePreference),
    };
  }, [value, timezonePreference]);
}

export function CopyableTimestamp({
  value,
  label,
  showFull = true,
  relativeOnly = false,
  timeOnly = false,
  variant = 'default-right',
  className,
  textClassName,
}: CopyableTimestampProps) {
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === 'dark';
  const [isHovered, setIsHovered] = useState(false);
  const isRightVariant = variant.endsWith('-right');
  const isDefaultVariant = variant.startsWith('default');

  const { relativeTime, displayTime } = useFormattedTimestamp(value);
  const { handleCopy: handleCopyTimestamp, copied: isCopied } = useCopyFeedback(displayTime);

  if (!value || !displayTime) {
    return null;
  }

  const timestampTextClasses = textClassName || (isDefaultVariant
    ? 'text-default-font'
    : (isDarkTheme ? 'text-accent-1-600 hover:text-accent-1-500' : 'text-accent-1-800 hover:text-accent-1-700'));
  const supportingTextClasses = textClassName || 'text-subtext-color';

  const iconClasses = cn(
    'h-3 w-3 transition-opacity',
    timestampTextClasses,
    { 'opacity-0': !isHovered && !isCopied, 'opacity-100': isHovered || isCopied }
  );

  const timestampClasses = cn(
    'text-caption font-mono',
    timestampTextClasses
  );

  const icon = isCopied ? (
    <Check className={iconClasses} />
  ) : (
    <Copy className={iconClasses} />
  );

  if (relativeOnly || timeOnly) {
    const clock = displayTime.match(/T(\d{2}:\d{2}).*?(Z|[+-]\d{2}:\d{2})$/);
    const text = clock ? `${clock[1]} ${['Z', '+00:00'].includes(clock[2]) ? 'UTC' : clock[2]}` : displayTime;
    return (
      <button
        type="button"
        className={cn(
          "flex max-w-full flex-wrap items-center gap-1 text-left text-caption font-caption focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus-border",
          timeOnly ? "font-mono text-subtext-color" : supportingTextClasses,
          className,
        )}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        onClick={handleCopyTimestamp}
        title={timeOnly ? `${displayTime} (${relativeTime}) · Click to copy` : `Click to copy: ${displayTime}`}
      >
        {!isRightVariant && icon}
        <span>{label ? `${label} ` : ""}<QueueSearchText>{timeOnly ? text : relativeTime}</QueueSearchText></span>
        {isRightVariant && icon}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center gap-1 cursor-pointer group/timestamp",
        className
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={handleCopyTimestamp}
      title={`Click to copy: ${displayTime}`}
    >
      {!isRightVariant && icon}
      {label && (
        <span className={cn("text-caption font-caption", supportingTextClasses)}>
          {label}:
        </span>
      )}
      <span className={timestampClasses}>
        <QueueSearchText>{displayTime}</QueueSearchText>
      </span>
      {showFull && (
        <span className={cn("text-caption font-caption", supportingTextClasses)}>
          (<QueueSearchText>{relativeTime}</QueueSearchText>)
        </span>
      )}
      {isRightVariant && icon}
    </div>
  );
}

export default CopyableTimestamp;
