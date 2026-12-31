import { hasFlag } from 'country-flag-icons';
import 'country-flag-icons/3x2/flags.css';

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });

export function CountryCode({ code }: { code: string }) {
  const country = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country) || !hasFlag(country)) return <>{code}</>;
  return (
    <span data-country-code={country} className="inline-flex shrink-0 items-center gap-1 align-middle" title={regionNames.of(country)}>
      <span aria-hidden="true" className={`flag:${country} shrink-0 ring-1 ring-inset ring-neutral-500/20`} />
      <span>{country}</span>
    </span>
  );
}
