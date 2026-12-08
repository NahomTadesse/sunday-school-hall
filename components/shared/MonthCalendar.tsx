'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { CalendarSystemToggle } from '@/components/shared/CalendarSystemToggle';
import { useCalendarSystem } from '@/lib/useCalendarSystem';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  ETH_WEEKDAYS_AM,
  addEthMonths,
  ethMonthName,
  formatEthiopianLong,
  startOfEthMonth,
  toEthiopian,
} from '@/lib/ethiopian';

export interface CalendarEvent {
  id: string;
  title: string;
  subtitle?: string;
  start: Date;
  end: Date;
  status?: string;
  /** Only meaningful for recurring schedules: CONTINUOUS | DAILY_WINDOW */
  spanMode?: string;
  recurrenceType?: string;
  /** Hex colour sent by the API (accepted booking = green, pending booking = amber, schedule = blue, reserved = grey). */
  color?: string;
  /** "SCHEDULE" | "BOOKING" */
  type?: string;
}

/** Colour legend shown above the calendar. */
export function CalendarLegend({ className }: { className?: string }) {
  const items = [
    { color: '#16A34A', label: 'Accepted booking' },
    { color: '#F59E0B', label: 'Pending booking' },
    { color: '#2563EB', label: 'Schedule' },
    { color: '#DC2626', label: 'Blocked' },
    { color: '#9CA3AF', label: 'Reserved' },
  ];
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

const statusDot: Record<string, string> = {
  PENDING: 'bg-amber-500',
  CONFIRMED: 'bg-emerald-500',
  EXPIRED: 'bg-muted-foreground',
  UNEXPECTED: 'bg-red-500',
  REJECTED: 'bg-red-500',
  CANCELLED: 'bg-muted-foreground',
};

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function eventCoversDay(event: CalendarEvent, day: Date) {
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
  // `end > dayStart` (not >=) so an event ending exactly at 00:00 does not leak onto the next day,
  // while a zero-length event that starts at 00:00 is still shown on its own day.
  return event.start <= dayEnd && (event.end > dayStart || isSameDay(event.start, day));
}

/** Time of day in minutes, used to order the events of one day. */
const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();
const byTimeOfDay = (a: CalendarEvent, b: CalendarEvent) => minutesOfDay(a.start) - minutesOfDay(b.start);

const fmtTime = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });

/**
 * Time label shown for an event on a given day.
 * - single-day event: "09:00 – 11:00"
 * - DAILY_WINDOW spanning several days: the same daily window on every day
 * - CONTINUOUS spanning several days: starts on the first day, runs all day in between, ends on the last day
 */
