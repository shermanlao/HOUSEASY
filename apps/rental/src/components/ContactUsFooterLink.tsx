'use client';

import { useState } from 'react';
import { ContactUsDialog } from '@/components/ContactUsDialog';

export function ContactUsFooterLink() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-blue-600 hover:underline"
      >
        聯絡我們
      </button>
      <ContactUsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}