import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function SoloDueno({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data } = await supabase.from('users').select('rol, activo').eq('id', user.id).single();
  if (!data || data.rol !== 'dueno' || data.activo === false) notFound();
  return children;
}
