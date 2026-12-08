'use client';

import { useCallback, useEffect, useState } from 'react';

export type CalendarSystem = 'gregorian' | 'ethiopian';

const KEY = 'calendarSystem';
const EVENT = 'calendar-system-change';

/** Gregorian or Ethiopian calendar, remembered in the browser and shared by every calendar and report on the page. */
export function useCalendarSystem(): [CalendarSystem, (s: CalendarSystem) => void] {
  const [system, setSystemState] = useState<CalendarSystem>('gregorian');

  useEffect(() => {
    const read = () => {
      try {
        setSystemState(localStorage.getItem(KEY) === 'ethiopian' ? 'ethiopian' : 'gregorian');
      } catch {}
    };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  const setSystem = useCallback((s: CalendarSystem) => {
    try {
      localStorage.setItem(KEY, s);
    } catch {}
    setSystemState(s);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [system, setSystem];
}
