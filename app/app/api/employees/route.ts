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
    .select('tenant_id, rol, activo')
    .eq('id', user.id)
    .single();

  if (!perfil || perfil.rol !== 'dueno' || perfil.activo === false) {
    return {
      error: NextResponse.json({ error: 'Solo el dueño puede gestionar empleados' }, { status: 403 }),
    };
  }
  return { supabase, tenantId: perfil.tenant_id as string, userId: user.id };
}

export async function POST(request: Request) {
  const ctx = await requireDueno();
  if ('error' in ctx) return ctx.error;

  try {
    const { email, nombre, apellido } = await request.json();
    if (!email || !nombre || !apellido) {
      return NextResponse.json({ error: 'Faltan campos obligatorios' }, { status: 400 });
    }

    const admin = createAdminClient();
    const origen = new URL(request.url).origin;
    const { data: authData, error: authError } = await admin.auth.admin.inviteUserByEmail(
      String(email).trim().toLowerCase(),
      {
        redirectTo: `${origen}/auth/confirmar`,
        data: { nombre: nombre.trim(), apellido: apellido.trim(), rol: 'empleado' },
      }
    );
    if (authError || !authData.user) {
      const yaExiste = /already|registered|exists/i.test(authError?.message ?? '');
      return NextResponse.json(
        { error: yaExiste ? 'Ese email ya existe' : 'No se pudo invitar al empleado' },
        { status: 400 }
      );
    }

    const { error: userError } = await admin.from('users').insert({
      id: authData.user.id,
      tenant_id: ctx.tenantId,
      email: String(email).trim().toLowerCase(),
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      rol: 'empleado',
    });
    if (userError) {
      await admin.auth.admin.deleteUser(authData.user.id);
      console.error('[employees:POST]', userError.message);
      return NextResponse.json({ error: 'No se pudo crear el empleado' }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[employees:POST]', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const ctx = await requireDueno();
  if ('error' in ctx) return ctx.error;

  try {
    const { id, nombre, apellido, activo, puede_descontar: puedeDescontar } = await request.json();
    if (!id) return NextResponse.json({ error: 'Falta el empleado' }, { status: 400 });
    if (activo === false && id === ctx.userId) {
      return NextResponse.json({ error: 'No podés desactivar tu propia cuenta' }, { status: 400 });
    }

    const { data: destino } = await ctx.supabase.from('users').select('id, rol').eq('id', id).maybeSingle();
    if (!destino) return NextResponse.json({ error: 'Empleado no encontrado' }, { status: 404 });

    const cambios: { nombre?: string; apellido?: string; activo?: boolean; puede_descontar?: boolean } = {};
    if (typeof nombre === 'string' && nombre.trim()) cambios.nombre = nombre.trim();
    if (typeof apellido === 'string' && apellido.trim()) cambios.apellido = apellido.trim();
    if (typeof activo === 'boolean') cambios.activo = activo;
    if (typeof puedeDescontar === 'boolean' && destino.rol === 'empleado') cambios.puede_descontar = puedeDescontar;

    const { error } = await ctx.supabase.from('users').update(cambios).eq('id', id);
    if (error) {
      console.error('[employees:PATCH]', error.message);
      return NextResponse.json({ error: 'No se pudo actualizar el empleado' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[employees:PATCH]', e);
    return NextResponse.json({ error: 'No se pudo actualizar el empleado' }, { status: 500 });
  }
}

export async function GET() {
  const ctx = await requireDueno();
  if ('error' in ctx) return ctx.error;

  const { data, error } = await ctx.supabase
    .from('users')
    .select('id, email, nombre, apellido, rol, activo, puede_descontar, created_at')
    .eq('tenant_id', ctx.tenantId)
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ empleados: data });
}
