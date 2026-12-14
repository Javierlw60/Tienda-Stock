'use client';

import { useMemo, useRef, useState } from 'react';
import { presentarConfirmacion } from '@/lib/laboratorio/confirmacion';
import type {
  CandidatoVisible,
  ConjuntoLaboratorio,
  ModeloLaboratorio,
  PresenciaLaboratorio,
  ResumenConjunto,
  TiemposConsulta,
} from '@/lib/laboratorio/tipos';

type Resumen = { calibracion: ResumenConjunto; evaluacion: ResumenConjunto };
type Consulta = {
  pruebaId: string;
  conjunto: ConjuntoLaboratorio;
  sugerencia: string;
  motivo: string;
  candidatos: CandidatoVisible[];
  tiempos: TiemposConsulta;
  cuadros: number;
  preview: string;
};

const boton = 'min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-medium text-white disabled:opacity-60';
const secundario = 'inline-flex min-h-11 items-center rounded-full border border-[#E4DEF5] bg-white px-4 text-sm';

const presenciaTexto: Record<PresenciaLaboratorio, string> = {
  catalogo: 'En el catálogo',
  parecida: 'Par parecido',
  fuera: 'Fuera del catálogo',
};

function CuadroResumen({ titulo, datos, tono }: { titulo: string; datos: ResumenConjunto; tono: string }) {
  return (
    <section className={`rounded-3xl p-4 ${tono}`}>
      <h2 className="text-base font-semibold">{titulo}</h2>
      {datos.pruebas === 0 && datos.errores === 0 ? (
        <p className="mt-2 text-sm text-muted">Todavía no hay confirmaciones en este conjunto.</p>
      ) : (
        <p className="mt-2 text-sm leading-6">
          {datos.pruebas} consultas confirmadas. El modelo correcto quedó primero en {datos.aciertosPrimero} y entre los tres primeros en {datos.aciertosTop3}. Ninguna coincidencia servía en {datos.ninguna}. Errores de lectura: {datos.errores}.
        </p>
      )}
      <p className="mt-2 text-sm text-muted">Estas cuentas salen de lo que confirmás en este conjunto. No son una precisión de producción.</p>
    </section>
  );
}

