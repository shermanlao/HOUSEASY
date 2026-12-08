import { redirect } from 'next/navigation';

/** Legacy path — rent statements live at /statements. */
export default function TenancyIndexRedirect() {
  redirect('/statements');
}