import { buscarModelos } from '@/lib/laboratorio/buscar';
import { procesarFotoLaboratorio } from '@/lib/laboratorio/procesar';
import { exigirLaboratorio } from '@/lib/laboratorio/sesion';
import { esConjunto } from '@/lib/laboratorio/tipos';
import { deserializarCaracteristicas } from '../../../../../motor-visual/src/index';
import type { CaracteristicasVisuales } from '../../../../../motor-visual/src/types';

export const runtime = 'nodejs';

type FotoCatalogo = {
  id: string;
  modelo_id: string;
  descriptor: unknown;
  laboratorio_modelos: { nombre: string; conjunto: string; presencia: string } | { nombre: string; conjunto: string; presencia: string }[] | null;
};

function modeloDe(fila: FotoCatalogo) {
  const modelo = fila.laboratorio_modelos;
  return Array.isArray(modelo) ? modelo[0] : modelo;
}

export async function POST(request: Request) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const formulario = await request.formData().catch(() => null);
  const conjunto = formulario?.get('conjunto');
  const archivo = formulario?.get('archivo');
  const fotoId = formulario?.get('fotoId');
  if (!esConjunto(conjunto) || (!(archivo instanceof File) && typeof fotoId !== 'string')) {
    return Response.json({ error: 'Elegí calibración o evaluación, y una fotografía.' }, { status: 400 });
  }

  const inicio = performance.now();
  let consulta: CaracteristicasVisuales;
  let msDecodificacion = 0;
  let msExtraccion = 0;
  let modeloConsultado: string | null = null;
  let fotoExcluida: string | null = null;

  if (archivo instanceof File) {
    const procesada = await procesarFotoLaboratorio(archivo.size ? Buffer.from(await archivo.arrayBuffer()) : Buffer.alloc(0));
    if (!procesada.ok) {
      await acceso.supabase.from('laboratorio_pruebas').insert({
        tenant_id: acceso.tenantId,
        conjunto,
        candidatos: [],
        ms_decodificacion: 0,
        ms_extraccion: 0,
        ms_busqueda: 0,
        ms_total: performance.now() - inicio,
        heap_mb: process.memoryUsage().heapUsed / (1024 * 1024),
        error: procesada.detalle.slice(0, 300),
        estado: 'cerrada',
      });
      return Response.json({ error: procesada.detalle }, { status: 400 });
    }
    consulta = procesada.valor.caracteristicas;
    msDecodificacion = procesada.valor.msDecodificacion;
    msExtraccion = procesada.valor.msExtraccion;
  } else {
    const { data: foto } = await acceso.supabase
      .from('laboratorio_fotos')
      .select('id, modelo_id, descriptor')
      .eq('id', fotoId)
      .maybeSingle();
    if (!foto) return Response.json({ error: 'Esa fotografía no está en este comercio.' }, { status: 404 });
    const leida = deserializarCaracteristicas(foto.descriptor);
    if (!leida.ok) return Response.json({ error: 'El descriptor guardado no sirve. Volvé a cargar la foto.' }, { status: 400 });
    consulta = leida.valor;
    modeloConsultado = foto.modelo_id;
    fotoExcluida = foto.id;
  }

  const { data: filas, error } = await acceso.supabase
    .from('laboratorio_fotos')
    .select('id, modelo_id, descriptor, laboratorio_modelos!inner(nombre, conjunto, presencia)');
  if (error) return Response.json({ error: 'No se pudo leer el catálogo de prueba.' }, { status: 500 });

  const items = [];
  for (const fila of (filas ?? []) as FotoCatalogo[]) {
    if (fila.id === fotoExcluida) continue;
    const modelo = modeloDe(fila);
    if (!modelo || modelo.conjunto !== conjunto || (modelo.presencia !== 'catalogo' && modelo.presencia !== 'parecida')) continue;
    const leida = deserializarCaracteristicas(fila.descriptor);
    if (!leida.ok) continue;
    items.push({
      id: fila.id,
      modeloId: fila.modelo_id,
      nombre: modelo.nombre,
      caracteristicas: leida.valor,
    });
  }

  const { resultado, busquedaMs } = buscarModelos(consulta, items);
  const totalMs = performance.now() - inicio;
  const heapMb = process.memoryUsage().heapUsed / (1024 * 1024);
  const candidatos = resultado.candidatos.map((candidato) => ({
    modeloId: candidato.referencia.modeloId,
    nombre: candidato.referencia.metadata?.nombreGenerico ?? 'Modelo',
    fotoId: candidato.referencia.id,
    similitud: candidato.similitud.score,
    fotosAgrupadas: candidato.fotosAgrupadas,
    explicacion: candidato.explicacion,
  }));

  const { data: prueba, error: errorPrueba } = await acceso.supabase
    .from('laboratorio_pruebas')
    .insert({
      tenant_id: acceso.tenantId,
      conjunto,
      modelo_consultado_id: modeloConsultado,
      candidatos,
      ms_decodificacion: msDecodificacion,
      ms_extraccion: msExtraccion,
      ms_busqueda: busquedaMs,
      ms_total: totalMs,
      heap_mb: heapMb,
      estado: 'pendiente',
    })
    .select('id')
    .single();
  if (errorPrueba || !prueba) {
    return Response.json({ error: 'La búsqueda se hizo, pero no se pudo guardar la prueba.' }, { status: 500 });
  }

  return Response.json({
    pruebaId: prueba.id,
    sugerencia: resultado.sugerencia,
    motivo: resultado.motivo,
    requiereConfirmacion: true,
    candidatos,
    tiempos: {
      decodificacionMs: msDecodificacion,
      extraccionMs: msExtraccion,
      busquedaMs,
      totalMs,
      heapMb,
    },
  });
}
