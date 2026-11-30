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
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      <Sidebar
        nombreLocal={nombreLocal}
        usuario={`${perfil.nombre} ${perfil.apellido} · ${perfil.rol === 'dueno' ? 'Dueño' : 'Empleado'}`}
        rol={perfil.rol}
      />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
    </div>
  );
}
