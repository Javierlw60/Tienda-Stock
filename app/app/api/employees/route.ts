// POST /api/employees — Alta de empleados (solo dueño)
// GET  /api/employees — Listado de empleados de la tienda
import { NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';

async function requireDueno() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'No autenticado' }, { status: 401 }) };

  const { data: perfil } = await supabase
    .from('users')
    .select('tenant_id, rol')
    .eq('id', user.id)
    .single();

  if (!perfil || perfil.rol !== 'dueno') {
    return {
      error: NextResponse.json({ error: 'Solo el dueño puede gestionar empleados' }, { status: 403 }),
    };
  }
  return { supabase, tenantId: perfil.tenant_id as string };
}

export async function POST(request: Request) {
  const ctx = await requireDueno();
  if ('error' in ctx) return ctx.error;

  try {
    const { email, password, nombre, apellido } = await request.json();
    if (!email || !password || !nombre || !apellido) {
      return NextResponse.json({ error: 'Faltan campos obligatorios' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // el dueño lo da de alta: sin doble verificación
    });
    if (authError) {
      return NextResponse.json(
        { error: authError.message.includes('already registered') ? 'Ese email ya existe' : 'No se pudo crear el empleado' },
        { status: 400 }
      );
    }

    const { error: userError } = await admin.from('users').insert({
      id: authData.user.id,
      tenant_id: ctx.tenantId,
      email,
      nombre,
      apellido,
      rol: 'empleado',
    });
    if (userError) throw userError;

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[employees:POST]', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function GET() {
  const ctx = await requireDueno();
  if ('error' in ctx) return ctx.error;

  const { data, error } = await ctx.supabase
    .from('users')
    .select('id, email, nombre, apellido, rol, activo, created_at')
    .eq('tenant_id', ctx.tenantId)
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ empleados: data });
}
