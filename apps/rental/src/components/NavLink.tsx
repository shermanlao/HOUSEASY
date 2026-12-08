import NextLink from 'next/link';
import type { ComponentProps } from 'react';

/**
 * Link with prefetch={false} to fix auth on Vercel.
 * Next.js prefetch uses credentials: 'omit', so prefetched responses get
 * cached as "redirect to login". Disabling prefetch ensures the actual
 * click sends cookies.
 */
export function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
