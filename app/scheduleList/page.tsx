'use client';

import { AddButton } from '@/components/shared/AddButton';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Cookies from 'js-cookie';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { AlertCircle, CalendarClock, CalendarDays, Check, Download, Eye, LayoutList, MoreVertical, Pencil, RefreshCw, Repeat, Search, StopCircle } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SkeletonRows } from '@/components/ui/skeleton-row';
import { Select, type SelectOption } from '@/components/ui/select';
import { Pagination } from '@/components/ui/pagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FacilitiesPicker } from '@/components/shared/FacilitiesPicker';
import { RequiredMark } from '@/components/shared/RequiredMark';
import { CalendarLegend, MonthCalendar, type CalendarEvent } from '@/components/shared/MonthCalendar';
import { useLanguage } from '@/contexts/LanguageContext';
import { API_BASE, handleUnauthorized } from '@/lib/api';
import { fetchCalendarEvents } from '@/lib/events';
import { parseApiTime, toApiTime } from '@/lib/schedule';
import { useFacilities } from '@/lib/useFacilities';

const PAGE_SIZE = 10;

/** One row of GET /scheduler/list: ONE schedule (a whole series counts once), newest first. */
interface ScheduleGroup {
  key: string;
  singleOccurrence: boolean;
  title: string; // purpose
  location: string; // hall name
  recurrenceType: string;
  startTime: string | number[] | null;
  endTime: string | number[] | null;
  days: string[];
  firstOccurrence: string;
  lastOccurrence: string;
  occurrences: number;
  upcoming: number;
  nextOccurrence: string | null;
  ongoing: boolean;
  createdAt?: string;
  hallId?: string;
  status?: string;
  requirements?: string[];
  start?: string;
  end?: string;
}

interface Hall {
  id: string;
  name: string;
}

interface Counts {
  schedules: number;
  upcomingScheduleDates: number;
  bookings: { pending: number; confirmed: number; total: number };
}

const statusVariant: Record<string, 'default' | 'success' | 'destructive' | 'secondary' | 'warning'> = {
  PENDING: 'warning',
  CONFIRMED: 'success',
  EXPIRED: 'secondary',
  UNEXPECTED: 'destructive',
};


const hm = (v: ScheduleGroup['startTime']) => {
  const t = parseApiTime(v);
  return t ? `${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')}` : '';
};
const day = (v?: string | null, fmt = 'ddd, MMM D, YYYY') => (v ? dayjs(v).format(fmt) : '—');
const repeatLabel = (g: ScheduleGroup) =>
  g.recurrenceType && g.recurrenceType !== 'NONE'
    ? g.recurrenceType.charAt(0) + g.recurrenceType.slice(1).toLowerCase()
    : 'One time';

function authHeader(): Record<string, string> {
  const userDataString = Cookies.get('userData');
  const userData = userDataString ? JSON.parse(userDataString) : null;
  return { Authorization: `Bearer ${userData?.access_token}` };
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2 break-words font-medium">{children || '—'}</dd>
    </div>
  );
}

/** Compact "when" cell: date on the first line, time + count on the second. */
function When({ g }: { g: ScheduleGroup }) {
  const time = `${hm(g.startTime)} – ${hm(g.endTime)}`;
  if (g.singleOccurrence) {
    return (
      <div className="text-sm">
        <div className="font-medium">{day(g.firstOccurrence)}</div>
        <div className="text-xs text-muted-foreground">{time}</div>
      </div>
    );
  }
  return (
    <div className="text-sm">
      <div className="font-medium">
        {repeatLabel(g)}
        {g.days?.length ? ` · ${g.days.map((d) => d.slice(0, 3)).join(', ')}` : ''}
        <span className="ms-1.5 text-xs font-normal text-muted-foreground">{time}</span>
      </div>
      <div className="text-xs text-muted-foreground">
        {g.occurrences} {g.occurrences === 1 ? 'date' : 'dates'}
        {g.ongoing ? ' · repeats endlessly' : ` · ${day(g.firstOccurrence, 'MMM D')} → ${day(g.lastOccurrence, 'MMM D, YYYY')}`}
        {g.nextOccurrence ? ` · next ${day(g.nextOccurrence, 'MMM D')}` : ''}
      </div>
    </div>
  );
}

