import { cn } from '@/lib/utils';
import { useSettings } from '@/contexts/SettingsContext';

/**
 * Hall mark: an equal-armed lattice cross in gold leaf on ink, drawn as one shape
 * (a rounded square with a cross cut into it) so it stays crisp from 16px up to a poster.
 */
export function HallMark({ className }: { className?: string }) {
  const { logoUrl } = useSettings();
  // the uploaded organisation logo replaces the built-in mark everywhere
  if (logoUrl) return <img src={logoUrl} alt="Logo" className={cn('h-9 w-9 rounded-[22%] object-contain', className)} />;
  return (
    <svg viewBox="0 0 40 40" className={cn('h-9 w-9', className)} role="img" aria-label="Hohite Birhan Hall">
      <rect width="40" height="40" rx="10" className="fill-[hsl(224_46%_14%)]" />
      <g className="fill-[hsl(41_62%_52%)]">
        {/* arms */}
        <rect x="17.5" y="7" width="5" height="26" rx="1" />
        <rect x="7" y="17.5" width="26" height="5" rx="1" />
        {/* the four terminal squares of a lattice cross */}
        <rect x="14.5" y="7" width="11" height="3.2" rx="1" />
        <rect x="14.5" y="29.8" width="11" height="3.2" rx="1" />
        <rect x="7" y="14.5" width="3.2" height="11" rx="1" />
        <rect x="29.8" y="14.5" width="3.2" height="11" rx="1" />
      </g>
      <rect x="18.6" y="18.6" width="2.8" height="2.8" rx="0.6" className="fill-[hsl(224_46%_14%)]" />
    </svg>
  );
}
