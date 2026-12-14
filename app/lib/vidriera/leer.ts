import { createClient } from '@/lib/supabase/server';
import type { EstadoVidriera } from './texto';

export type VariantePublica = {
  talle?: string;
  color?: string;
  estado: EstadoVidriera;
  cantidad?: number;
};

export type ProductoPublico = {
  id: string;
  nombre: string;
  categoria: string;
  descripcion?: string;
  destacado: boolean;
  orden: number;
  reposicion?: string;
  estado: EstadoVidriera;
  precio?: number;
  variantes: VariantePublica[];
  fotos: string[];
};

export type CatalogoPublico = {
  activa: boolean;
  nombre: string;
  descripcion: string;
  contacto: string;
  whatsapp: string;
  horarios: string;
  mostrarPrecio: boolean;
  logo: boolean;
  productos: ProductoPublico[];
};

export async function leerCatalogo(slug: string): Promise<CatalogoPublico | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('vidriera_catalogo', { p_slug: slug });
  if (error || !data || typeof data !== 'object') return null;
  return data as CatalogoPublico;
}
