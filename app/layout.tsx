import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { SITE_ORIGIN } from '@/lib/site-config';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: 'Moss & Minutes — A world grows while you focus',
  description:
    'A 3D focus timer where Pip grows ten connected biome towns one detailed piece at a time and remembers your year of focused sessions.',
  icons: {
    icon: '/favicon.svg',
  },
  openGraph: {
    title: 'Moss & Minutes',
    description: 'A world grows while you focus.',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'Moss & Minutes — ten connected 3D biome towns growing while you focus',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Moss & Minutes',
    description: 'A world grows while you focus.',
    images: ['/og.png'],
  },
};

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f4f5ee',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
