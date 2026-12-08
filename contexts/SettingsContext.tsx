'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Cookies from 'js-cookie';
import { API_BASE } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

export interface OrgSettings {
  organizationName: string;
  contactPhone: string;
  contactEmail: string;
  currency: string;
  openingHour: number;
  closingHour: number;
  defaultCalendar: 'gregorian' | 'ethiopian';
}

export interface MyProfile {
  firstname: string;
  lastname: string;
  email: string;
  phoneNumber: string;
  language?: string | null;
  role?: string | null;
}

const DEFAULTS: OrgSettings = {
  organizationName: 'Hohite Birhan Hall',
  contactPhone: '',
  contactEmail: '',
  currency: 'ETB',
  openingHour: 6,
  closingHour: 24,
  defaultCalendar: 'gregorian',
};

interface Ctx {
  settings: OrgSettings;
  profile: MyProfile | null;
  isAdmin: boolean;
  /** Object URL of the profile picture, or null when the user has none. */
  avatarUrl: string | null;
  /** Object URL of the organisation logo, or null to use the built-in mark. */
  logoUrl: string | null;
  reloadLogo: () => void;
  reload: () => void;
  reloadAvatar: () => void;
}

const SettingsContext = createContext<Ctx>({ settings: DEFAULTS, profile: null, isAdmin: false, avatarUrl: null, logoUrl: null, reloadLogo: () => {}, reload: () => {}, reloadAvatar: () => {} });

function authHeader(): Record<string, string> {
  const raw = Cookies.get('userData');
  const token = raw ? JSON.parse(raw)?.access_token : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Organisation settings and the signed-in user's profile, loaded once after sign-in. Failures fall back to defaults. */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [settings, setSettings] = useState<OrgSettings>(DEFAULTS);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const lastUrl = useRef<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const lastLogo = useRef<string | null>(null);

  // The logo is public, so the login page shows it too. Also becomes the browser tab icon.
  const reloadLogo = useCallback(() => {
    fetch(`${API_BASE}/public/logo`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (lastLogo.current) URL.revokeObjectURL(lastLogo.current);
        lastLogo.current = blob ? URL.createObjectURL(blob) : null;
        setLogoUrl(lastLogo.current);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    reloadLogo();
  }, [reloadLogo]);

  useEffect(() => {
    const href = logoUrl || '/favicon.svg';
    for (const rel of ['icon', 'apple-touch-icon']) {
      document.querySelectorAll(`link[rel="${rel}"]`).forEach((n) => n.remove());
      const link = document.createElement('link');
      link.rel = rel;
      link.href = href;
      document.head.appendChild(link);
    }
  }, [logoUrl]);

  // The picture needs the sign-in token, so it is fetched as a blob and shown through an object URL.
  const reloadAvatar = useCallback(() => {
    fetch(`${API_BASE}/profile/avatar`, { headers: authHeader() })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
        lastUrl.current = blob ? URL.createObjectURL(blob) : null;
        setAvatarUrl(lastUrl.current);
      })
      .catch(() => {});
  }, []);

  const reload = useCallback(() => {
    fetch(`${API_BASE}/settings`, { headers: authHeader() })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const d = res?.data;
        if (!d) return;
        setSettings({
          organizationName: d.organizationName || DEFAULTS.organizationName,
          contactPhone: d.contactPhone ?? '',
          contactEmail: d.contactEmail ?? '',
          currency: d.currency || DEFAULTS.currency,
          openingHour: Number(d.openingHour ?? DEFAULTS.openingHour),
          closingHour: Number(d.closingHour ?? DEFAULTS.closingHour),
          defaultCalendar: d.defaultCalendar === 'ethiopian' ? 'ethiopian' : 'gregorian',
        });
        // first visit in this browser: start in the organisation's calendar
        try {
          if (localStorage.getItem('calendarSystem') === null) {
            localStorage.setItem('calendarSystem', d.defaultCalendar === 'ethiopian' ? 'ethiopian' : 'gregorian');
            window.dispatchEvent(new Event('calendar-system-change'));
          }
        } catch {}
      })
      .catch(() => {});
    fetch(`${API_BASE}/profile`, { headers: authHeader() })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => res?.data && setProfile(res.data))
      .catch(() => {});
    reloadAvatar();
  }, [reloadAvatar]);

  useEffect(() => {
    if (isAuthenticated) reload();
  }, [isAuthenticated, reload]);

  const value = useMemo(() => ({ settings, profile, isAdmin: profile?.role === 'ADMIN', avatarUrl, logoUrl, reloadLogo, reload, reloadAvatar }), [settings, profile, avatarUrl, logoUrl, reloadLogo, reload, reloadAvatar]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
