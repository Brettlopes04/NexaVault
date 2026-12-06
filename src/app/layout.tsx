import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'NexaVault — Encrypted Cloud Storage, Notes & Zero-Knowledge Vault',
  description:
    'Your digital life, beautifully organized and securely protected. Unified cloud storage, rich notes, AI intelligence, and zero-knowledge password vault.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full dark" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[var(--nv-bg)] text-[var(--nv-text)] antialiased font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
