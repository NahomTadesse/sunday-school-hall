'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { HallMark } from '@/components/shared/HallMark';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { LanguageSwitcher } from '@/components/shell/LanguageSwitcher';
import { ThemeToggle } from '@/components/shell/ThemeToggle';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';

const API_BASE = 'https://hall-api.hohitebirhan.com/api/v1';

export default function LoginPage() {
  const { t } = useLanguage();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const storedEmail = typeof window !== 'undefined' ? localStorage.getItem('email') : null;
    if (storedEmail) {
      setEmail(storedEmail);
      setRememberMe(true);
    }
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ principal: email, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data?.success !== false) {
        if (rememberMe) {
          localStorage.setItem('email', email);
        } else {
          localStorage.removeItem('email');
        }

        login(data, rememberMe);
        toast.success(t('auth.welcomeBack'));
        // AppShell's own effect redirects once isAuthenticated flips true —
        // navigating here too caused a double-navigation race (insertBefore crash).
      } else {
        setError(data?.message || t('auth.loginError'));
      }
    } catch {
      setError(t('auth.networkError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand side: ink with a gold lattice-cross watermark */}
      <aside className="relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <svg
          aria-hidden
          viewBox="0 0 40 40"
          className="pointer-events-none absolute -bottom-24 -end-24 h-[34rem] w-[34rem] text-sidebar-accent opacity-[0.07]"
          fill="currentColor"
        >
          <rect x="17.5" y="3" width="5" height="34" rx="1" />
          <rect x="3" y="17.5" width="34" height="5" rx="1" />
          <rect x="13" y="3" width="14" height="3.4" rx="1" />
          <rect x="13" y="33.6" width="14" height="3.4" rx="1" />
          <rect x="3" y="13" width="3.4" height="14" rx="1" />
          <rect x="33.6" y="13" width="3.4" height="14" rx="1" />
        </svg>
        <div className="relative flex items-center gap-3">
          <HallMark className="h-11 w-11" />
          <span className="font-display text-lg font-semibold text-white">{t('app.name')}</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="font-display text-4xl font-semibold leading-[1.15] tracking-tight text-white">
            Every hall, every date, one calendar.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-sidebar-foreground/70">
            Check availability, approve booking requests and keep the schedule of the Hohite Birhan halls in one place.
          </p>
        </div>
      </aside>

      <main className="relative flex items-center justify-center bg-background px-5 py-12">
        <div className="absolute end-5 top-5 flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>

        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <HallMark className="mb-4 h-11 w-11" />
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{t('auth.welcomeBack')}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('auth.signInToContinue')}</p>

          <form onSubmit={handleSignIn} className="mt-8 space-y-4">
            {error && (
              <div role="alert" className="animate-fade-in rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder={t('auth.emailPlaceholder')}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={t('auth.passwordPlaceholder')}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 end-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={rememberMe} onCheckedChange={(v) => setRememberMe(!!v)} />
                <span>{t('auth.rememberMe')}</span>
              </label>
              <a href="/forgetpass" className="text-sm font-medium text-primary hover:underline">
                {t('auth.forgotPassword')}
              </a>
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {loading ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