export default function Mesa({
  inicial,
  resumenInicial,
  avisoEsquema,
}: {
  inicial: ModeloLaboratorio[];
  resumenInicial: Resumen | null;
  avisoEsquema: string | null;
}) {
  const [conjunto, setConjunto] = useState<ConjuntoLaboratorio>('calibracion');
  const [modelos, setModelos] = useState(inicial);
  const [resumen, setResumen] = useState(resumenInicial);
  const [aviso, setAviso] = useState(avisoEsquema);
  const [nombre, setNombre] = useState('');
  const [presencia, setPresencia] = useState<PresenciaLaboratorio>('catalogo');
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [cierre, setCierre] = useState<{ opcion: string; listo: boolean } | null>(null);
  const cierreEnCurso = useRef(false);
  const consultaCerrada = useRef(false);

  const visibles = useMemo(
    () => modelos.filter((modelo) => modelo.conjunto === conjunto),
    [modelos, conjunto],
  );
  const enCatalogo = visibles.filter((modelo) => modelo.presencia !== 'fuera').length;
  const afuera = visibles.filter((modelo) => modelo.presencia === 'fuera').length;
  const ninguna = presentarConfirmacion('ninguna', cierre?.opcion ?? null, cierre?.listo ?? false, 'Ninguna coincidencia es correcta');

  async function recargar() {
    const respuesta = await fetch('/api/laboratorio');
    const cuerpo = await respuesta.json();
    if (!respuesta.ok) {
      setAviso(cuerpo.error ?? 'No se pudo actualizar el laboratorio.');
      return;
    }
    setModelos(cuerpo.modelos);
    setResumen(cuerpo.resumen);
    setAviso(null);
  }

  async function registrarModelo(evento: React.FormEvent) {
    evento.preventDefault();
    setOcupado(true);
    const respuesta = await fetch('/api/laboratorio/modelos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, conjunto, presencia, nota }),
    });
    const cuerpo = await respuesta.json();
    setOcupado(false);
    if (!respuesta.ok) {
      setAviso(cuerpo.error ?? 'No se pudo registrar el modelo.');
      return;
    }
    setNombre('');
    setNota('');
    await recargar();
  }

  async function subirFoto(modeloId: string, archivo: File | undefined) {
    if (!archivo) return;
    setOcupado(true);
    const datos = new FormData();
    datos.set('modeloId', modeloId);
    datos.set('archivo', archivo);
    const respuesta = await fetch('/api/laboratorio/fotos', { method: 'POST', body: datos });
    const cuerpo = await respuesta.json();
    setOcupado(false);
    if (!respuesta.ok) {
      setAviso(cuerpo.error ?? 'No se pudo guardar la foto.');
      return;
    }
    setAviso(`Foto guardada. Decodificación ${cuerpo.tiempos.decodificacionMs.toFixed(0)} ms, extracción ${cuerpo.tiempos.extraccionMs.toFixed(0)} ms.`);
    await recargar();
  }

  async function borrarModelo(id: string) {
    setOcupado(true);
    const respuesta = await fetch(`/api/laboratorio/modelos/${id}`, { method: 'DELETE' });
    setOcupado(false);
    if (!respuesta.ok) {
      const cuerpo = await respuesta.json();
      setAviso(cuerpo.error ?? 'No se pudo borrar el modelo.');
      return;
    }
    await recargar();
  }

  async function consultar(archivo: File | undefined, fotoId?: string) {
    if ((!archivo && !fotoId) || cierreEnCurso.current) return;
    setOcupado(true);
    setConsulta(null);
    setCierre(null);
    cierreEnCurso.current = false;
    consultaCerrada.current = false;
    let cuadros = 0;
    let seguir = true;
    const medir = () => {
      cuadros += 1;
      if (seguir) requestAnimationFrame(medir);
    };
    requestAnimationFrame(medir);
    const preview = archivo ? URL.createObjectURL(archivo) : `/api/laboratorio/foto/${fotoId}`;
    const datos = new FormData();
    datos.set('conjunto', conjunto);
    if (archivo) datos.set('archivo', archivo);
    if (fotoId) datos.set('fotoId', fotoId);
    const respuesta = await fetch('/api/laboratorio/consultar', { method: 'POST', body: datos });
    seguir = false;
    const cuerpo = await respuesta.json();
    setOcupado(false);
    if (!respuesta.ok) {
      setAviso(cuerpo.error ?? 'La consulta no se pudo completar.');
      await recargar();
      return;
    }
    setConsulta({
      pruebaId: cuerpo.pruebaId,
      conjunto,
      sugerencia: cuerpo.sugerencia,
      motivo: cuerpo.motivo,
      candidatos: cuerpo.candidatos,
      tiempos: cuerpo.tiempos,
      cuadros,
      preview,
    });
    setAviso(null);
  }

  async function confirmar(modeloElegidoId: string | null) {
    if (!consulta || cierreEnCurso.current || consultaCerrada.current) return;
    const opcion = modeloElegidoId ?? 'ninguna';
    cierreEnCurso.current = true;
    setCierre({ opcion, listo: false });
    const respuesta = await fetch(`/api/laboratorio/pruebas/${consulta.pruebaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ninguna: modeloElegidoId === null,
        modeloElegidoId,
      }),
    });
    const cuerpo = await respuesta.json();
    if (!respuesta.ok) {
      cierreEnCurso.current = false;
      setCierre(null);
      setAviso(cuerpo.error ?? 'No se pudo guardar la confirmación.');
      return;
    }
    cierreEnCurso.current = false;
    consultaCerrada.current = true;
    setCierre({ opcion, listo: true });
    setAviso(consulta.conjunto === 'evaluacion'
      ? 'La confirmación quedó en la evaluación. No se mezcla con la calibración.'
      : 'La confirmación quedó en la calibración. No entra en la evaluación.');
    await recargar();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-sm font-medium text-[#6D5BD0]">Laboratorio local</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Reconocimiento visual</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
        Probá el motor con prendas reales. No ingresa mercadería, no cambia el stock y no elige un modelo por vos. La similitud no es una probabilidad.
      </p>

      <div className="mt-5 grid gap-2 sm:grid-cols-2" role="group" aria-label="Conjunto de la prueba">
        <button
          type="button"
          aria-pressed={conjunto === 'calibracion'}
          className={`min-h-11 rounded-2xl px-4 py-3 text-left text-sm ${conjunto === 'calibracion' ? 'bg-[#32275F] text-white' : 'bg-white'}`}
          onClick={() => { if (cierreEnCurso.current) return; consultaCerrada.current = false; setConjunto('calibracion'); setConsulta(null); setCierre(null); }}
        >
          <span className="block font-semibold">Calibración</span>
          <span className={conjunto === 'calibracion' ? 'text-white/80' : 'text-muted'}>Para mirar el motor. No cuenta como evaluación.</span>
        </button>
        <button
          type="button"
          aria-pressed={conjunto === 'evaluacion'}
          className={`min-h-11 rounded-2xl px-4 py-3 text-left text-sm ${conjunto === 'evaluacion' ? 'bg-[#8A5A12] text-white' : 'bg-[#FBF6EA]'}`}
          onClick={() => { if (cierreEnCurso.current) return; consultaCerrada.current = false; setConjunto('evaluacion'); setConsulta(null); setCierre(null); }}
        >
          <span className="block font-semibold">Evaluación</span>
          <span className={conjunto === 'evaluacion' ? 'text-white/85' : 'text-[#8A5A12]'}>Conjunto apartado. Se cuenta por separado.</span>
        </button>
      </div>

      {aviso && <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-sm" role="status">{aviso}</p>}

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-3xl bg-white p-4">
          <h2 className="text-lg font-semibold">Modelos de este conjunto</h2>
          <p className="mt-1 text-sm text-muted">
            {enCatalogo} en el catálogo y {afuera} fuera. El protocolo prevé 20 prendas, 4 fotos por prenda, 5 pares parecidos y 5 prendas que no deben asociarse. Acá no hay fotos inventadas.
          </p>
          <form className="mt-4 grid gap-3" onSubmit={registrarModelo}>
            <label className="grid gap-1 text-sm">
              Nombre del modelo
              <input className="min-h-11 rounded-2xl border border-[#E4DEF5] px-3" value={nombre} maxLength={80} onChange={(evento) => setNombre(evento.target.value)} required />
            </label>
            <label className="grid gap-1 text-sm">
              Dónde entra
              <select className="min-h-11 rounded-2xl border border-[#E4DEF5] px-3" value={presencia} onChange={(evento) => setPresencia(evento.target.value as PresenciaLaboratorio)}>
                <option value="catalogo">En el catálogo</option>
                <option value="parecida">Par parecido, también en el catálogo</option>
                <option value="fuera">Fuera del catálogo</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Nota
              <input className="min-h-11 rounded-2xl border border-[#E4DEF5] px-3" value={nota} maxLength={200} placeholder="Por ejemplo, par de la campera negra" onChange={(evento) => setNota(evento.target.value)} />
            </label>
            <button className={boton} type="submit" disabled={ocupado}>Registrar modelo</button>
          </form>

          <ul className="mt-5 grid gap-3">
            {visibles.length === 0 && <li className="text-sm text-muted">Este conjunto todavía no tiene modelos.</li>}
            {visibles.map((modelo) => (
              <li key={modelo.id} className="rounded-2xl border border-[#E4DEF5] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{modelo.nombre}</p>
                    <p className="text-sm text-muted">{presenciaTexto[modelo.presencia]}{modelo.nota ? ` · ${modelo.nota}` : ''}</p>
                    <p className="text-sm text-muted">{modelo.fotos.length} de 4 fotos del protocolo, máximo 6.</p>
                  </div>
                  <button type="button" className="min-h-11 text-sm text-danger" onClick={() => borrarModelo(modelo.id)} disabled={ocupado}>Quitar</button>
                </div>
                <div className="mt-3 flex gap-2 overflow-x-auto">
                  {modelo.fotos.map((foto) => (
                    <button key={foto.id} type="button" className="shrink-0" onClick={() => consultar(undefined, foto.id)} disabled={ocupado}>
                      <img src={`/api/laboratorio/foto/${foto.id}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
                      <span className="mt-1 block text-xs text-muted">Consultar</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <label className={secundario}>
                    Cámara
                    <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(evento) => subirFoto(modelo.id, evento.target.files?.[0])} />
                  </label>
                  <label className={secundario}>
                    Galería
                    <input className="sr-only" type="file" accept="image/*" onChange={(evento) => subirFoto(modelo.id, evento.target.files?.[0])} />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl bg-white p-4">
          <h2 className="text-lg font-semibold">Consultar una prenda</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            La búsqueda usa solo los modelos de {conjunto === 'calibracion' ? 'calibración' : 'evaluación'} que están en el catálogo. Las prendas de afuera no compiten. El trabajo pesado corre en este servidor, así la pantalla puede seguir respondiendo.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className={boton}>
              Fotografiar
              <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(evento) => consultar(evento.target.files?.[0])} />
            </label>
            <label className={secundario}>
              Elegir de la galería
              <input className="sr-only" type="file" accept="image/*" onChange={(evento) => consultar(evento.target.files?.[0])} />
            </label>
          </div>
          {ocupado && <p className="mt-4 text-sm" role="status">Procesando la foto. Podés seguir viendo el catálogo.</p>}

          {consulta && (
            <div className="mt-4">
              <div className="grid gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
                <img src={consulta.preview} alt="Fotografía consultada" className="h-28 w-full rounded-2xl object-cover sm:w-28" />
                <div>
                  <p className="text-sm font-medium">{consulta.sugerencia === 'coincidencia_fuerte' ? 'Hay un parecido destacado' : consulta.sugerencia === 'catalogo_vacio' ? 'Catálogo de prueba vacío' : consulta.sugerencia === 'prenda_nueva' ? 'Sin parecido suficiente' : 'Hay candidatos para revisar'}</p>
                  <p className="mt-1 text-sm leading-6">{consulta.motivo} Confirmá antes de dar la prueba por cerrada.</p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Decodificación</dt><dd className="font-semibold">{consulta.tiempos.decodificacionMs.toFixed(0)} ms</dd></div>
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Extracción</dt><dd className="font-semibold">{consulta.tiempos.extraccionMs.toFixed(0)} ms</dd></div>
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Búsqueda</dt><dd className="font-semibold">{consulta.tiempos.busquedaMs.toFixed(0)} ms</dd></div>
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Total</dt><dd className="font-semibold">{consulta.tiempos.totalMs.toFixed(0)} ms</dd></div>
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Memoria del proceso</dt><dd className="font-semibold">{consulta.tiempos.heapMb.toFixed(1)} MB</dd></div>
                <div className="rounded-2xl bg-[#F6F3FC] px-3 py-2"><dt>Cuadros de la pantalla</dt><dd className="font-semibold">{consulta.cuadros}</dd></div>
              </dl>
              <p className="mt-2 text-sm text-muted">Los cuadros indican que el navegador pudo seguir dibujando mientras esperaba al servidor.</p>
              <ul className="mt-4 grid gap-3">
                {consulta.candidatos.map((candidato, indice) => {
                  const vista = presentarConfirmacion(candidato.modeloId, cierre?.opcion ?? null, cierre?.listo ?? false, 'Es este modelo');
                  return (
                    <li key={candidato.modeloId} className="rounded-2xl border border-[#E4DEF5] p-3">
                      <div className="flex gap-3">
                        <img src={`/api/laboratorio/foto/${candidato.fotoId}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
                        <div className="min-w-0">
                          <p className="font-semibold">#{indice + 1} {candidato.nombre}</p>
                          <p className="text-sm">Similitud {(candidato.similitud * 100).toFixed(1)}%. No es una probabilidad.</p>
                          <p className="text-sm text-muted">{candidato.fotosAgrupadas} foto{candidato.fotosAgrupadas === 1 ? '' : 's'} de este modelo. {candidato.explicacion}</p>
                          <button
                            type="button"
                            className={`${vista.seleccionado || cierre === null ? boton : secundario} mt-2`}
                            onClick={() => confirmar(candidato.modeloId)}
                            disabled={vista.deshabilitado || ocupado}
                            aria-busy={vista.seleccionado && !cierre?.listo}
                            aria-pressed={vista.seleccionado}
                          >
                            {vista.texto}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className={`${ninguna.seleccionado ? boton : secundario} mt-3`}
                onClick={() => confirmar(null)}
                disabled={ninguna.deshabilitado || ocupado}
                aria-busy={ninguna.seleccionado && !cierre?.listo}
                aria-pressed={ninguna.seleccionado}
              >
                {ninguna.texto}
              </button>
            </div>
          )}
        </section>
      </div>

      {resumen && (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <CuadroResumen titulo="Resultados de calibración" datos={resumen.calibracion} tono="bg-[#EEEDF8]" />
          <CuadroResumen titulo="Resultados de evaluación" datos={resumen.evaluacion} tono="bg-[#FBF6EA]" />
        </div>
      )}
    </div>
  );
}
