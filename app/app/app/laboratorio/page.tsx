import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { hostPermitido } from '@/lib/acceso-movil';
import { leerLaboratorio } from '@/lib/laboratorio/catalogo';
import { laboratorioLocalHabilitado } from '@/lib/laboratorio/habilitacion';
import { createClient } from '@/lib/supabase/server';
import Mesa from './mesa';

export const dynamic = 'force-dynamic';

export default async function PaginaLaboratorio() {
  const encabezados = await headers();
  const host = encabezados.get('x-forwarded-host') || encabezados.get('host');
  if (!laboratorioLocalHabilitado() || !hostPermitido(host)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: perfil } = await supabase.from('users').select('rol').eq('id', user.id).single();
  if (perfil?.rol !== 'dueno') redirect('/app');

  const laboratorio = await leerLaboratorio(supabase);
  return (
    <Mesa
      inicial={laboratorio.ok ? laboratorio.modelos : []}
      resumenInicial={laboratorio.ok ? laboratorio.resumen : null}
      avisoEsquema={laboratorio.ok ? null : (laboratorio.faltaEsquema
        ? 'Falta aplicar la migración 0007 en el laboratorio local. El stock no se modificó.'
        : 'No se pudo leer el laboratorio.')}
    />
  );
}
