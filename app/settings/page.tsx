'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Cookies from 'js-cookie';
import { HallMark } from '@/components/shared/HallMark';
import { toast } from 'sonner';
import { Building2, Camera, Check, KeyRound, Pencil, Plus, Sliders, Trash2, User, Wrench, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CalendarSystemToggle } from '@/components/shared/CalendarSystemToggle';
import { useLanguage, type Locale } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useSettings } from '@/contexts/SettingsContext';
import { API_BASE, handleUnauthorized } from '@/lib/api';
import { getTextSize, setTextSize, type TextSize } from '@/lib/preferences';
import { cn } from '@/lib/utils';

/** Calls the API. A 403 on a settings write means "not an administrator", it must not sign the user out. */
async function api(path: string, method = 'GET', body?: unknown): Promise<{ ok: boolean; message: string; data: any }> {
  const raw = Cookies.get('userData');
  const token = raw ? JSON.parse(raw)?.access_token : null;
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return { ok: false, message: '', data: null };
    }
    if (res.status === 403) return { ok: false, message: 'Only administrators can change this.', data: null };
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok && json?.success !== false, message: json?.message ?? '', data: json?.data };
  } catch {
    return { ok: false, message: 'Network error. Please try again.', data: null };
  }
}

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-lg border bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-md">
        <p className="font-medium">{title}</p>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- Profile */
/** Centre-crops to a square and shrinks to 256px JPEG, so uploads stay around 20 KB whatever the camera produced. */
async function toAvatarBlob(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/jpeg', 0.88));
}

