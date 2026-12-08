'use client';

import { useEffect, useMemo, useState } from 'react';
import Cookies from 'js-cookie';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { CalendarPlus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, type SelectOption } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { handleUnauthorized } from '@/lib/api';
import { RequiredMark } from '@/components/shared/RequiredMark';
import { CalendarLegend, MonthCalendar, type CalendarEvent } from '@/components/shared/MonthCalendar';
import { fetchCalendarEvents } from '@/lib/events';
import { formatEthiopian } from '@/lib/ethiopian';

const API_BASE = 'https://hall-api.hohitebirhan.com/api/v1';
const phoneNumberRegex = /^(?:\+251|\b251)\d{9}|\b(?:09|07)\d{8}\b(?![-.,])[^-.,]*$/;
const nameRegex = /^[A-Za-z\s]+$/;

interface Hall {
  id: string;
  name: string;
  terms: { id: string; termsText: string }[];
}

interface DayOption {
  value: string;
  label: string;
  basePrice: number;
  memberPrice: number;
}

/** "2026-12-08T09:00" (datetime-local) -> "2026-12-08T09:00:00": the wall-clock time the user typed, no timezone shift. */
const toLocalIso = (v: string) => (v.length === 16 ? `${v}:00` : v);

export default function BookVenuePage() {
  const [fullName, setFullName] = useState('');
  const [fullNameError, setFullNameError] = useState('');
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [alternativePhoneNumber, setAlternativePhoneNumber] = useState('');
  const [altPhoneError, setAltPhoneError] = useState('');
  const [email, setEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [isMember, setIsMember] = useState(false);
  const [hallId, setHallId] = useState('');
  const [halls, setHalls] = useState<Hall[]>([]);
  const [daysOfWeek, setDaysOfWeek] = useState<DayOption[]>([]);
  const [promoCodes, setPromoCodes] = useState<SelectOption[]>([]);
  const [selectedPromoCode, setSelectedPromoCode] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [selectedTerms, setSelectedTerms] = useState<{ id: string; termsText: string }[]>([]);
  const [purpose, setPurpose] = useState('');
  const [eventName, setEventName] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalOpened, setModalOpened] = useState(false);
  const [dateError, setDateError] = useState('');
  const [endDateError, setEndDateError] = useState('');

  // The day of the week is taken from the start date: the user can no longer pick a day that does not match the date.
  const selectedDay: DayOption | null = useMemo(() => {
    if (!selectedDate) return null;
    const weekday = dayjs(selectedDate).format('dddd').toLowerCase();
    return daysOfWeek.find((d) => String(d.label).toLowerCase() === weekday) ?? null;
  }, [selectedDate, daysOfWeek]);
  const price = selectedDay ? String(isMember ? selectedDay.memberPrice : selectedDay.basePrice) : '';
  const hasTerms = selectedTerms.length > 0;

  const validatePhone = (phone: string) => !phone || phoneNumberRegex.test(phone);
  const validateFullName = (name: string) => !name || nameRegex.test(name);
  const isFutureDate = (date: string) => !date || dayjs(date).isSame(dayjs().startOf('day'), 'day') || dayjs(date).isAfter(dayjs().startOf('day'));

  useEffect(() => {
    const userDataString = Cookies.get('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;
    if (!userData?.access_token) return;

    const headers = { Authorization: `Bearer ${userData.access_token}` };

    const fetchHalls = async () => {
      try {
        const response = await fetch(`${API_BASE}/hall`, { headers });
        if (response.status === 401 || response.status === 403) {
          handleUnauthorized();
          return;
        }
        setHalls(await response.json());
      } catch {}
    };

    const fetchDaysOfWeek = async () => {
      try {
        const response = await fetch(`${API_BASE}/payment`, { headers });
        if (response.status === 401 || response.status === 403) return;
        const result = await response.json();
        if (result.success) {
          setDaysOfWeek(
            result.data.map((item: any) => ({
              value: item.id,
              label: item.dayOfWeek,
              basePrice: item.basePrice,
              memberPrice: item.memberPrice,
            }))
          );
        }
      } catch {}
    };

    const fetchPromoCodes = async () => {
      try {
        const response = await fetch(`${API_BASE}/code`, { headers });
        if (response.status === 401 || response.status === 403) return;
        const result = await response.json();
        if (result.success) {
          setPromoCodes(result.data.map((code: any) => ({ value: code.code, label: code.code })));
        }
      } catch {}
    };

    fetchCalendarEvents().then(setCalendarEvents).catch(() => {});
    fetchHalls();
    fetchDaysOfWeek();
    fetchPromoCodes();
  }, []);

  const handleHallChange = (value: string) => {
    const selectedHall = halls.find((hall) => hall.id === value);
    if (selectedHall) {
      setHallId(value);
      setSelectedTerms(selectedHall.terms || []);
      setTermsAccepted(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName || !phoneNumber || !email || !hallId || !selectedDate || !endDate || !purpose || !eventName) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (hasTerms && !termsAccepted) {
      toast.error('Please accept the terms and conditions.');
      return;
    }
    if (!selectedDay) {
      toast.error('No price is set for the weekday of the selected date. Please contact the administrator.');
      return;
    }
    if (!validateFullName(fullName)) {
      toast.error('Full name should only contain letters and spaces');
      return;
    }
    if (!validatePhone(phoneNumber)) {
      toast.error('Please enter a valid Ethiopian phone number');
      return;
    }
    if (alternativePhoneNumber && !validatePhone(alternativePhoneNumber)) {
      toast.error('Please enter a valid alternative phone number');
      return;
    }
    if (!isFutureDate(selectedDate)) {
      toast.error('Start date must be today or a future date');
      return;
    }
    if (dayjs(endDate).isBefore(dayjs(selectedDate))) {
      toast.error('End date must be on or after start date');
      return;
    }

    const userDataString = Cookies.get('userData');
    const userData = userDataString ? JSON.parse(userDataString) : null;

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/book/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userData?.access_token}` },
        body: JSON.stringify({
          hallId,
          startDateTime: toLocalIso(selectedDate),
          endDateTime: toLocalIso(endDate),
          customerName: fullName,
          email,
          phone: phoneNumber,
          alternativePhoneNumber,
          specialRequests,
          termsAccepted,
          member: isMember,
          promoCode: isMember ? selectedPromoCode : '',
          userId: userData?.userId,
          purpose,
          eventName,
        }),
      });

      if (response.status === 401 || response.status === 403) {
        handleUnauthorized();
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.success !== false) {
        toast.success(data?.message || 'Booking created successfully.');
        setFullName('');
        setSelectedDate('');
        setEndDate('');
        setPhoneNumber('');
        setAlternativePhoneNumber('');
        setEmail('');
        setSpecialRequests('');
        setIsMember(false);
        setHallId('');
        setSelectedPromoCode('');
        setTermsAccepted(false);
        setPurpose('');
        setEventName('');
      } else {
        toast.error(`Error: ${data?.message}`);
      }
    } catch {
      toast.error('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const selectedHallName = halls.find((h) => h.id === hallId)?.name;
  const hallEvents = useMemo(
    () => (selectedHallName ? calendarEvents.filter((e) => e.subtitle === selectedHallName) : calendarEvents),
    [calendarEvents, selectedHallName]
  );
  const clash = useMemo(() => {
    if (!selectedDate || !endDate) return null;
    const start = new Date(selectedDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) return null;
    return hallEvents.find((e) => e.start < end && e.end > start) ?? null;
  }, [hallEvents, selectedDate, endDate]);

  const hallOptions: SelectOption[] = halls.map((h) => ({ value: h.id, label: h.name }));

  return (
    <>
      <Card className="mx-auto max-w-4xl animate-fade-in-up">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-primary" />
            Book Venue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name<RequiredMark /></Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setFullNameError(!validateFullName(e.target.value) ? 'Letters and spaces only' : '');
                  }}
                  required
                />
                {fullNameError && <p className="text-xs text-destructive">{fullNameError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Select Hall<RequiredMark /></Label>
                <Select options={hallOptions} placeholder="Choose a hall" value={hallId} onValueChange={handleHallChange} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="phoneNumber">Phone Number<RequiredMark /></Label>
                <Input
                  id="phoneNumber"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setPhoneError(!validatePhone(e.target.value) ? 'Enter a valid Ethiopian phone number' : '');
                  }}
                  required
                />
                {phoneError && <p className="text-xs text-destructive">{phoneError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="altPhone">Alternative Phone Number</Label>
                <Input
                  id="altPhone"
                  value={alternativePhoneNumber}
                  onChange={(e) => {
                    setAlternativePhoneNumber(e.target.value);
                    setAltPhoneError(!validatePhone(e.target.value) ? 'Enter a valid phone number' : '');
                  }}
                />
                {altPhoneError && <p className="text-xs text-destructive">{altPhoneError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email<RequiredMark /></Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="specialRequests">Special Requests</Label>
                <Input id="specialRequests" value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="price">Price{selectedDay ? ` (${dayjs(selectedDate).format('dddd')})` : ''}</Label>
                <Input id="price" disabled value={price} placeholder="Pick a start date to see the price" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="purpose">Purpose of Booking<RequiredMark /></Label>
                <Input id="purpose" placeholder="e.g., Wedding, Conference" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="eventName">Event Name<RequiredMark /></Label>
                <Input id="eventName" value={eventName} onChange={(e) => setEventName(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="startDate">Start Date & Time<RequiredMark /></Label>
                <Input
                  id="startDate"
                  type="datetime-local"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setDateError(!isFutureDate(e.target.value) ? 'Start date must be today or later' : '');
                  }}
                  required
                />
                {selectedDate && !isNaN(new Date(selectedDate).getTime()) && (
                  <p className="text-xs text-muted-foreground">Ethiopian date: {formatEthiopian(new Date(selectedDate))}</p>
                )}
                {dateError && <p className="text-xs text-destructive">{dateError}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="endDate">End Date & Time<RequiredMark /></Label>
                <Input
                  id="endDate"
                  type="datetime-local"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setEndDateError(
                      e.target.value && selectedDate && dayjs(e.target.value).isBefore(dayjs(selectedDate))
                        ? 'End date must be on or after start date'
                        : ''
                    );
                  }}
                  required
                />
                {endDate && !isNaN(new Date(endDate).getTime()) && (
                  <p className="text-xs text-muted-foreground">Ethiopian date: {formatEthiopian(new Date(endDate))}</p>
                )}
                {endDateError && <p className="text-xs text-destructive">{endDateError}</p>}
              </div>
            </div>

            {clash && (
              <p className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
                This time overlaps an existing {clash.type === 'BOOKING' ? 'booking' : 'schedule'} (
                {clash.start.toLocaleString()} – {clash.end.toLocaleString()}). Please check the calendar below and choose a free time.
              </p>
            )}

            {hallId && (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={termsAccepted}
                  disabled={!hasTerms}
                  onCheckedChange={(checked) => setTermsAccepted(!!checked)}
                />
                <span>
                  {hasTerms ? (
                    <>
                      I have read and accept the{' '}
                      <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => setModalOpened(true)}>
                        terms and conditions
                      </button>
                      <RequiredMark />
                    </>
                  ) : (
                    <span className="text-muted-foreground">No terms and conditions are set for this hall.</span>
                  )}
                </span>
              </label>
            )}

            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={isMember}
                onCheckedChange={(checked) => {
                  const isChecked = !!checked;
                  setIsMember(isChecked);
                }}
              />
              I&apos;m a member
            </label>

            {isMember && (
              <div className="max-w-xs space-y-1.5">
                <Label>Select Promo Code</Label>
                <Select options={promoCodes} placeholder="Choose a promo code" value={selectedPromoCode} onValueChange={setSelectedPromoCode} />
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={loading}>
                Book
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="mx-auto mt-6 max-w-4xl animate-fade-in-up">
        <CardHeader>
          <CardTitle className="text-base">
            Availability{selectedHallName ? ` – ${selectedHallName}` : ' – all halls'}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Check the calendar before choosing a date. Accepted and pending bookings and schedules are shown.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <CalendarLegend />
          <MonthCalendar events={hallEvents} />
        </CardContent>
      </Card>

      <Dialog open={modalOpened} onOpenChange={setModalOpened}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Terms and Conditions</DialogTitle>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto text-sm text-muted-foreground">
            {selectedTerms.length > 0 ? (
              selectedTerms.map((term) => <p key={term.id}>{term.termsText}</p>)
            ) : (
              <p>No terms available for the selected hall.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpened(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                setTermsAccepted(true);
                setModalOpened(false);
              }}
            >
              Accept
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
