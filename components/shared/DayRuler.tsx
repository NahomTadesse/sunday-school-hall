'use client';

import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { CalendarEvent } from '@/components/shared/MonthCalendar';

export interface RulerHall {
  id: string;
  name: string;
}

/** Hour marks every 3 hours (or 1 for short days), always including the first and last hour. */
function ticksFor(from: number, to: number) {
  const step = to - from <= 8 ? 1 : 3;
  const out = [from];
  for (let h = Math.ceil((from + 1) / step) * step; h < to; h += step) out.push(h);
  out.push(to);
  return out;
}

const hhmm = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const minutesFrom = (d: Date, dayStart: Date) => (d.getTime() - dayStart.getTime()) / 60000;

/**
 * One row per hall for a single day, 06:00 to midnight. Blocks use the colour the API sends
 * (green accepted, amber pending, blue schedule, red blocked), a gold line marks the current time.
 */
export function DayRuler({
  halls,
  events,
  day = new Date(),
  freeLabel = 'Free all day',
  fromHour = 6,
  toHour = 24,
}: {
  halls: RulerHall[];
  events: CalendarEvent[];
  day?: Date;
  freeLabel?: string;
  /** Opening and closing hour from Settings. */
  fromHour?: number;
  toHour?: number;
}) {
  const FROM_HOUR = fromHour;
  const TO_HOUR = toHour;
  const SPAN = (TO_HOUR - FROM_HOUR) * 60;
  const TICKS = ticksFor(FROM_HOUR, TO_HOUR);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const dayStart = useMemo(() => new Date(day.getFullYear(), day.getMonth(), day.getDate()), [day]);
  const nowOffset = (minutesFrom(now, dayStart) - FROM_HOUR * 60) / SPAN;
  const showNow = nowOffset >= 0 && nowOffset <= 1 && now.toDateString() === dayStart.toDateString();

  const rows = useMemo(() => {
    const dayEnd = new Date(dayStart.getTime() + 24 * 3600_000);
    const todays = events.filter((e) => e.start < dayEnd && e.end > dayStart);
    const names = new Set(halls.map((h) => h.name));
    const extra = Array.from(new Set(todays.map((e) => e.subtitle).filter((n): n is string => !!n && !names.has(n))));
    return [...halls.map((h) => h.name), ...extra].map((name) => ({
      name,
      items: todays.filter((e) => e.subtitle === name).sort((a, b) => a.start.getTime() - b.start.getTime()),
    }));
  }, [events, halls, dayStart]);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[7.5rem_1fr] items-end gap-3 sm:grid-cols-[10rem_1fr]">
        <span />
        <div className="relative h-4 text-[11px] text-muted-foreground">
          {TICKS.map((h) => (
            <span
              key={h}
              className="absolute -translate-x-1/2 tabular-nums first:translate-x-0 last:-translate-x-full"
              style={{ left: `${((h - FROM_HOUR) / (TO_HOUR - FROM_HOUR)) * 100}%` }}
            >
              {String(h % 24).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>

      {rows.map((row) => (
        <div key={row.name} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr]">
          <span className="truncate text-sm font-medium" title={row.name}>
            {row.name}
          </span>
          <div className="relative h-10 overflow-hidden rounded-md bg-muted">
            {TICKS.slice(1, -1).map((h) => (
              <span
                key={h}
                className="absolute inset-y-0 w-px bg-border"
                style={{ left: `${((h - FROM_HOUR) / (TO_HOUR - FROM_HOUR)) * 100}%` }}
              />
            ))}
            {row.items.length === 0 && (
              <span className="absolute inset-0 flex items-center ps-3 text-xs text-muted-foreground">{freeLabel}</span>
            )}
            {row.items.map((e) => {
              const start = Math.max(minutesFrom(e.start, dayStart), FROM_HOUR * 60);
              const end = Math.min(minutesFrom(e.end, dayStart), TO_HOUR * 60);
              if (end <= start) return null;
              const left = ((start - FROM_HOUR * 60) / SPAN) * 100;
              const width = Math.max(((end - start) / SPAN) * 100, 1.5);
              return (
                <div
                  key={e.id}
                  title={`${e.title}\n${hhmm(e.start)} – ${hhmm(e.end)}${e.status ? `\n${e.status}` : ''}`}
                  className="absolute inset-y-1 flex items-center overflow-hidden rounded px-2 text-xs font-medium text-white"
                  style={{ left: `${left}%`, width: `${width}%`, backgroundColor: e.color || 'hsl(var(--primary))' }}
                >
                  <span className="truncate">{e.title}</span>
                </div>
              );
            })}
            {showNow && (
              <span
                aria-hidden
                className={cn('pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-gold')}
                style={{ left: `${nowOffset * 100}%` }}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
