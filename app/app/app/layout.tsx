import { redirect } from 'next/navigation';
import { laboratorioLocalHabilitado } from '@/lib/laboratorio/habilitacion';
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
    <div className="h-dvh overflow-hidden bg-shell p-2 pt-[max(0.5rem,env(safe-area-inset-top))] [@media(max-height:540px)]:p-1 [@media(max-height:540px)]:pt-[max(0.25rem,env(safe-area-inset-top))] lg:p-4">
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[24px] bg-surface shadow-[0_18px_50px_rgba(36,28,84,0.12)] lg:flex-row lg:rounded-[28px]">
        <Sidebar
          nombreLocal={nombreLocal}
          saludo={perfil.nombre}
          detalle={`${perfil.rol === 'dueno' ? 'Dueño' : 'Empleado'}`}
          rol={perfil.rol}
          laboratorio={laboratorioLocalHabilitado()}
        />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden bg-[#F6F3FC] px-4 py-4 md:px-6 md:py-5 [@media(max-height:540px)]:px-3 [@media(max-height:540px)]:py-2">{children}</main>
      </div>
    </div>
  );
}
