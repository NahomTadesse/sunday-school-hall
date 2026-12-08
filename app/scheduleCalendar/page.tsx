'use client';

import { AddButton } from '@/components/shared/AddButton';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, LayoutList } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SkeletonRows } from '@/components/ui/skeleton-row';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarLegend, MonthCalendar, type CalendarEvent } from '@/components/shared/MonthCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import { fetchCalendarEvents } from '@/lib/events';
import { fmtDateTime } from '@/lib/schedule';

const ALL_HALLS = 'ALL';

export default function ScheduleCalendarPage() {
  const { t, locale } = useLanguage();
  const [allEvents, setAllEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [hall, setHall] = useState(ALL_HALLS);

  useEffect(() => {
    fetchCalendarEvents()
      .then(setAllEvents)
      .catch((error) => console.error('Error fetching calendar events:', error))
      .finally(() => setLoading(false));
  }, []);

  const hallOptions = useMemo(() => {
    const names = Array.from(new Set(allEvents.map((e) => e.subtitle).filter(Boolean))) as string[];
    return [{ value: ALL_HALLS, label: 'All halls' }, ...names.sort().map((n) => ({ value: n, label: n }))];
  }, [allEvents]);

  const events = useMemo(
    () => (hall === ALL_HALLS ? allEvents : allEvents.filter((e) => e.subtitle === hall)),
    [allEvents, hall]
  );

  const weekdayLabels =
    locale === 'am'
      ? ['እሁድ', 'ሰኞ', 'ማክሰ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <Card className="animate-fade-in-up">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" />
          {t('nav.scheduleCalendar')}
        </CardTitle>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="w-full sm:w-56">
            <Select options={hallOptions} value={hall} onValueChange={setHall} />
          </div>
          <AddButton href="/scheduleCreate">Add schedule</AddButton>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <CalendarLegend />
        <Tabs defaultValue="calendar">
          <TabsList>
            <TabsTrigger value="calendar" className="gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" />
              {t('calendar.calendarView')}
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-1.5">
              <LayoutList className="h-3.5 w-3.5" />
              {t('calendar.listView')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="calendar">
            {loading ? (
              <SkeletonRows rows={6} cols={7} />
            ) : (
              <MonthCalendar
                events={events}
                weekdayLabels={weekdayLabels}
                todayLabel={t('calendar.today')}
                noEventsLabel={t('calendar.noEvents')}
                eventsOnLabel={t('calendar.eventsOn')}
                allDayLabel={t('calendar.allDay')}
                continuousLabel={t('calendar.continuous')}
                dailyWindowLabel={t('calendar.dailyWindow')}
              />
            )}
          </TabsContent>

          <TabsContent value="list">
            {loading ? (
              <SkeletonRows rows={5} cols={5} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Hall</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Start</TableHead>
                    <TableHead>End</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.length > 0 ? (
                    events.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>
                          <span className="flex items-center gap-2 text-sm">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: e.color || '#2563EB' }} />
                            {e.type === 'BOOKING' ? 'Booking' : 'Schedule'}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium">{e.subtitle}</TableCell>
                        <TableCell>{e.title}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{fmtDateTime(e.start)}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{fmtDateTime(e.end)}</TableCell>
                        <TableCell>{e.status && <Badge variant="secondary">{e.status}</Badge>}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                        {t('common.nothingFound')}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
