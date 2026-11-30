import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

  const { data, error } = await supabase.rpc('completar_registro');
  if (error) {
    console.error('[register:completar]', error.message);
    return NextResponse.json(
      { error: 'No se pudo crear la tienda. Podés reintentar.' },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true, tenantId: data });
}
