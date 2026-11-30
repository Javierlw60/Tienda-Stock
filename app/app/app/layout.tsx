import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Sidebar from './Sidebar';

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: perfil } = await supabase
    .from('users')
    .select('nombre, apellido, rol, tenants(nombre_local)')
    .eq('id', user.id)
    .single();

  if (!perfil) redirect('/onboarding');

  const nombreLocal =
    (perfil.tenants as unknown as { nombre_local: string } | null)?.nombre_local ??
    'Mi tienda';

  return (
    <div className="min-h-screen bg-shell p-2 md:p-4">
      <div className="flex min-h-[calc(100vh-1rem)] flex-col overflow-hidden rounded-[24px] bg-surface shadow-[0_18px_50px_rgba(36,28,84,0.12)] md:min-h-[calc(100vh-2rem)] md:flex-row md:rounded-[28px]">
        <Sidebar
          nombreLocal={nombreLocal}
          usuario={`${perfil.nombre} ${perfil.apellido} · ${perfil.rol === 'dueno' ? 'Dueño' : 'Empleado'}`}
          rol={perfil.rol}
        />
        <main className="min-w-0 flex-1 bg-canvas px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
