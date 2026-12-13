import { headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { hostPermitido } from '@/lib/acceso-movil';
import { createClient } from '@/lib/supabase/server';
import { laboratorioLocalHabilitado } from './habilitacion';

export async function exigirLaboratorio() {
  const encabezados = await headers();
  const host = encabezados.get('x-forwarded-host') || encabezados.get('host');
  if (!laboratorioLocalHabilitado() || !hostPermitido(host)) {
    return {
      ok: false as const,
      respuesta: NextResponse.json(
        { error: 'El laboratorio visual solo está habilitado en el entorno local de pruebas.' },
        { status: 404 },
      ),
    };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      respuesta: NextResponse.json({ error: 'Tenés que iniciar sesión.' }, { status: 401 }),
    };
  }

  const { data: perfil } = await supabase
    .from('users')
    .select('tenant_id, rol')
    .eq('id', user.id)
    .single();

  if (!perfil || perfil.rol !== 'dueno') {
    return {
      ok: false as const,
      respuesta: NextResponse.json(
        { error: 'El laboratorio visual es solo para el dueño de la tienda.' },
        { status: 403 },
      ),
    };
  }

  return { ok: true as const, supabase, tenantId: perfil.tenant_id as string };
}
