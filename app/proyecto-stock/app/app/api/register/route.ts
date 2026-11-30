// POST /api/register — Registro de tienda (tenant + dueño)
// Flujo: email de confirmación → botón "Ir a mi tienda" → onboarding.
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, nombre, apellido, nombreLocal } = body;

    if (!email || !password || !nombre || !apellido || !nombreLocal) {
      return NextResponse.json(
        { error: 'Faltan campos obligatorios' },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: 'La contraseña debe tener al menos 8 caracteres' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // 1. Usuario de auth (con verificación de email)
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: false, // envía email de confirmación
    });
    if (authError) {
      return NextResponse.json(
        { error: authError.message.includes('already registered')
            ? 'Ese email ya está registrado'
            : 'No se pudo crear la cuenta' },
        { status: 400 }
      );
    }

    // 2. Tenant (la tienda)
    const { data: tenant, error: tenantError } = await supabase
      .from('tenants')
      .insert({ nombre_local: nombreLocal })
      .select()
      .single();
    if (tenantError) throw tenantError;

    // 3. Config por defecto
    await supabase.from('tenant_config').insert({ tenant_id: tenant.id });

    // 4. Usuario dueño
    const { error: userError } = await supabase.from('users').insert({
      id: authData.user.id,
      tenant_id: tenant.id,
      email,
      nombre,
      apellido,
      rol: 'dueno',
    });
    if (userError) throw userError;

    return NextResponse.json({ ok: true, mensaje: 'Revisá tu email para confirmar la cuenta' });
  } catch (e) {
    console.error('[register]', e);
    return NextResponse.json(
      { error: 'Error interno al registrar la tienda' },
      { status: 500 }
    );
  }
}
