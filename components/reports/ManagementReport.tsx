'use client';

import { useEffect, useMemo, useState } from 'react';
import Cookies from 'js-cookie';
import * as XLSX from 'xlsx';
import { Bar } from 'react-chartjs-2';
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip as ChartTooltip } from 'chart.js';
import { Download, FilterX, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarSystemToggle } from '@/components/shared/CalendarSystemToggle';
import { API_BASE, handleUnauthorized } from '@/lib/api';
import { useCalendarSystem } from '@/lib/useCalendarSystem';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSettings } from '@/contexts/SettingsContext';
import { addEthMonths, daysInEthMonth, ethMonthName, fromEthiopian, startOfEthMonth, toEthiopian } from '@/lib/ethiopian';

ChartJS.register(CategoryScale, LinearScale, BarElement, ChartTooltip, Legend);

interface Booking {
  id: string;
  customerName: string;
  phoneNumber?: string;
  email?: string;
  hallId?: string;
  hallName?: string;
  member: boolean;
  bookingStatus: string;
  paymentStatus?: string;
  finalPrice?: number;
  amountPaid?: number;
  startingBookingDate: string | null;
  endBookingDate?: string | null;
  eventName?: string;
  purpose?: string;
}

const C = { confirmed: '#16A34A', pending: '#F59E0B', rejected: '#DC2626', blue: '#274C9E', grey: '#9CA3AF' };
const pct = (n: number) => `${Math.round(n)}%`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const toInput = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromInput = (v: string) => (v ? new Date(`${v}T00:00:00`) : null);
const num = (v: unknown) => (typeof v === 'number' && !isNaN(v) ? v : Number(v) || 0);
const hoursOf = (b: Booking) => {
  if (!b.startingBookingDate || !b.endBookingDate) return 0;
  const h = (new Date(b.endBookingDate).getTime() - new Date(b.startingBookingDate).getTime()) / 3600000;
  return h > 0 ? h : 0;
};

type Preset = 'thisMonth' | 'lastMonth' | 'last30' | 'thisYear' | 'all' | 'custom';

