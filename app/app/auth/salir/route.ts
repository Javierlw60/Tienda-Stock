import { NextResponse, type NextRequest } from 'next/server';
import { origenSolicitud } from '@/lib/origen';
import { createClientOnResponse } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const destino = NextResponse.redirect(new URL('/', origenSolicitud(request)), 303);
  const supabase = createClientOnResponse(request, destino);
  await supabase.auth.signOut();
  return destino;
}
