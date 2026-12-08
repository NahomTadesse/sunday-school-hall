'use client';

import { useEffect, useState } from 'react';
import Cookies from 'js-cookie';
import { API_BASE } from '@/lib/api';

export interface FacilityOption {
  value: string; // code stored on halls and schedules
  label: string;
}

/** Used only if the settings request fails, so forms keep working. */
const FALLBACK: FacilityOption[] = [
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'tv', label: 'TV' },
  { value: 'projector', label: 'Projector' },
  { value: 'ac', label: 'Air conditioning' },
  { value: 'generator', label: 'Generator' },
  { value: 'sound_system', label: 'Sound system' },
];

/**
 * The facility list administrators manage in Settings. `current` keeps values that are already on the record
 * (for example an older "Tv") visible and selected, so editing never silently drops them.
 */
export function useFacilities(current: string[] = []): FacilityOption[] {
  const [options, setOptions] = useState<FacilityOption[]>(FALLBACK);

  useEffect(() => {
    const raw = Cookies.get('userData');
    const token = raw ? JSON.parse(raw)?.access_token : null;
    fetch(`${API_BASE}/settings/facilities`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (Array.isArray(res?.data) && res.data.length) {
          setOptions(res.data.map((f: { code: string; name: string }) => ({ value: f.code, label: f.name })));
        }
      })
      .catch(() => {});
  }, []);

  const known = new Set(options.map((o) => o.value));
  const extra = current.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v }));
  return [...options, ...extra];
}
