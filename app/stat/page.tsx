'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Inbox } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ManagementReport } from '@/components/reports/ManagementReport';
import { CalendarLegend, type CalendarEvent } from '@/components/shared/MonthCalendar';
import { DayRuler, type RulerHall } from '@/components/shared/DayRuler';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSettings } from '@/contexts/SettingsContext';
import { getAccessToken } from '@/app/utils/auth';
import { API_BASE, handleUnauthorized } from '@/lib/api';
import { fetchCalendarEvents } from '@/lib/events';
import { formatEthiopian } from '@/lib/ethiopian';

interface Summary {
  totalBookings?: number;
  confirmedBookings?: number;
  rejectedBookings?: number;
  pendingBookings?: number;
  memberBookings?: number;
  nonMemberBookings?: number;
}

const STATUS_COLORS = { confirmed: '#16A34A', pending: '#F59E0B', rejected: '#DC2626' };

/** A single proportional bar: the whole is the total, each segment a share of it. */
function ProportionBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div className="space-y-3">
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
        {total > 0 &&
          parts.map((p) => (
            <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color }} />
          ))}
      </div>
      <dl className="grid gap-3" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
              {p.label}
            </dt>
            <dd className="mt-0.5 font-display text-2xl font-semibold tabular-nums">{p.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function StatsPage() {
  const router = useRouter();
  const { t, locale } = useLanguage();
  const { settings } = useSettings();
  const [summary, setSummary] = useState<Summary>({});
  const [halls, setHalls] = useState<RulerHall[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      router.push('/login');
      return;
    }
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const get = async (path: string) => {
      const r = await fetch(`${API_BASE}${path}`, { headers });
      if (r.status === 401 || r.status === 403) {
        handleUnauthorized();
        throw new Error('unauthorized');
      }
      return r.json();
    };
    Promise.allSettled([get('/book/booking-summary'), get('/hall'), fetchCalendarEvents()]).then(([s, h, e]) => {
      if (s.status === 'fulfilled') setSummary(s.value);
      if (h.status === 'fulfilled' && Array.isArray(h.value)) setHalls(h.value.map((x: RulerHall) => ({ id: x.id, name: x.name })));
      if (e.status === 'fulfilled') setEvents(e.value);
      setLoading(false);
    });
  }, [router]);

  const today = useMemo(() => new Date(), []);
  const todayLabel = today.toLocaleDateString(locale === 'am' ? 'am-ET' : 'en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const hasToday = events.some((e) => e.start.toDateString() === today.toDateString() || (e.start <= today && e.end >= today));
  const pending = summary.pendingBookings || 0;

  return (
    <Tabs defaultValue="today" className="space-y-6">
      <TabsList>
        <TabsTrigger value="today">{t('dashboard.today')}</TabsTrigger>
        <TabsTrigger value="reports">Reports</TabsTrigger>
      </TabsList>

      <TabsContent value="today" className="space-y-6">
      {pending > 0 && (
        <Link
          href="/booked"
          className="group flex items-center gap-4 rounded-xl border border-gold/40 bg-gold/10 px-5 py-4 transition-colors hover:bg-gold/15"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold text-gold-foreground">
            <Inbox className="h-5 w-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm sm:text-base">
            <span className="font-display text-xl font-semibold tabular-nums">{pending}</span>{' '}
            <span className="text-foreground/80">{t('dashboard.waiting')}</span>
          </p>
          <span className="hidden items-center gap-1.5 text-sm font-medium text-foreground sm:flex">
            {t('dashboard.review')}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
          </span>
        </Link>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{t('dashboard.hallsToday')}</p>
            <CardTitle className="mt-1 text-2xl">{todayLabel}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{formatEthiopian(today, locale === 'am')}</p>
          </div>
          <CalendarLegend />
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <>
              <DayRuler
                halls={halls}
                events={events}
                day={today}
                freeLabel={t('dashboard.freeAllDay')}
                fromHour={settings.openingHour}
                toHour={settings.closingHour}
              />
              {!hasToday && halls.length > 0 && (
                <p className="mt-4 text-sm text-muted-foreground">{t('dashboard.nothingToday')}</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-baseline justify-between space-y-0">
            <CardTitle>{t('dashboard.byStatus')}</CardTitle>
            <span className="text-sm text-muted-foreground">
              {t('dashboard.totalBookings')}: <span className="font-semibold tabular-nums text-foreground">{summary.totalBookings || 0}</span>
            </span>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <ProportionBar
                parts={[
                  { label: t('dashboard.confirmedBookings'), value: summary.confirmedBookings || 0, color: STATUS_COLORS.confirmed },
                  { label: t('dashboard.pendingBookings'), value: summary.pendingBookings || 0, color: STATUS_COLORS.pending },
                  { label: t('dashboard.rejectedBookings'), value: summary.rejectedBookings || 0, color: STATUS_COLORS.rejected },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t('dashboard.members')}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <ProportionBar
                parts={[
                  { label: t('dashboard.memberBookings'), value: summary.memberBookings || 0, color: 'hsl(223 57% 38%)' },
                  { label: t('dashboard.nonMemberBookings'), value: summary.nonMemberBookings || 0, color: '#9CA3AF' },
                ]}
              />
            )}
          </CardContent>
        </Card>
      </div>
      </TabsContent>

      <TabsContent value="reports">
        <ManagementReport />
      </TabsContent>
    </Tabs>
  );
}
