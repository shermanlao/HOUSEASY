'use client';

import { Link } from '@/components/NavLink';

export function GenerateNewStatementButton({
  propertyId,
  roomId,
  latestStatementId,
}: {
  propertyId: string;
  roomId: string;
  latestStatementId: string;
}) {
  return (
    <Link
      href={`/properties/${propertyId}/statements/new?roomId=${roomId}&duplicateFrom=${latestStatementId}`}
      className="btn btn-primary"
    >
      生成新租單
    </Link>
  );
}
