
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Cookies from 'js-cookie';
import { toast } from 'sonner';
import { CalendarClock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, type SelectOption } from '@/components/ui/select';
import { FacilitiesPicker } from '@/components/shared/FacilitiesPicker';
import { handleUnauthorized } from '@/lib/api';
import { RequiredMark } from '@/components/shared/RequiredMark';
import { useFacilities } from '@/lib/useFacilities';
import { toApiTime, type ScheduleRequestPayload } from '@/lib/schedule';

const API_BASE = 'https://hall-api.hohitebirhan.com/api/v1';

interface Hall {
  id: string;
  name: string;
}

const RECURRENCE_OPTIONS: SelectOption[] = [
  { value: 'NONE', label: 'Does not repeat' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
];


export default function ScheduleCreatePage() {
  const [halls, setHalls] = useState<Hall[]>([]);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [purpose, setPurpose] = useState('');
  const [requirements, setRequirements] = useState<string[]>([]);
  const [hallId, setHallId] = useState('');
  const [loading, setLoading] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState('NONE');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const isRecurring = recurrenceType !== 'NONE';
  const REQUIREMENT_OPTIONS = useFacilities(requirements); // managed in Settings > Facilities

  useEffect(() => {
    const fetchHalls = async () => {
      const userDataString = Cookies.get('userData');
      const userData = userDataString ? JSON.parse(userDataString) : null;
      try {
        const response = await fetch(`${API_BASE}/hall`, {
          headers: { Authorization: `Bearer ${userData?.access_token}` },
        });
        if (response.status === 401 || response.status === 403) {
          handleUnauthorized();
          return;
        }
        const data = await response.json();
        setHalls(data);
      } catch (error) {
        console.error('Error fetching halls:', error);
      }
    };
    fetchHalls();
  }, []);

  const hallOptions: SelectOption[] = halls.map((h) => ({ value: h.id, label: h.name }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!startDate || !startTime || !endTime || !purpose || !hallId) {
      toast.error('Please fill in all required fields.');
      return;
    }
    // An end time earlier than the start time means the event ends after midnight (next day); that is allowed.
    if (isRecurring && recurrenceEndDate && recurrenceEndDate < startDate) {
      toast.error('"Repeat until" must not be before the start date.');
      return;
    }

    const userDataString = Cookies.get('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;

    // Date and time are sent separately: startDate = "YYYY-MM-DD", startTime/endTime = "HH:mm:ss".
    // There is no end date: every occurrence happens on its own date between start time and end time.
    // Weekly repeats use the weekday of the start date; "Repeat until" empty = repeats endlessly.
    const base: ScheduleRequestPayload = {
      startDate,
      startTime: toApiTime(startTime),
      endTime: toApiTime(endTime),
      purpose,
      requirements,
      hallId,
    };

    setLoading(true);
    try {
      // One-time schedule -> POST /scheduler/bulk (array with one item; there is no plain POST /scheduler any more)
      // Recurring schedule -> POST /scheduler/recurring (single object)
      const response = await fetch(`${API_BASE}/scheduler/${isRecurring ? 'recurring' : 'bulk'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userData?.access_token}` },
        body: JSON.stringify(
          isRecurring
            ? {
                ...base,
                recurrenceType,
                ...(recurrenceEndDate ? { recurrenceEndDate } : { ongoing: true }),
              }
            : [{ ...base, recurrenceType: 'NONE' }]
        ),
      });

      if (response.status === 401 || response.status === 403) {
        handleUnauthorized();
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.success !== false) {
        toast.success(data?.message || 'Schedule created.');
        setStartDate('');
        setStartTime('');
        setEndTime('');
        setPurpose('');
        setRequirements([]);
        setHallId('');
        setRecurrenceType('NONE');
        setRecurrenceEndDate('');
      } else {
        toast.error(data?.message || 'Failed to create schedule.');
      }
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="mx-auto max-w-3xl animate-fade-in-up">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-primary" />
          Create Schedule
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="startDate">
                {isRecurring ? 'Start Date' : 'Date'}
                <RequiredMark />
              </Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="hidden sm:block" />
            <div className="space-y-1.5">
              <Label htmlFor="startTime">
                Start Time
                <RequiredMark />
              </Label>
              <Input
                id="startTime"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endTime">
                End Time
                <RequiredMark />
              </Label>
              <Input
                id="endTime"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="purpose">
              Purpose
              <RequiredMark />
            </Label>
            <Input
              id="purpose"
              placeholder="Enter the purpose of the booking"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>Requirements</Label>
            <FacilitiesPicker options={REQUIREMENT_OPTIONS} value={requirements} onChange={setRequirements} />
          </div>

          <div className="max-w-xs space-y-1.5">
            <Label>
              Select Hall
              <RequiredMark />
            </Label>
            <Select options={hallOptions} placeholder="Choose a hall" value={hallId} onValueChange={setHallId} required />
          </div>

          <div className="space-y-4 rounded-lg border border-border/60 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Repeat</Label>
                <Select options={RECURRENCE_OPTIONS} value={recurrenceType} onValueChange={setRecurrenceType} />
              </div>
              {isRecurring && (
                <div className="space-y-1.5">
                  <Label htmlFor="recurrenceEndDate">
                    Repeat until <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="recurrenceEndDate"
                    type="date"
                    min={startDate || undefined}
                    value={recurrenceEndDate}
                    onChange={(e) => setRecurrenceEndDate(e.target.value)}
                  />
                </div>
              )}
            </div>
            {isRecurring && (
              <p className="text-xs text-muted-foreground">
                {recurrenceEndDate
                  ? `Repeats ${recurrenceType.toLowerCase()} until ${recurrenceEndDate}.`
                  : 'Leave "Repeat until" empty to repeat endlessly. You can end or change it later.'}
                {recurrenceType === 'WEEKLY' && startDate ? ' Repeats on the same weekday as the start date.' : ''}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <Link href="/scheduleBulk" className="text-sm font-medium text-primary hover:underline">
              Upload many schedules from Excel
            </Link>
            <Button type="submit" loading={loading}>
              Create Schedule
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}