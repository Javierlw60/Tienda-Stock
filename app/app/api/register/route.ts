// POST /api/register — Registro de tienda (tenant + dueño)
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

    // 1. Usuario de auth.
    // email_confirm: false NO envía el correo: admin.createUser solo escribe
    // email_confirmed_at. El mailer de Supabase Auth se dispara con signUp,
    // inviteUserByEmail, resend o generateLink, y exige SMTP, Site URL y
    // Redirect URLs. Pasar a un usuario sin confirmar cambiaría el login sin
    // cumplir el plan. Queda pendiente de la etapa de autenticación.
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (authError) {
      console.error('[register] authError:', authError.message);
      const yaExiste = /already|registered|exists/i.test(authError.message);
      return NextResponse.json(
        { error: yaExiste ? 'Ese email ya está registrado' : 'No se pudo crear la cuenta' },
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

    return NextResponse.json({ ok: true, mensaje: '¡Cuenta creada! Ya podés iniciar sesión.' });
  } catch (e) {
    console.error('[register]', e);
    return NextResponse.json(
      { error: 'Error interno al registrar la tienda' },
      { status: 500 }
    );
  }
}