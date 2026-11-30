import { type EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { origenSolicitud } from '@/lib/origen';
import { createClientOnResponse } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const origen = origenSolicitud(request);
  const destino = NextResponse.redirect(
    new URL(type === 'recovery' || type === 'invite' ? '/auth/restablecer' : '/onboarding', origen)
  );

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL('/login?aviso=confirmacion', origen));
  }

  const supabase = createClientOnResponse(request, destino);
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    console.error('[auth:confirmar]', error.message);
    return NextResponse.redirect(new URL('/login?aviso=confirmacion', origen));
  }

  if (type !== 'recovery' && type !== 'invite') {
    const { error: alta } = await supabase.rpc('completar_registro');
    if (alta) {
      console.error('[auth:confirmar] alta:', alta.message);
      const reintento = NextResponse.redirect(new URL('/onboarding?aviso=reintento', origen));
      destino.cookies.getAll().forEach((cookie) => reintento.cookies.set(cookie));
      return reintento;
    }
  }

  return destino;
}
