// POST /api/register — Crea el usuario de Auth sin confirmar y envía el correo.
// La tienda se crea recién en completar_registro(), después de confirmar.
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const intentos = new Map<string, number[]>();

function permitir(ip: string) {
  const ahora = Date.now();
  const recientes = (intentos.get(ip) ?? []).filter((marca) => ahora - marca < 10 * 60 * 1000);
  if (recientes.length >= 5) return false;
  recientes.push(ahora);
  intentos.set(ip, recientes);
  return true;
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!permitir(ip)) {
    return NextResponse.json({ error: 'Demasiados intentos. Probá más tarde.' }, { status: 429 });
  }

  try {
    const body = await request.json();
    const { email, password, nombre, apellido, nombreLocal, sitio } = body;

    if (typeof sitio === 'string' && sitio.trim() !== '') {
      return NextResponse.json({
        ok: true,
        mensaje: 'Te enviamos un correo para confirmar la cuenta.',
      });
    }

    if (!email || !password || !nombre || !apellido || !nombreLocal) {
      return NextResponse.json({ error: 'Faltan campos obligatorios' }, { status: 400 });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      return NextResponse.json({ error: 'La contraseña debe tener entre 8 y 72 caracteres' }, { status: 400 });
    }
    if ([nombre, apellido, nombreLocal].some((valor) => typeof valor !== 'string' || valor.trim().length < 2 || valor.length > 80)) {
      return NextResponse.json({ error: 'Revisá los datos del titular y del local' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email: String(email).trim().toLowerCase(),
      password,
      options: {
        data: {
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          nombre_local: nombreLocal.trim(),
        },
      },
    });

    if (error) {
      console.error('[register] signUp:', error.message);
      const yaExiste = /already|registered|exists/i.test(error.message);
      return NextResponse.json(
        { error: yaExiste ? 'Ese email ya está registrado' : 'No se pudo crear la cuenta' },
        { status: 400 }
      );
    }

    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      const { error: reenvio } = await supabase.auth.resend({
        type: 'signup',
        email: String(email).trim().toLowerCase(),
      });
      if (reenvio) {
        return NextResponse.json({ error: 'Ese email ya está registrado' }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        mensaje: 'Si la cuenta sigue pendiente, te reenviamos el correo de confirmación.',
      });
    }

    return NextResponse.json({
      ok: true,
      mensaje: 'Te enviamos un correo para confirmar la cuenta. Abrí el enlace para continuar.',
    });
  } catch (e) {
    console.error('[register]', e);
    return NextResponse.json({ error: 'No se pudo crear la cuenta' }, { status: 500 });
  }
}
