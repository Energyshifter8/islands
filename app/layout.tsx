import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/fredoka';
import './globals.css';
import { profile, projects } from '@/data/portfolio';

const description = `${profile.name}'s portfolio: sail between ${projects.length} islands and watch each project get built.`;

export const metadata: Metadata = {
  title: `${profile.name} · Island portfolio`,
  description,
  openGraph: {
    title: `${profile.name} · Island portfolio`,
    description,
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#bfe5ee',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