/** Date range for a preset. "Month" and "year" follow the selected calendar (Ethiopian months are 30 days + Pagume). */
function rangeFor(preset: Preset, eth: boolean): [Date | null, Date | null] {
  const today = startOfDay(new Date());
  switch (preset) {
    case 'thisMonth': {
      if (!eth) return [new Date(today.getFullYear(), today.getMonth(), 1), new Date(today.getFullYear(), today.getMonth() + 1, 0)];
      const s = startOfEthMonth(today);
      const e = toEthiopian(today);
      return [s, fromEthiopian(e.y, e.m, daysInEthMonth(e.y, e.m))];
    }
    case 'lastMonth': {
      if (!eth) return [new Date(today.getFullYear(), today.getMonth() - 1, 1), new Date(today.getFullYear(), today.getMonth(), 0)];
      const s = addEthMonths(today, -1);
      const e = toEthiopian(s);
      return [s, fromEthiopian(e.y, e.m, daysInEthMonth(e.y, e.m))];
    }
    case 'last30':
      return [addDays(today, -29), today];
    case 'thisYear': {
      if (!eth) return [new Date(today.getFullYear(), 0, 1), new Date(today.getFullYear(), 11, 31)];
      const e = toEthiopian(today);
      return [fromEthiopian(e.y, 1, 1), fromEthiopian(e.y, 13, daysInEthMonth(e.y, 13))];
    }
    default:
      return [null, null];
  }
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ManagementReport() {
  const { locale } = useLanguage();
  const { settings } = useSettings();
  const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} ${settings.currency}`;
  const am = locale === 'am';
  const [system] = useCalendarSystem();
  const eth = system === 'ethiopian';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const [preset, setPreset] = useState<Preset>('thisYear');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [hall, setHall] = useState('');
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [customerType, setCustomerType] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const userDataString = Cookies.get('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;
    fetch(`${API_BASE}/book`, { headers: { Authorization: `Bearer ${userData?.access_token}` } })
      .then((r) => {
        if (r.status === 401 || r.status === 403) {
          handleUnauthorized();
          return [];
        }
        return r.json();
      })
      .then((d) => setBookings(Array.isArray(d) ? d : []))
      .catch(() => toast.error('Could not load bookings for the report.'))
      .finally(() => setLoading(false));
  }, []);

  // a preset recalculates the range, picking a date by hand switches to "Custom"
  useEffect(() => {
    if (preset === 'custom') return;
    const [s, e] = rangeFor(preset, eth);
    setFrom(s ? toInput(s) : '');
    setTo(e ? toInput(e) : '');
  }, [preset, eth]);

  const hallOptions = useMemo(() => {
    const names = Array.from(new Set(bookings.map((b) => b.hallName).filter(Boolean))) as string[];
    return [{ value: '', label: 'All halls' }, ...names.sort().map((n) => ({ value: n, label: n }))];
  }, [bookings]);

  const filtered = useMemo(() => {
    const f = fromInput(from);
    const t = fromInput(to);
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
      if (!b.startingBookingDate) return false;
      const d = startOfDay(new Date(b.startingBookingDate));
      if (f && d < f) return false;
      if (t && d > t) return false;
      if (hall && b.hallName !== hall) return false;
      if (status && b.bookingStatus !== status) return false;
      if (payment && b.paymentStatus !== payment) return false;
      if (customerType === 'member' && !b.member) return false;
      if (customerType === 'non' && b.member) return false;
      if (q && ![b.customerName, b.phoneNumber, b.email, b.eventName].some((v) => v?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [bookings, from, to, hall, status, payment, customerType, query]);

  const r = useMemo(() => {
    const confirmed = filtered.filter((b) => b.bookingStatus === 'CONFIRMED');
    const pending = filtered.filter((b) => b.bookingStatus === 'PENDING');
    const rejected = filtered.filter((b) => b.bookingStatus === 'REJECTED');
    const expected = confirmed.reduce((n, b) => n + num(b.finalPrice), 0);
    const collected = confirmed.reduce((n, b) => n + num(b.amountPaid), 0);
    const decided = confirmed.length + rejected.length;

    // buckets: days for short ranges, months (Ethiopian or Gregorian) for long ones
    const f = fromInput(from);
    const t = fromInput(to);
    const spanDays = f && t ? (t.getTime() - f.getTime()) / 86400000 : 999;
    const bucketOf = (d: Date) => {
      if (spanDays <= 62) return { key: toInput(d), label: eth ? `${ethMonthName(toEthiopian(d).m, am).slice(0, 3)} ${toEthiopian(d).d}` : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) };
      if (eth) {
        const e = toEthiopian(d);
        return { key: `${e.y}-${String(e.m).padStart(2, '0')}`, label: `${ethMonthName(e.m, am)} ${e.y}` };
      }
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }) };
    };
    const buckets = new Map<string, { label: string; confirmed: number; pending: number; rejected: number; revenue: number }>();
    for (const b of filtered) {
      const { key, label } = bucketOf(new Date(b.startingBookingDate!));
      const cur = buckets.get(key) ?? { label, confirmed: 0, pending: 0, rejected: 0, revenue: 0 };
      if (b.bookingStatus === 'CONFIRMED') {
        cur.confirmed++;
        cur.revenue += num(b.finalPrice);
      } else if (b.bookingStatus === 'PENDING') cur.pending++;
      else if (b.bookingStatus === 'REJECTED') cur.rejected++;
      buckets.set(key, cur);
    }
    const trend = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);

    const byHallMap = new Map<string, { hall: string; total: number; confirmed: number; hours: number; expected: number; collected: number }>();
    for (const b of filtered) {
      const name = b.hallName || '—';
      const cur = byHallMap.get(name) ?? { hall: name, total: 0, confirmed: 0, hours: 0, expected: 0, collected: 0 };
      cur.total++;
      if (b.bookingStatus === 'CONFIRMED') {
        cur.confirmed++;
        cur.hours += hoursOf(b);
        cur.expected += num(b.finalPrice);
        cur.collected += num(b.amountPaid);
      }
      byHallMap.set(name, cur);
    }
    const byHall = Array.from(byHallMap.values()).sort((a, b) => b.expected - a.expected);

    const weekday = Array(7).fill(0) as number[];
    confirmed.forEach((b) => weekday[new Date(b.startingBookingDate!).getDay()]++);

    const custMap = new Map<string, { name: string; phone?: string; bookings: number; expected: number; member: boolean }>();
    confirmed.forEach((b) => {
      const key = b.phoneNumber || b.email || b.customerName;
      const cur = custMap.get(key) ?? { name: b.customerName, phone: b.phoneNumber, bookings: 0, expected: 0, member: b.member };
      cur.bookings++;
      cur.expected += num(b.finalPrice);
      custMap.set(key, cur);
    });
    const topCustomers = Array.from(custMap.values()).sort((a, b) => b.expected - a.expected).slice(0, 8);

    const payments = ['PAID', 'PARTIAL', 'UNPAID', 'PENDING'].map((p) => ({ p, n: confirmed.filter((b) => b.paymentStatus === p).length }));

    return {
      confirmed, pending, rejected, expected, collected,
      outstanding: Math.max(expected - collected, 0),
      acceptance: decided ? (confirmed.length / decided) * 100 : 0,
      avg: confirmed.length ? expected / confirmed.length : 0,
      hours: confirmed.reduce((n, b) => n + hoursOf(b), 0),
      collectionRate: expected ? (collected / expected) * 100 : 0,
      members: filtered.filter((b) => b.member).length,
      trend, byHall, weekday, topCustomers, payments,
    };
  }, [filtered, from, to, eth, am]);

  const reset = () => {
    setPreset('thisYear');
    setHall('');
    setStatus('');
    setPayment('');
    setCustomerType('');
    setQuery('');
  };
  const dirty = !!(hall || status || payment || customerType || query || preset !== 'thisYear');

  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Period', `${from || 'start'} to ${to || 'today'}`],
        ['Bookings', filtered.length],
        ['Accepted', r.confirmed.length],
        ['Pending', r.pending.length],
        ['Rejected', r.rejected.length],
        ['Acceptance rate %', Math.round(r.acceptance)],
        ['Expected revenue (accepted)', r.expected],
        ['Collected', r.collected],
        ['Outstanding', r.outstanding],
        ['Hours booked', Math.round(r.hours)],
      ]),
      'Summary'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(r.byHall.map((h) => ({ Hall: h.hall, Bookings: h.total, Accepted: h.confirmed, 'Hours booked': Math.round(h.hours), Revenue: h.expected, Collected: h.collected, Outstanding: Math.max(h.expected - h.collected, 0) }))),
      'By hall'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(filtered.map((b) => ({ Customer: b.customerName, Phone: b.phoneNumber, Member: b.member ? 'Yes' : 'No', Hall: b.hallName, Event: b.eventName, Start: b.startingBookingDate, End: b.endBookingDate, Status: b.bookingStatus, Payment: b.paymentStatus, Price: b.finalPrice, Paid: b.amountPaid }))),
      'Bookings'
    );
    XLSX.writeFile(wb, `hall-report-${from || 'all'}_${to || 'all'}.xlsx`);
  };

  const barOpts = (stacked: boolean) => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: stacked, position: 'bottom' as const, labels: { boxWidth: 10, usePointStyle: true } } },
    scales: { x: { stacked, grid: { display: false } }, y: { stacked, beginAtZero: true, ticks: { precision: 0 } } },
  });

  const weekdayNames = am ? ['እሁድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const maxWeekday = Math.max(1, ...r.weekday);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card>
        <CardContent className="space-y-4 pt-5 sm:pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {([['thisMonth', 'This month'], ['lastMonth', 'Last month'], ['last30', 'Last 30 days'], ['thisYear', eth ? 'This Ethiopian year' : 'This year'], ['all', 'All time']] as [Preset, string][]).map(([v, label]) => (
                <Button key={v} size="sm" variant={preset === v ? 'default' : 'outline'} onClick={() => setPreset(v)}>
                  {label}
                </Button>
              ))}
            </div>
            <CalendarSystemToggle />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label>From</Label>
              <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset('custom'); }} />
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset('custom'); }} />
            </div>
            <div className="space-y-1.5">
              <Label>Hall</Label>
              <Select options={hallOptions} value={hall} onValueChange={setHall} />
            </div>
            <div className="space-y-1.5">
              <Label>Booking status</Label>
              <Select
                options={[{ value: '', label: 'All statuses' }, { value: 'CONFIRMED', label: 'Accepted' }, { value: 'PENDING', label: 'Pending' }, { value: 'REJECTED', label: 'Rejected' }]}
                value={status}
                onValueChange={setStatus}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment</Label>
              <Select
                options={[{ value: '', label: 'All payments' }, { value: 'PAID', label: 'Paid' }, { value: 'PARTIAL', label: 'Partly paid' }, { value: 'UNPAID', label: 'Unpaid' }]}
                value={payment}
                onValueChange={setPayment}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Customer</Label>
              <Select
                options={[{ value: '', label: 'Members and non-members' }, { value: 'member', label: 'Members' }, { value: 'non', label: 'Non-members' }]}
                value={customerType}
                onValueChange={setCustomerType}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Search</Label>
              <div className="relative">
                <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="ps-9" placeholder="Customer, phone, email or event" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {filtered.length} of {bookings.length} bookings, by event date
            </p>
            <div className="flex gap-2">
              {dirty && (
                <Button variant="outline" size="sm" className="gap-1.5" onClick={reset}>
                  <FilterX className="h-4 w-4" />
                  Clear filters
                </Button>
              )}
              <Button size="sm" className="gap-1.5" onClick={exportXlsx} disabled={!filtered.length}>
                <Download className="h-4 w-4" />
                Export to Excel
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Bookings" value={String(filtered.length)} hint={`${r.confirmed.length} accepted · ${r.pending.length} pending · ${r.rejected.length} rejected`} />
            <Kpi label="Revenue (accepted)" value={money(r.expected)} hint={`Average ${money(r.avg)} per booking`} />
            <Kpi label="Collected" value={money(r.collected)} hint={`${pct(r.collectionRate)} of revenue`} />
            <Kpi label="Outstanding" value={money(r.outstanding)} hint="Accepted but not yet paid" />
            <Kpi label="Acceptance rate" value={pct(r.acceptance)} hint="Accepted of decided requests" />
            <Kpi label="Hours booked" value={Math.round(r.hours).toLocaleString('en-US')} hint="Accepted bookings only" />
            <Kpi label="Member bookings" value={String(r.members)} hint={`${filtered.length - r.members} non-member`} />
            <Kpi label="Waiting for decision" value={String(r.pending.length)} hint="Pending requests in this period" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Bookings over time</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <Bar
                    options={barOpts(true)}
                    data={{
                      labels: r.trend.map((t) => t.label),
                      datasets: [
                        { label: 'Accepted', data: r.trend.map((t) => t.confirmed), backgroundColor: C.confirmed },
                        { label: 'Pending', data: r.trend.map((t) => t.pending), backgroundColor: C.pending },
                        { label: 'Rejected', data: r.trend.map((t) => t.rejected), backgroundColor: C.rejected },
                      ],
                    }}
                  />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Revenue over time ({settings.currency})</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <Bar
                    options={barOpts(false)}
                    data={{ labels: r.trend.map((t) => t.label), datasets: [{ label: 'Revenue', data: r.trend.map((t) => t.revenue), backgroundColor: C.blue }] }}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>By hall</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hall</TableHead>
                    <TableHead className="text-end">Bookings</TableHead>
                    <TableHead className="text-end">Accepted</TableHead>
                    <TableHead className="text-end">Hours</TableHead>
                    <TableHead className="text-end">Revenue</TableHead>
                    <TableHead className="text-end">Collected</TableHead>
                    <TableHead className="text-end">Outstanding</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.byHall.length ? (
                    r.byHall.map((h) => (
                      <TableRow key={h.hall}>
                        <TableCell className="font-medium">{h.hall}</TableCell>
                        <TableCell className="text-end">{h.total}</TableCell>
                        <TableCell className="text-end">{h.confirmed}</TableCell>
                        <TableCell className="text-end">{Math.round(h.hours)}</TableCell>
                        <TableCell className="text-end">{money(h.expected)}</TableCell>
                        <TableCell className="text-end">{money(h.collected)}</TableCell>
                        <TableCell className="text-end">{money(Math.max(h.expected - h.collected, 0))}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                        No bookings match these filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Busiest days</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {r.weekday.map((n, i) => (
                  <div key={i} className="grid grid-cols-[3.5rem_1fr_2rem] items-center gap-3 text-sm">
                    <span className="text-muted-foreground">{weekdayNames[i]}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${(n / maxWeekday) * 100}%`, backgroundColor: C.blue }} />
                    </div>
                    <span className="text-end tabular-nums">{n}</span>
                  </div>
                ))}
                <p className="pt-1 text-xs text-muted-foreground">Accepted bookings by weekday of the event.</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Payments (accepted)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {r.payments.map(({ p, n }) => (
                  <div key={p} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{{ PAID: 'Paid', PARTIAL: 'Partly paid', UNPAID: 'Unpaid', PENDING: 'Awaiting payment' }[p]}</span>
                    <span className="font-semibold tabular-nums">{n}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top customers</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {r.topCustomers.length ? (
                  r.topCustomers.map((c) => (
                    <div key={c.name + c.phone} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.bookings} {c.bookings === 1 ? 'booking' : 'bookings'}
                          {c.member ? ' · member' : ''}
                        </p>
                      </div>
                      <span className="shrink-0 tabular-nums">{money(c.expected)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No accepted bookings in this period.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
