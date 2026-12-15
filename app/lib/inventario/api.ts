import { createClient } from '@/lib/supabase/server';

export async function sesionDeTienda() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, tenantId: null as string | null, rol: null as string | null };
  const { data: perfil } = await supabase.from('users').select('tenant_id, rol, activo').eq('id', user.id).single();
  if (!perfil || perfil.activo === false) return { supabase, user: null, tenantId: null, rol: null };
  return { supabase, user, tenantId: perfil.tenant_id as string, rol: perfil.rol as string };
}

export function errorDeInventario(error: { message?: string } | null, reserva: string) {
  const texto = error?.message ?? '';
  const conocido = [
    'Sesión inválida',
    'La cantidad',
    'El costo',
    'Talle o color',
    'La foto',
    'Nombre o categoría',
    'El modelo no',
    'Falta la clave',
    'Ese estado',
    'El ajuste',
    'La prenda',
    'Esta prenda',
    'Los datos comerciales',
    'El coeficiente',
    'Ese dato',
    'La revisión',
    'La fotografía',
    'Esta clave',
    'La máscara',
    'La edición',
    'La selección',
    'Forma',
  ].some((marca) => texto.includes(marca));
  return conocido ? texto : reserva;
}
