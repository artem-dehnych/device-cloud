import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Device Cloud',
  description: 'Registered devices and their latest telemetry',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
