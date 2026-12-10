import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { PageShell } from '@/components/PageShell';
import { VisitorsMonitor } from './VisitorsMonitor';

export default async function AdminVisitorsPage() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.role !== 'ADMIN') redirect('/properties');

  return (
    <PageShell role={session.role}>
      <h1 style={{ marginTop: '1.5rem' }}>訪客監察</h1>
      <p style={{ color: 'var(--muted)', marginTop: '0.25rem', marginBottom: '1.5rem' }}>
        公開站點（搜尋首頁與租務入口）的瀏覽趨勢與來源分析（香港時間）
      </p>
      <VisitorsMonitor />
    </PageShell>
  );
}