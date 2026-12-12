import type { SupabaseClient } from '@supabase/supabase-js';
import { resumirPruebas, type FilaPrueba } from './estadisticas';
import type { ModeloLaboratorio } from './tipos';

type FotoFila = { id: string; ancho: number; alto: number };
type ModeloFila = {
  id: string;
  nombre: string;
  conjunto: ModeloLaboratorio['conjunto'];
  presencia: ModeloLaboratorio['presencia'];
  nota: string;
  laboratorio_fotos: FotoFila[] | null;
};

export async function leerLaboratorio(supabase: SupabaseClient) {
  const modelos = await supabase
    .from('laboratorio_modelos')
    .select('id, nombre, conjunto, presencia, nota, laboratorio_fotos(id, ancho, alto)')
    .order('creado_en', { ascending: true });

  if (modelos.error) {
    const falta = modelos.error.code === '42P01' || modelos.error.code === 'PGRST205';
    return { ok: false as const, faltaEsquema: falta, detalle: modelos.error.message };
  }

  const pruebas = await supabase
    .from('laboratorio_pruebas')
    .select('conjunto, estado, ninguna, modelo_elegido_id, candidatos, error');

  if (pruebas.error) {
    return { ok: false as const, faltaEsquema: false, detalle: pruebas.error.message };
  }

  const lista: ModeloLaboratorio[] = ((modelos.data ?? []) as ModeloFila[]).map((modelo) => ({
    id: modelo.id,
    nombre: modelo.nombre,
    conjunto: modelo.conjunto,
    presencia: modelo.presencia,
    nota: modelo.nota,
    fotos: modelo.laboratorio_fotos ?? [],
  }));

  const filas: FilaPrueba[] = (pruebas.data ?? []).map((fila) => ({
    conjunto: fila.conjunto,
    estado: fila.estado,
    ninguna: fila.ninguna,
    modeloElegidoId: fila.modelo_elegido_id,
    candidatos: Array.isArray(fila.candidatos) ? fila.candidatos : [],
    error: fila.error,
  }));

  return { ok: true as const, modelos: lista, resumen: resumirPruebas(filas) };
}
