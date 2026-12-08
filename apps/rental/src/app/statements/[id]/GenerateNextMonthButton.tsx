'use client';

import { Link } from '@/components/NavLink';

export function GenerateNextMonthButton({
  propertyId,
  roomId,
  statementId,
}: {
  propertyId: string;
  roomId: string;
  statementId: string;
}) {
  return (
    <Link
      href={`/properties/${propertyId}/statements/new?roomId=${roomId}&duplicateFrom=${statementId}`}
      className="btn btn-secondary"
    >
      生成下月租單
    </Link>
  );
}
