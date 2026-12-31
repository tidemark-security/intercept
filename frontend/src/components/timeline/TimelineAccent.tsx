import { IconWrapper } from '@/utils/IconWrapper';
import { cn } from '@/utils/cn';
import { useTheme } from '@/contexts/ThemeContext';
import styles from './TimelineCard.module.css';
import type { CardConfig, CardSystem } from './TimelineCardFactory';

export function characteristicClass(system?: CardSystem) {
  if (!system || system === 'default') return;
  return styles[system];
}

export function TimelineAccent({ config, showLabel }: { config: CardConfig; showLabel: boolean }) {
  const { resolvedTheme } = useTheme();
  const { system, accentIcon, accentText } = config;
  if (!system || !accentIcon || (system === 'default' && !showLabel)) return null;
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 text-caption', {
      'text-subtext-color': system === 'default',
      'text-error-600': system === 'error',
      'text-warning-600': system === 'warning',
      'text-success-600': system === 'success' && resolvedTheme === 'dark',
      'text-success-900': system === 'success' && resolvedTheme === 'light',
    })} title={typeof accentText === 'string' ? accentText : undefined}>
      <IconWrapper className="text-heading-3">{accentIcon}</IconWrapper>
      {showLabel && accentText}
    </span>
  );
}
