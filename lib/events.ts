import Cookies from 'js-cookie';
import { API_BASE, handleUnauthorized } from '@/lib/api';
import type { CalendarEvent } from '@/components/shared/MonthCalendar';

/** One item of GET /scheduler/all-events (schedules + pending/accepted bookings in one feed). */
export interface EventFeedItem {
  id: string;
  title: string;
  start: string;
  end: string;
  hallId?: string | null;
  hallName?: string | null;
  status?: string | null;
  type?: 'SCHEDULE' | 'BOOKING' | string;
  recurrenceGroupId?: string | null;
  color?: string | null;
}

/**
 * Loads every schedule AND booking (accepted + pending) as calendar events.
 * Users without the calendar:view permission only receive "Reserved" blocks, which is enough to pick a free date.
 */
export async function fetchCalendarEvents(): Promise<CalendarEvent[]> {
  const userDataString = Cookies.get('userData');
  const userData = userDataString ? JSON.parse(userDataString) : null;
  const response = await fetch(`${API_BASE}/scheduler/all-events`, {
    headers: { accept: '*/*', Authorization: `Bearer ${userData?.access_token}` },
  });
  if (response.status === 401 || response.status === 403) {
    handleUnauthorized();
    return [];
  }
  const result = await response.json();
  const items: EventFeedItem[] = Array.isArray(result) ? result : result?.data || [];
  return items.flatMap((e) => {
    // "2026-12-08T09:00:00" has no offset, so Date() reads it as local time, which is what we want
    const start = new Date(e.start);
    const end = new Date(e.end ?? e.start);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];
    return [
      {
        id: `${e.type ?? 'EVENT'}-${e.id}`,
        title: e.title || 'Reserved',
        subtitle: e.hallName ?? undefined,
        start,
        end,
        status: e.status ?? undefined,
        color: e.color ?? undefined,
        type: e.type,
      },
    ];
  });
}
