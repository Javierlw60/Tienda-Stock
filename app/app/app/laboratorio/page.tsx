import { notFound, redirect } from 'next/navigation';
import { leerLaboratorio } from '@/lib/laboratorio/catalogo';
import { laboratorioLocalHabilitado } from '@/lib/laboratorio/habilitacion';
import { createClient } from '@/lib/supabase/server';
import Mesa from './mesa';

export const dynamic = 'force-dynamic';

export default async function PaginaLaboratorio() {
  if (!laboratorioLocalHabilitado()) notFound();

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