function timeLabelForDay(event: CalendarEvent, day: Date, allDayLabel: string) {
  if (isSameDay(event.start, event.end)) return `${fmtTime(event.start)} – ${fmtTime(event.end)}`;
  if (event.spanMode === 'DAILY_WINDOW') return `${fmtTime(event.start)} – ${fmtTime(event.end)}`;
  if (isSameDay(day, event.start)) return `${fmtTime(event.start)} →`;
  if (isSameDay(day, event.end)) return `→ ${fmtTime(event.end)}`;
  return allDayLabel;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Hover card for an event name: full start and end (date + time). */
function EventTooltip({ event, children }: { event: CalendarEvent; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs space-y-0.5">
        <p className="font-semibold">{event.title}</p>
        {event.subtitle && <p className="opacity-80">{event.subtitle}</p>}
        <p>
          Start: {fmtDate(event.start)} {fmtTime(event.start)}
        </p>
        <p>
          End: {fmtDate(event.end)} {fmtTime(event.end)}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

export function MonthCalendar({
  events,
  weekdayLabels,
  todayLabel,
  noEventsLabel,
  eventsOnLabel,
  allDayLabel,
  continuousLabel,
  dailyWindowLabel,
}: {
  events: CalendarEvent[];
  weekdayLabels?: string[];
  todayLabel?: string;
  noEventsLabel?: string;
  eventsOnLabel?: string;
  allDayLabel?: string;
  continuousLabel?: string;
  dailyWindowLabel?: string;
}) {
  const today = useMemo(() => new Date(), []);
  const [system] = useCalendarSystem();
  const eth = system === 'ethiopian';
  const am = useLanguage().locale === 'am';
  // any date inside the month that is shown
  const [anchor, setAnchor] = useState<Date>(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<Date>(today);

  const weekdays = eth
    ? (am ? ETH_WEEKDAYS_AM : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    : (weekdayLabels ?? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

  const first = eth ? startOfEthMonth(anchor) : new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const ethAnchor = toEthiopian(first);

  const monthLabel = eth
    ? `${ethMonthName(ethAnchor.m, am)} ${ethAnchor.y}`
    : first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const days = useMemo(() => {
    const gridStart = new Date(first.getFullYear(), first.getMonth(), first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  }, [first.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const inShownMonth = (d: Date) => (eth ? toEthiopian(d).m === ethAnchor.m : d.getMonth() === first.getMonth());
  const shift = (delta: number) => setAnchor(eth ? addEthMonths(first, delta) : new Date(first.getFullYear(), first.getMonth() + delta, 1));
  // the other calendar, as a quiet second line under the month name
  const lastOfMonth = days.filter(inShownMonth).slice(-1)[0] ?? first;
  const monthSub = eth
    ? `${first.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${lastOfMonth.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
    : undefined;

  const eventsForSelected = events.filter((e) => eventCoversDay(e, selectedDay)).sort(byTimeOfDay);

  return (
    <TooltipProvider delayDuration={150}>
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold">{monthLabel}</h3>
          {monthSub && <p className="text-xs text-muted-foreground">{monthSub}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CalendarSystemToggle />
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const now = new Date();
                setAnchor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDay(now);
              }}
            >
              {todayLabel ?? 'Today'}
            </Button>
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(-1)} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(1)} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-center text-xs font-medium text-muted-foreground">
        {weekdays.map((d) => (
          <div key={d} className="bg-muted/50 py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border">
        {days.map((day, i) => {
          const inMonth = inShownMonth(day);
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selectedDay);
          const dayEvents = events.filter((e) => eventCoversDay(e, day)).sort(byTimeOfDay);

          return (
            <button
              key={i}
              onClick={() => setSelectedDay(day)}
              className={cn(
                'relative flex min-h-[76px] flex-col items-start gap-1 bg-background p-1.5 text-start transition-colors hover:bg-accent/60 sm:min-h-[92px] sm:p-2',
                !inMonth && 'bg-muted/30 text-muted-foreground/50',
                isSelected && 'ring-2 ring-inset ring-primary'
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full text-xs',
                  isToday && 'bg-primary text-primary-foreground font-semibold'
                )}
              >
                {eth ? toEthiopian(day).d : day.getDate()}
              </span>
              {eth && (
                <span className="absolute end-1.5 top-1.5 text-[10px] text-muted-foreground/70 tabular-nums">{day.getDate()}</span>
              )}
              <div className="flex w-full flex-1 flex-col gap-0.5 overflow-hidden">
                {dayEvents.slice(0, 2).map((e) => (
                  <EventTooltip key={e.id} event={e}>
                    <span
                      className="flex items-center gap-1 truncate rounded bg-accent px-1 py-0.5 text-[10px] text-accent-foreground"
                      style={e.color ? { borderLeft: `3px solid ${e.color}` } : undefined}
                    >
                      <span
                        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', !e.color && (statusDot[e.status || ''] || 'bg-primary'))}
                        style={e.color ? { backgroundColor: e.color } : undefined}
                      />
                      <span className="truncate">
                        {(isSameDay(e.start, e.end) || e.spanMode === 'DAILY_WINDOW') && (
                          <span className="me-1 opacity-70">{fmtTime(e.start)}</span>
                        )}
                        {e.title}
                      </span>
                    </span>
                  </EventTooltip>
                ))}
                {dayEvents.length > 2 && (
                  <span className="text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border p-4">
        <h4 className="mb-3 text-sm font-semibold">
          {eventsOnLabel ?? 'Schedules on'}{' '}
          {eth
            ? `${formatEthiopianLong(selectedDay, am)} (${selectedDay.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })})`
            : selectedDay.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </h4>
        {eventsForSelected.length > 0 ? (
          <ul className="space-y-2">
            {eventsForSelected.map((e) => (
              <li
                key={e.id}
                className="flex items-start justify-between gap-3 rounded-md border p-3 text-sm"
                style={e.color ? { borderLeft: `4px solid ${e.color}` } : undefined}
              >
                <div className="min-w-0">
                  <EventTooltip event={e}>
                    <p className="w-fit max-w-full cursor-default truncate font-medium">{e.title}</p>
                  </EventTooltip>
                  {e.subtitle && <p className="truncate text-xs text-muted-foreground">{e.subtitle}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {timeLabelForDay(e, selectedDay, allDayLabel ?? 'All day')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {e.type === 'BOOKING' && <Badge variant="outline" className="text-[10px]">Booking</Badge>}
                  {e.status && <Badge variant="secondary">{e.status}</Badge>}
                  {e.spanMode && !isSameDay(e.start, e.end) && (
                    <Badge variant="outline" className="text-[10px]">
                      {e.spanMode === 'DAILY_WINDOW'
                        ? (dailyWindowLabel ?? 'Daily window')
                        : (continuousLabel ?? 'Continuous')}
                    </Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{noEventsLabel ?? 'No schedules this day'}</p>
        )}
      </div>
    </div>
    </TooltipProvider>
  );
}