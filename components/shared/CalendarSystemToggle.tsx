'use client';

import { cn } from '@/lib/utils';
import { useCalendarSystem } from '@/lib/useCalendarSystem';

/** Segmented switch: Gregorian | Ethiopian (ዘመን አቆጣጠር). */
export function CalendarSystemToggle({ className }: { className?: string }) {
  const [system, setSystem] = useCalendarSystem();
  const options = [
    { value: 'gregorian' as const, label: 'Gregorian' },
    { value: 'ethiopian' as const, label: 'Ethiopian · ግዕዝ' },
  ];
  return (
    <div role="radiogroup" aria-label="Calendar system" className={cn('inline-flex rounded-lg border bg-muted p-0.5', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={system === o.value}
          onClick={() => setSystem(o.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            system === o.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