export default function ScheduleListPage() {
  const { t, locale } = useLanguage();
  const [halls, setHalls] = useState<Hall[]>([]);
  const [hallId, setHallId] = useState('');
  const [groups, setGroups] = useState<ScheduleGroup[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [page, setPage] = useState(1); // 1-based in the UI, 0-based in the API
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [events, setEvents] = useState<CalendarEvent[]>([]);

  const [detailsRow, setDetailsRow] = useState<ScheduleGroup | null>(null);
  const [editRow, setEditRow] = useState<ScheduleGroup | null>(null);
  const [editPurpose, setEditPurpose] = useState('');
  const [editRequirements, setEditRequirements] = useState<string[]>([]);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const REQUIREMENT_OPTIONS = useFacilities(editRequirements); // managed in Settings > Facilities
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [endRow, setEndRow] = useState<ScheduleGroup | null>(null);
  const [endFrom, setEndFrom] = useState('');
  const [postponeRow, setPostponeRow] = useState<ScheduleGroup | null>(null);
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockHallId, setBlockHallId] = useState('');
  const [blockDate, setBlockDate] = useState('');
  const [blockStartTime, setBlockStartTime] = useState('');
  const [blockEndTime, setBlockEndTime] = useState('');
  const [blockPurpose, setBlockPurpose] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page - 1), size: String(PAGE_SIZE) });
      if (hallId) qs.set('hallId', hallId);
      const countQs = hallId ? `?hallId=${hallId}` : '';
      const [listRes, countRes] = await Promise.all([
        fetch(`${API_BASE}/scheduler/list?${qs}`, { headers: authHeader() }),
        fetch(`${API_BASE}/scheduler/counts${countQs}`, { headers: authHeader() }),
      ]);
      if ([listRes.status, countRes.status].some((s) => s === 401 || s === 403)) {
        handleUnauthorized();
        return;
      }
      const list = await listRes.json();
      setGroups(list?.data?.items ?? []);
      setTotalPages(Math.max(1, list?.data?.totalPages ?? 1));
      setTotalItems(list?.data?.totalItems ?? 0);
      const c = await countRes.json().catch(() => null);
      setCounts(c?.data ?? null);
    } catch (error) {
      console.error('Error fetching schedules:', error);
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, [page, hallId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fetch(`${API_BASE}/hall`, { headers: authHeader() })
      .then((r) => (r.status === 401 || r.status === 403 ? (handleUnauthorized(), []) : r.json()))
      .then(setHalls)
      .catch(() => {});
    fetchCalendarEvents().then(setEvents).catch(() => {});
  }, []);

  const hallOptions: SelectOption[] = [{ value: '', label: 'All halls' }, ...halls.map((h) => ({ value: h.id, label: h.name }))];

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      [g.title, g.location, g.status, g.recurrenceType, g.requirements?.join(' ')].some((v) => v?.toLowerCase().includes(q))
    );
  }, [groups, search]);

  const hallName = halls.find((h) => h.id === hallId)?.name;
  const calendarEvents = useMemo(
    () => (hallName ? events.filter((e) => e.subtitle === hallName) : events),
    [events, hallName]
  );

  /** Shared PUT/POST helper: shows the server message and reloads on success. */
  const call = async (url: string, method: string, body: unknown, okMessage: string, key?: string): Promise<boolean> => {
    if (key) setBusyKey(key);
    try {
      const response = await fetch(`${API_BASE}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (response.status === 401 || response.status === 403) {
        handleUnauthorized();
        return false;
      }
      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.success !== false) {
        toast.success(data?.message || okMessage);
        load();
        fetchCalendarEvents().then(setEvents).catch(() => {});
        return true;
      }
      toast.error(data?.message || 'Request failed.');
      return false;
    } catch {
      toast.error('Network error. Please try again.');
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const setSeriesStatus = (g: ScheduleGroup, status: 'CONFIRMED' | 'PENDING') =>
    call(`/scheduler/series/${g.key}/status`, 'PUT', { status }, 'Status updated.', g.key);

  const openEdit = (g: ScheduleGroup) => {
    setEditRow(g);
    setEditPurpose(g.title ?? '');
    setEditRequirements(g.requirements ?? []);
    setEditStartTime(hm(g.startTime));
    setEditEndTime(hm(g.endTime));
  };

  const saveEdit = async () => {
    if (!editRow) return;
    if (!editPurpose.trim() || !editStartTime || !editEndTime) {
      toast.error('Please fill in all required fields.');
      return;
    }
    setEditSaving(true);
    // Dates are not part of this form: a schedule keeps its dates, only purpose, requirements and times change.
    const ok = await call(
      `/scheduler/${editRow.key}`,
      'PUT',
      {
        purpose: editPurpose.trim(),
        requirements: editRequirements,
        startTime: toApiTime(editStartTime),
        endTime: toApiTime(editEndTime),
      },
      'Schedule updated.'
    );
    setEditSaving(false);
    if (ok) setEditRow(null);
  };

  const confirmEnd = async () => {
    if (!endRow) return;
    const ok = await call(`/scheduler/series/${endRow.key}/end${endFrom ? `?from=${endFrom}` : ''}`, 'POST', undefined, 'Schedule ended.');
    if (ok) setEndRow(null);
  };

  const confirmPostpone = async () => {
    if (!postponeRow || !newStart || !newEnd) {
      toast.error('Choose the new start and end.');
      return;
    }
    const local = (v: string) => (v.length === 16 ? `${v}:00` : v);
    const ok = await call(
      '/scheduler/postpone',
      'POST',
      { scheduleId: postponeRow.key, newStartTime: local(newStart), newEndTime: local(newEnd) },
      'Schedule postponed.'
    );
    if (ok) setPostponeRow(null);
  };

  const createBlock = async () => {
    if (!blockHallId || !blockDate || !blockStartTime || !blockEndTime || !blockPurpose.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }
    const ok = await call(
      '/scheduler/unexpected',
      'POST',
      {
        startDate: blockDate,
        endDate: blockDate,
        startTime: toApiTime(blockStartTime),
        endTime: toApiTime(blockEndTime),
        purpose: blockPurpose.trim(),
        requirements: [],
        hallId: blockHallId,
      },
      'Time blocked.'
    );
    if (ok) {
      setBlockOpen(false);
      setBlockDate('');
      setBlockStartTime('');
      setBlockEndTime('');
      setBlockPurpose('');
    }
  };

  const downloadPDF = () => {
    const doc = new jsPDF();
    autoTable(doc, {
      head: [['Purpose', 'Hall', 'Repeat', 'Time', 'First date', 'Dates', 'Status']],
      body: rows.map((g) => [
        g.title,
        g.location,
        repeatLabel(g),
        `${hm(g.startTime)} - ${hm(g.endTime)}`,
        day(g.firstOccurrence),
        g.occurrences,
        g.status ?? '',
      ]),
    });
    doc.save('schedules.pdf');
  };

  const weekdayLabels =
    locale === 'am' ? ['እሁድ', 'ሰኞ', 'ማክሰ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <>
      <Card className="animate-fade-in-up">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-primary" />
              Schedule List
            </CardTitle>
            {counts && (
              <p className="text-sm text-muted-foreground">
                {counts.schedules} schedules · {counts.upcomingScheduleDates} upcoming dates · {counts.bookings.pending} pending and{' '}
                {counts.bookings.confirmed} accepted bookings
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setBlockHallId(hallId);
                setBlockOpen(true);
              }}
            >
              <AlertCircle className="h-4 w-4" />
              Block time
            </Button>
            <Button variant="outline" size="sm" onClick={downloadPDF} className="gap-1.5">
              <Download className="h-4 w-4" />
              Download
            </Button>
            <AddButton href="/scheduleCreate">Add schedule</AddButton>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search this page" value={search} onChange={(e) => setSearch(e.target.value)} className="ps-9" />
            </div>
            <div className="w-56">
              <Select
                options={hallOptions}
                value={hallId}
                onValueChange={(v) => {
                  setHallId(v);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <Tabs defaultValue="list">
            <TabsList>
              <TabsTrigger value="list" className="gap-1.5">
                <LayoutList className="h-3.5 w-3.5" />
                {t('calendar.listView')}
              </TabsTrigger>
              <TabsTrigger value="calendar" className="gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                {t('calendar.calendarView')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="list" className="space-y-3">
              {loading ? (
                <SkeletonRows rows={5} cols={5} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Schedule</TableHead>
                      <TableHead>When</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.length > 0 ? (
                      rows.map((g) => (
                        <TableRow key={g.key} className="cursor-pointer hover:bg-accent/50" onClick={() => setDetailsRow(g)}>
                          <TableCell>
                            <div className="flex items-center gap-1.5 font-medium">
                              {g.title}
                              {!g.singleOccurrence && <Repeat className="h-3.5 w-3.5 text-muted-foreground" />}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {g.location}
                              {g.requirements?.length ? ` · ${g.requirements.join(', ')}` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <When g={g} />
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusVariant[g.status ?? ''] || 'secondary'}>{g.status ?? '—'}</Badge>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={busyKey === g.key}>
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setDetailsRow(g)}>
                                  <Eye className="me-2 h-4 w-4" />
                                  View details
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => openEdit(g)}>
                                  <Pencil className="me-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                {g.status !== 'CONFIRMED' && (
                                  <DropdownMenuItem onClick={() => setSeriesStatus(g, 'CONFIRMED')}>
                                    <Check className="me-2 h-4 w-4" />
                                    {g.singleOccurrence ? 'Approve' : 'Approve all dates'}
                                  </DropdownMenuItem>
                                )}
                                {g.status === 'CONFIRMED' && (
                                  <DropdownMenuItem onClick={() => setSeriesStatus(g, 'PENDING')}>
                                    <RefreshCw className="me-2 h-4 w-4" />
                                    Mark as pending
                                  </DropdownMenuItem>
                                )}
                                {g.singleOccurrence && (
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setPostponeRow(g);
                                      setNewStart(`${g.firstOccurrence}T${hm(g.startTime)}`);
                                      setNewEnd(`${g.lastOccurrence}T${hm(g.endTime)}`);
                                    }}
                                  >
                                    <CalendarDays className="me-2 h-4 w-4" />
                                    Postpone
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                  onClick={() => {
                                    setEndRow(g);
                                    setEndFrom(dayjs().add(1, 'day').format('YYYY-MM-DD'));
                                  }}
                                >
                                  <StopCircle className="me-2 h-4 w-4" />
                                  {g.singleOccurrence ? 'Cancel schedule' : 'End from a date'}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                          Nothing found
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
              <div className="flex items-center justify-between pt-1">
                <p className="text-sm text-muted-foreground">
                  Showing {rows.length} of {totalItems} schedules
                </p>
                <Pagination page={page} totalPages={totalPages} onChange={setPage} />
              </div>
            </TabsContent>

            <TabsContent value="calendar" className="space-y-3">
              <CalendarLegend />
              <MonthCalendar
                events={calendarEvents}
                weekdayLabels={weekdayLabels}
                todayLabel={t('calendar.today')}
                noEventsLabel={t('calendar.noEvents')}
                eventsOnLabel={t('calendar.eventsOn')}
                allDayLabel={t('calendar.allDay')}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Details */}
      <Dialog open={!!detailsRow} onOpenChange={(open) => !open && setDetailsRow(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailsRow?.title}</DialogTitle>
          </DialogHeader>
          {detailsRow && (
            <dl className="divide-y">
              <DetailRow label="Hall">{detailsRow.location}</DetailRow>
              <DetailRow label="Status">
                <Badge variant={statusVariant[detailsRow.status ?? ''] || 'secondary'}>{detailsRow.status}</Badge>
              </DetailRow>
              <DetailRow label="Repeat">
                {repeatLabel(detailsRow)}
                {detailsRow.days?.length ? ` (${detailsRow.days.join(', ')})` : ''}
              </DetailRow>
              <DetailRow label="Time">
                {hm(detailsRow.startTime)} – {hm(detailsRow.endTime)}
              </DetailRow>
              <DetailRow label="First date">{day(detailsRow.firstOccurrence)}</DetailRow>
              <DetailRow label="Last date">{detailsRow.ongoing ? 'Repeats endlessly' : day(detailsRow.lastOccurrence)}</DetailRow>
              <DetailRow label="Dates">{`${detailsRow.occurrences} total · ${detailsRow.upcoming} upcoming`}</DetailRow>
              <DetailRow label="Next date">{day(detailsRow.nextOccurrence)}</DetailRow>
              <DetailRow label="Requirements">
                {detailsRow.requirements?.length ? (
                  <span className="flex flex-wrap gap-1">
                    {detailsRow.requirements.map((r) => (
                      <Badge key={r} variant="outline">
                        {r}
                      </Badge>
                    ))}
                  </span>
                ) : null}
              </DetailRow>
              <DetailRow label="Created">{detailsRow.createdAt ? dayjs(detailsRow.createdAt).format('MMM D, YYYY HH:mm') : '—'}</DetailRow>
            </dl>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailsRow(null)}>
              Close
            </Button>
            {detailsRow && (
              <Button
                onClick={() => {
                  openEdit(detailsRow);
                  setDetailsRow(null);
                }}
              >
                Edit
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit: no dates, only purpose, requirements and times */}
      <Dialog open={!!editRow} onOpenChange={(open) => !open && setEditRow(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Schedule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>
                Purpose
                <RequiredMark />
              </Label>
              <Input value={editPurpose} onChange={(e) => setEditPurpose(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>
                  Start Time
                  <RequiredMark />
                </Label>
                <Input type="time" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>
                  End Time
                  <RequiredMark />
                </Label>
                <Input type="time" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Requirements</Label>
              <FacilitiesPicker options={REQUIREMENT_OPTIONS} value={editRequirements} onChange={setEditRequirements} />
            </div>
            <p className="text-xs text-muted-foreground">
              Changes apply to {editRow?.singleOccurrence ? 'this schedule' : `all ${editRow?.occurrences} dates`}. The dates stay as they are.
              To stop a repeating schedule, use &quot;End from a date&quot;.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRow(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit} loading={editSaving}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* End / cancel */}
      <Dialog open={!!endRow} onOpenChange={(open) => !open && setEndRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{endRow?.singleOccurrence ? 'Cancel schedule' : 'End schedule'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {endRow?.singleOccurrence
                ? 'This removes the schedule from the calendar.'
                : 'Every date from the chosen day onward is removed. Earlier dates are kept.'}
            </p>
            {!endRow?.singleOccurrence && (
              <div className="space-y-1.5">
                <Label>
                  End from
                  <RequiredMark />
                </Label>
                <Input type="date" value={endFrom} onChange={(e) => setEndFrom(e.target.value)} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEndRow(null)}>
              Back
            </Button>
            <Button variant="destructive" onClick={confirmEnd}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Postpone (one-time schedules) */}
      <Dialog open={!!postponeRow} onOpenChange={(open) => !open && setPostponeRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Postpone</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>
                New start
                <RequiredMark />
              </Label>
              <Input type="datetime-local" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>
                New end
                <RequiredMark />
              </Label>
              <Input type="datetime-local" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPostponeRow(null)}>
              Cancel
            </Button>
            <Button onClick={confirmPostpone}>Postpone</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Block time (unexpected) */}
      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Block time</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>
                Hall
                <RequiredMark />
              </Label>
              <Select options={halls.map((h) => ({ value: h.id, label: h.name }))} placeholder="Choose a hall" value={blockHallId} onValueChange={setBlockHallId} />
            </div>
            <div className="space-y-1.5">
              <Label>
                Date
                <RequiredMark />
              </Label>
              <Input type="date" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>
                  Start Time
                  <RequiredMark />
                </Label>
                <Input type="time" value={blockStartTime} onChange={(e) => setBlockStartTime(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>
                  End Time
                  <RequiredMark />
                </Label>
                <Input type="time" value={blockEndTime} onChange={(e) => setBlockEndTime(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>
                Reason
                <RequiredMark />
              </Label>
              <Input value={blockPurpose} onChange={(e) => setBlockPurpose(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBlockOpen(false)}>
              Cancel
            </Button>
            <Button onClick={createBlock}>Block</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
