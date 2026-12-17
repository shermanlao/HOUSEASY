import type { Metadata } from 'next';
import { RentalChrome } from '@/components/RentalChrome';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'RentalEasy 租務易',
  description: '租務文件管理系統',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-Hant">
      <body className="flex min-h-screen flex-col">
        <RentalChrome>{children}</RentalChrome>
      </body>
    </html>
  );
}