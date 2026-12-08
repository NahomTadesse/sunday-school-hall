import type { Metadata } from 'next';
import { IBM_Plex_Sans, Noto_Sans_Ethiopic } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { AppShell } from '@/components/shell/AppShell';
import { Toaster } from '@/components/ui/sonner';

// One clear, professional family for everything (IBM Plex Sans) + real Amharic glyphs from Noto Sans Ethiopic.
const body = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-body', display: 'swap' });
const ethiopic = Noto_Sans_Ethiopic({ subsets: ['ethiopic'], variable: '--font-ethiopic', display: 'swap' });

export const metadata: Metadata = {
  title: 'Sunday School — Hall Dashboard',
  description: 'Hall & booking management dashboard',
  icons: { icon: '/favicon.svg' },
};

// Runs before React hydrates so the correct theme class is present on
// <html> immediately — avoids a light/dark flash on load.
const noFlashScript = `
(function () {
  try {
    var match = document.cookie.match(/(?:^|; )app_theme=([^;]*)/);
    var theme = match ? decodeURIComponent(match[1]) : null;
    if (!theme) {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    if (theme === 'dark') document.documentElement.classList.add('dark');
    var ts = localStorage.getItem('textSize');
    if (ts === 'large' || ts === 'xlarge') document.documentElement.dataset.textSize = ts;
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${body.variable} ${ethiopic.variable}`}>
      <head>
        <meta name="viewport" content="minimum-scale=1, initial-scale=1, width=device-width" />
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <SettingsProvider>
                <AppShell>{children}</AppShell>
              </SettingsProvider>
              <Toaster position="top-center" richColors closeButton />
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