function ProfileTab() {
  const { profile, reload, avatarUrl, reloadAvatar } = useSettings();
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file (JPG, PNG or WebP).');
    setPhotoBusy(true);
    try {
      const blob = await toAvatarBlob(file);
      const form = new FormData();
      form.append('file', blob, 'avatar.jpg');
      const raw = Cookies.get('userData');
      const token = raw ? JSON.parse(raw)?.access_token : null;
      const res = await fetch(`${API_BASE}/profile/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        toast.success(json?.message || 'Profile picture saved.');
        reloadAvatar();
      } else toast.error(json?.message || 'Could not save the picture.');
    } catch {
      toast.error('That image could not be read. Try another one.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    const r = await api('/profile/avatar', 'DELETE');
    setPhotoBusy(false);
    if (r.ok) {
      toast.success(r.message || 'Profile picture removed.');
      reloadAvatar();
    } else toast.error(r.message || 'Could not remove the picture.');
  };
  const { setLocale } = useLanguage();
  const [firstname, setFirstname] = useState('');
  const [lastname, setLastname] = useState('');
  const [phone, setPhone] = useState('');
  const [language, setLanguage] = useState('en');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFirstname(profile.firstname ?? '');
    setLastname(profile.lastname ?? '');
    setPhone(profile.phoneNumber ?? '');
    setLanguage(profile.language === 'am' ? 'am' : 'en');
  }, [profile]);

  const initials = `${firstname.charAt(0)}${lastname.charAt(0)}`.toUpperCase() || (profile?.email ?? 'AD').slice(0, 2).toUpperCase();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstname.trim()) return toast.error('Enter your first name.');
    setSaving(true);
    const r = await api('/profile', 'PUT', { firstname, lastname, phoneNumber: phone, language });
    setSaving(false);
    if (r.ok) {
      toast.success(r.message || 'Profile saved.');
      setLocale(language as Locale);
      reload();
    } else toast.error(r.message || 'Could not save the profile.');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your profile</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-5">
          <div className="flex items-center gap-4">
            <span className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-2xl font-semibold text-primary-foreground">
              {avatarUrl ? <img src={avatarUrl} alt="Your profile picture" className="h-full w-full object-cover" /> : <span aria-hidden>{initials}</span>}
            </span>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onPick} aria-label="Choose a profile picture" />
                <Button type="button" size="sm" variant="outline" className="gap-1.5" loading={photoBusy} onClick={() => fileInput.current?.click()}>
                  <Camera className="h-4 w-4" />
                  {avatarUrl ? 'Change picture' : 'Upload picture'}
                </Button>
                {avatarUrl && (
                  <Button type="button" size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10" disabled={photoBusy} onClick={removePhoto}>
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">JPG, PNG or WebP. It is cropped to a square.</p>
            </div>
          </div>

          <div>
              <p className="font-medium">{[firstname, lastname].filter(Boolean).join(' ') || '—'}</p>
              <p className="text-sm text-muted-foreground">{profile?.email}</p>
              {profile?.role && <Badge variant="secondary" className="mt-1">{profile.role.replace(/_/g, ' ')}</Badge>}
            </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pf-first">First name</Label>
              <Input id="pf-first" value={firstname} onChange={(e) => setFirstname(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-last">Last name</Label>
              <Input id="pf-last" value={lastname} onChange={(e) => setLastname(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-email">Email</Label>
              <Input id="pf-email" value={profile?.email ?? ''} disabled />
              <p className="text-xs text-muted-foreground">Your email is your sign-in name and can&apos;t be changed here.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-phone">Phone number</Label>
              <Input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09…" />
            </div>
            <div className="space-y-1.5">
              <Label>Language</Label>
              <Select options={[{ value: 'en', label: 'English' }, { value: 'am', label: 'አማርኛ' }]} value={language} onValueChange={setLanguage} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/changePass" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <KeyRound className="h-4 w-4" />
              Change password
            </Link>
            <Button type="submit" loading={saving}>
              Save profile
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Preferences (this browser) */
function PreferencesTab() {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLanguage();
  const [size, setSize] = useState<TextSize>('default');
  useEffect(() => setSize(getTextSize()), []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Display preferences</CardTitle>
        <p className="text-sm text-muted-foreground">Saved in this browser only.</p>
      </CardHeader>
      <CardContent>
        <Row title="Theme" hint="Dark is easier on the eyes in a dim office.">
          <Segmented label="Theme" value={theme} onChange={setTheme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Row>
        <Row title="Language" hint="Menus and labels.">
          <Segmented label="Language" value={locale} onChange={(v) => setLocale(v as Locale)} options={[{ value: 'en', label: 'English' }, { value: 'am', label: 'አማርኛ' }]} />
        </Row>
        <Row title="Calendar" hint="Used by every calendar, date hint and report period.">
          <CalendarSystemToggle />
        </Row>
        <Row title="Text size" hint="Makes everything larger, including tables and forms.">
          <Segmented
            label="Text size"
            value={size}
            onChange={(v) => {
              setSize(v);
              setTextSize(v);
            }}
            options={[{ value: 'default', label: 'Standard' }, { value: 'large', label: 'Large' }, { value: 'xlarge', label: 'Extra large' }]}
          />
        </Row>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Organization */
function OrganizationTab() {
  const { settings, isAdmin, reload, logoUrl, reloadLogo } = useSettings();
  const [logoBusy, setLogoBusy] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file (PNG, JPG, WebP or SVG).');
    setLogoBusy(true);
    try {
      let upload: Blob = file;
      let name = file.name;
      if (file.type !== 'image/svg+xml') {
        // keep it light: fit inside 512px, PNG so transparency survives
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
        upload = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
        name = 'logo.png';
      }
      const form = new FormData();
      form.append('file', upload, name);
      const raw = Cookies.get('userData');
      const token = raw ? JSON.parse(raw)?.access_token : null;
      const res = await fetch(`${API_BASE}/settings/logo`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        toast.success(json?.message || 'Logo saved.');
        reloadLogo();
      } else toast.error(res.status === 403 ? 'Only administrators can change the logo.' : json?.message || 'Could not save the logo.');
    } catch {
      toast.error('That image could not be read. Try another one.');
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    setLogoBusy(true);
    const r = await api('/settings/logo', 'DELETE');
    setLogoBusy(false);
    if (r.ok) {
      toast.success(r.message || 'Logo removed.');
      reloadLogo();
    } else toast.error(r.message || 'Could not remove the logo.');
  };

  const [form, setForm] = useState({ ...settings, openingHour: String(settings.openingHour), closingHour: String(settings.closingHour) });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({ ...settings, openingHour: String(settings.openingHour), closingHour: String(settings.closingHour) });
  }, [settings]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const hours = Array.from({ length: 25 }, (_, h) => ({ value: String(h), label: `${String(h % 24).padStart(2, '0')}:00` }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const r = await api('/settings', 'PUT', form);
    setSaving(false);
    if (r.ok) {
      toast.success(r.message || 'Settings saved.');
      reload();
    } else toast.error(r.message || 'Could not save the settings.');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organization</CardTitle>
        <p className="text-sm text-muted-foreground">
          {isAdmin ? 'These settings apply to everyone who uses the app.' : 'Only administrators can change these settings.'}
        </p>
      </CardHeader>
      <CardContent>
        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border p-4">
          <HallMark className="h-16 w-16" />
          <div className="space-y-2">
            <p className="text-sm font-medium">Logo</p>
            <p className="text-xs text-muted-foreground">Used in the sidebar, on the sign-in page and as the browser tab icon. A square PNG or SVG works best.</p>
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={onLogo} aria-label="Choose a logo" />
                <Button type="button" size="sm" variant="outline" className="gap-1.5" loading={logoBusy} onClick={() => logoInput.current?.click()}>
                  <Camera className="h-4 w-4" />
                  {logoUrl ? 'Change logo' : 'Upload logo'}
                </Button>
                {logoUrl && (
                  <Button type="button" size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10" disabled={logoBusy} onClick={removeLogo}>
                    Use default
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        <form onSubmit={save} className="space-y-5">
          <fieldset disabled={!isAdmin} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="og-name">Organization name</Label>
              <Input id="og-name" value={form.organizationName} onChange={set('organizationName')} maxLength={80} />
              <p className="text-xs text-muted-foreground">Shown in the sidebar.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="og-phone">Contact phone</Label>
              <Input id="og-phone" value={form.contactPhone} onChange={set('contactPhone')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="og-email">Contact email</Label>
              <Input id="og-email" type="email" value={form.contactEmail} onChange={set('contactEmail')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="og-cur">Currency</Label>
              <Input id="og-cur" value={form.currency} onChange={set('currency')} maxLength={8} />
              <p className="text-xs text-muted-foreground">Shown next to amounts in reports, for example ETB.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Default calendar</Label>
              <Select
                options={[{ value: 'gregorian', label: 'Gregorian' }, { value: 'ethiopian', label: 'Ethiopian' }]}
                value={form.defaultCalendar}
                onValueChange={(v) => setForm((f) => ({ ...f, defaultCalendar: v as 'gregorian' | 'ethiopian' }))}
              />
              <p className="text-xs text-muted-foreground">What new users see first. Each person can switch.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Opening time</Label>
              <Select options={hours.slice(0, 24)} value={form.openingHour} onValueChange={(v) => setForm((f) => ({ ...f, openingHour: v }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Closing time</Label>
              <Select options={hours.slice(1)} value={form.closingHour} onValueChange={(v) => setForm((f) => ({ ...f, closingHour: v }))} />
              <p className="text-xs text-muted-foreground sm:col-span-2">The opening and closing times set the range of the &quot;Halls today&quot; view.</p>
            </div>
          </fieldset>
          {isAdmin && (
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                Save settings
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

/* ---------------------------------------------------------------- Facilities */
interface Facility {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

function FacilitiesTab() {
  const { isAdmin } = useSettings();
  const [items, setItems] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [removing, setRemoving] = useState<Facility | null>(null);

  const load = async () => {
    const r = await api('/settings/facilities?includeInactive=true');
    if (r.ok && Array.isArray(r.data)) setItems(r.data);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const run = async (p: Promise<{ ok: boolean; message: string }>, ok: string) => {
    const r = await p;
    if (r.ok) {
      toast.success(r.message || ok);
      load();
    } else toast.error(r.message || 'That did not work.');
    return r.ok;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run(api('/settings/facilities', 'POST', { name: newName }), 'Facility added.')) setNewName('');
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Facilities</CardTitle>
          <p className="text-sm text-muted-foreground">
            The list people pick from when they create a hall or a schedule. Hide a facility to stop offering it without removing it from halls that already have it.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {isAdmin && (
            <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New facility, for example Microphone" maxLength={80} aria-label="New facility name" />
              <Button type="submit" className="gap-1.5" disabled={!newName.trim()}>
                <Plus className="h-4 w-4" />
                Add facility
              </Button>
            </form>
          )}

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No facilities yet. Add the first one above.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {items.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    {editId === f.id ? (
                      <form
                        className="flex gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (await run(api(`/settings/facilities/${f.id}`, 'PUT', { name: editName }), 'Facility renamed.')) setEditId(null);
                        }}
                      >
                        <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus maxLength={80} aria-label="Facility name" />
                        <Button type="submit" size="icon" aria-label="Save name">
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="icon" variant="outline" aria-label="Cancel" onClick={() => setEditId(null)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </form>
                    ) : (
                      <>
                        <p className={cn('font-medium', !f.active && 'text-muted-foreground line-through')}>{f.name}</p>
                        <p className="text-xs text-muted-foreground">Code: {f.code}</p>
                      </>
                    )}
                  </div>
                  {isAdmin && editId !== f.id && (
                    <div className="flex items-center gap-1.5">
                      <label className="me-2 flex items-center gap-2 text-sm">
                        <Checkbox checked={f.active} onCheckedChange={(v) => run(api(`/settings/facilities/${f.id}`, 'PUT', { active: !!v }), 'Updated.')} />
                        Offered
                      </label>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Rename ${f.name}`}
                        onClick={() => {
                          setEditId(f.id);
                          setEditName(f.name);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" aria-label={`Remove ${f.name}`} className="text-destructive hover:bg-destructive/10" onClick={() => setRemoving(f)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!isAdmin && <p className="text-sm text-muted-foreground">Only administrators can change the facilities.</p>}
        </CardContent>
      </Card>

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {removing?.name}?</DialogTitle>
            <DialogDescription>It disappears from the lists. Halls that already have it keep it. To hide it without removing, untick &quot;Offered&quot; instead.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (removing) await run(api(`/settings/facilities/${removing.id}`, 'DELETE'), 'Facility removed.');
                setRemoving(null);
              }}
            >
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function SettingsPage() {
  return (
    <Tabs defaultValue="profile" className="space-y-6">
      <TabsList className="h-auto flex-wrap">
        <TabsTrigger value="profile" className="gap-1.5">
          <User className="h-4 w-4" />
          Profile
        </TabsTrigger>
        <TabsTrigger value="preferences" className="gap-1.5">
          <Sliders className="h-4 w-4" />
          Preferences
        </TabsTrigger>
        <TabsTrigger value="organization" className="gap-1.5">
          <Building2 className="h-4 w-4" />
          Organization
        </TabsTrigger>
        <TabsTrigger value="facilities" className="gap-1.5">
          <Wrench className="h-4 w-4" />
          Facilities
        </TabsTrigger>
      </TabsList>
      <div className="max-w-3xl">
        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>
        <TabsContent value="preferences">
          <PreferencesTab />
        </TabsContent>
        <TabsContent value="organization">
          <OrganizationTab />
        </TabsContent>
        <TabsContent value="facilities">
          <FacilitiesTab />
        </TabsContent>
      </div>
    </Tabs>
  );
}
