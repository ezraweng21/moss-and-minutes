import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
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
  title: 'Moss & Minutes — A world grows while you focus',
  description:
    'A procedural 3D focus timer where Pip raises terrain, builds a miniature world, and saves your year of focused sessions.',
  openGraph: {
    title: 'Moss & Minutes',
    description: 'A world grows while you focus.',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'Moss & Minutes — a procedural 3D miniature world growing while you focus',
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
