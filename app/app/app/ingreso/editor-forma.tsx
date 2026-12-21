'use client';

import { useEffect, useRef } from 'react';
import estilos from './editor-forma.module.css';
import { montarEditor, type RecetaEditor } from './editor-motor';

function bytesDe(base64: string) {
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

async function errorDe(respuesta: Response) {
  const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string } | null;
  return cuerpo?.error || 'No se pudo completar la edición';
}

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EditorForma({
  archivo,
  clave,
  onAplicar,
  onCancelar,
}: {
  archivo: File;
  clave: string;
  onAplicar: (activoId: string, revisionId: string, vista: string) => void;
  onCancelar: () => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const aplicarRef = useRef(onAplicar);
  const cancelarRef = useRef(onCancelar);
  aplicarRef.current = onAplicar;
  cancelarRef.current = onCancelar;

  useEffect(() => {
    const nodo = raiz.current;
    if (!nodo) return;
    let trabajoId = '';
    const controlador = new AbortController();
    const motor = montarEditor(nodo, {
      archivo,
      cancelar: () => cancelarRef.current(),
      segmentar: async () => {
        const datos = new FormData();
        datos.set('clave', clave);
        datos.set('archivo', archivo);
        const alta = await fetch('/api/forma/activos', { method: 'POST', body: datos, cache: 'no-store' });
        if (!alta.ok) throw new Error(await errorDe(alta));
        const reservado = (await alta.json()) as { activoId: string; hash: string };
        nodo.dataset.activo = reservado.activoId;
        nodo.dataset.hash = reservado.hash;
        const pedido = await fetch(`/api/forma/activos/${reservado.activoId}/segmentar`, { method: 'POST', cache: 'no-store' });
        const trabajo = (await pedido.json().catch(() => null)) as { trabajoId?: string; error?: string } | null;
        if (!pedido.ok || !trabajo?.trabajoId) throw new Error(trabajo?.error || 'No se pudo quitar el fondo');
        trabajoId = trabajo.trabajoId;
        const basePedido = fetch(`/api/forma/activos/${reservado.activoId}/base`, { cache: 'no-store', signal: controlador.signal });
        const inicio = Date.now();
        let mascara: Uint8Array | null = null;
        while (!controlador.signal.aborted && Date.now() - inicio < 120_000) {
          await new Promise((resolver) => window.setTimeout(resolver, 1500));
          const estado = await fetch(`/api/forma/trabajos/${trabajo.trabajoId}`, { cache: 'no-store', signal: controlador.signal });
          const actual = (await estado.json()) as { estado?: string; error?: string; mascara?: string };
          if (actual.estado === 'listo' && actual.mascara) {
            mascara = bytesDe(actual.mascara);
            break;
          }
          if (actual.estado === 'error' || actual.estado === 'cancelado') throw new Error(actual.error || 'No se pudo quitar el fondo. Podés usar la fotografía original.');
        }
        let base: Blob | null = null;
        try {
          const respuestaBase = await basePedido;
          if (respuestaBase.ok) base = await respuestaBase.blob();
        } catch {
          base = null;
        }
        return { mascara, base };
      },
      aplicar: async (receta: RecetaEditor) => {
        const datos = new FormData();
        datos.set('fondo', receta.fondo);
        datos.set('giro', String(receta.giro));
        datos.set('centrado', receta.centrado ? '1' : '0');
        datos.set('margen', String(receta.margen));
        datos.set('ancho', String(receta.ancho));
        datos.set('alto', String(receta.alto));
        if (receta.mascara) datos.set('mascara', receta.mascara, 'mascara.png');
        const respuesta = await fetch(`/api/forma/activos/${nodo.dataset.activo}/revision`, {
          method: 'PUT',
          headers: { 'If-Match': nodo.dataset.hash ?? '' },
          body: datos,
          cache: 'no-store',
        });
        if (!respuesta.ok) throw new Error(await errorDe(respuesta));
        const revisionId = respuesta.headers.get('X-Revision-Id');
        if (!revisionId || !nodo.dataset.activo) throw new Error('No se confirmó la edición');
        aplicarRef.current(nodo.dataset.activo, revisionId, URL.createObjectURL(await respuesta.blob()));
      },
    });
    return () => {
      controlador.abort();
      if (trabajoId) void fetch(`/api/forma/trabajos/${trabajoId}`, { method: 'DELETE', cache: 'no-store' });
      motor.cerrar();
    };
  }, [archivo, clave]);

  return (
    <div ref={raiz} className={estilos.editor}>
      <header className={estilos.cabeza}>
        <strong className={estilos.marca}>Forma</strong>
        <span id="medida" className={estilos.medida} />
        <i />
        <div className={estilos.atajos}>
          <button type="button" data-historial="deshacer" aria-label="Deshacer">
            <Icono d="M9 14 4 9l5-5" />
            <span className={estilos.nombre}>Deshacer</span>
          </button>
          <button type="button" data-historial="rehacer" aria-label="Rehacer">
            <Icono d="m15 14 5-5-5-5" />
            <span className={estilos.nombre}>Rehacer</span>
          </button>
        </div>
        <i />
        <button id="cancelar" type="button" className={estilos.secundario}>
          Cancelar
        </button>
        <button id="aplicar" type="button" className={estilos.principal}>
          Aplicar cambios
        </button>
      </header>
      <div className={estilos.cuerpo}>
        <div className={estilos.mesa}>
          <div className={estilos.barra}>
            <div className={estilos.fila}>
              <div className={estilos.par}>
                <button type="button" data-historial="deshacer" aria-label="Deshacer">
                  <Icono d="M9 14 4 9l5-5" />
                  <span className={estilos.nombre}>Deshacer</span>
                </button>
                <button type="button" data-historial="rehacer" aria-label="Rehacer">
                  <Icono d="m15 14 5-5-5-5" />
                  <span className={estilos.nombre}>Rehacer</span>
                </button>
              </div>
            </div>
            <div className={estilos.fila}>
              <div className={estilos.grupo}>
                <button type="button" data-v="result">Resultado</button>
                <button type="button" data-v="compare">Comparar</button>
                <button type="button" data-v="source">Original</button>
                <button id="contorno" type="button">Contorno</button>
              </div>
            </div>
          </div>
          <div className={estilos.escenario}>
            <canvas id="pantalla" className={estilos.pantalla} />
            <div id="lados" className={estilos.lados} hidden>
              <span>Original</span>
              <span>Edición</span>
            </div>
            <div id="ocupado" className={estilos.ocupado} hidden />
            <div id="cursor" className={estilos.cursor} />
          </div>
        </div>
        <aside className={estilos.panel}>
          <section className={estilos.bloque}>
            <h2>
              <span>Corrección</span>
              <span className={estilos.zoom}>
                <button id="alejar" type="button" aria-label="Alejar" translate="no">−</button>
                <button id="porcentaje" type="button" aria-label="Restablecer vista">100%</button>
                <button id="acercar" type="button" aria-label="Acercar">+</button>
              </span>
            </h2>
            <div className={estilos.herramientas}>
              <button type="button" data-t="move" aria-label="Mover vista" aria-pressed="true">
                <Icono d="M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4" />
                <span className={estilos.nombre}>Vista</span>
              </button>
              <button type="button" data-t="paint" aria-label="Recuperar zona" aria-pressed="false">
                <Icono d="M4 20c4-1 6-4 7-8 2 1 5 1 8-2-3 6-6 9-11 10H4z" />
                <span className={estilos.nombre}>Recuperar</span>
              </button>
              <button type="button" data-t="erase" aria-label="Borrar zona" aria-pressed="false">
                <Icono d="M4 16 14 6l4 4-10 10H4v-4zM9 21h11" />
                <span className={estilos.nombre}>Borrar</span>
              </button>
              <button id="izquierda" type="button" aria-label="Girar a la izquierda">
                <Icono d="M4 10a8 8 0 1 1 2 6M4 10V5M4 10h5" />
                <span className={estilos.nombre}>Izquierda</span>
              </button>
              <button id="derecha" type="button" aria-label="Girar a la derecha">
                <Icono d="M20 10a8 8 0 1 0-2 6M20 10V5M20 10h-5" />
                <span className={estilos.nombre}>Derecha</span>
              </button>
              <button id="centrar" type="button" aria-label="Centrar producto" aria-pressed="false">
                <Icono d="M12 4v16M4 12h16M9 9l3-3 3 3M9 15l3 3 3-3" />
                <span className={estilos.nombre}>Centrar</span>
              </button>
            </div>
            <div id="pincelFila" hidden>
              <label className={estilos.etiqueta} htmlFor="pincel">
                Tamaño del pincel <output id="pincelValor">28 px</output>
              </label>
              <input id="pincel" className={estilos.rango} type="range" min="4" max="180" defaultValue="28" />
            </div>
            <label className={estilos.etiqueta} htmlFor="margen">
              Margen <output id="margenValor">8 %</output>
            </label>
            <input id="margen" className={estilos.rango} type="range" min="0" max="40" defaultValue="8" />
            <button id="restablecer" className={estilos.secundario} type="button" aria-label="Volver a la máscara automática">
              Restablecer selección
            </button>
            <p id="advertencia" className={estilos.advertencia} hidden />
            <p id="toast" className={estilos.toast} hidden />
          </section>
          <section className={estilos.bloque}>
            <h2>Fondo</h2>
            <div className={estilos.fondos}>
              <button type="button" data-bg="white" aria-label="Fondo blanco">
                <span className={estilos.muestra} />
                <span className={estilos.nombre}>Blanco</span>
              </button>
              <button type="button" data-bg="transparent" aria-label="Fondo transparente">
                <span className={`${estilos.muestra} ${estilos.transparente}`} />
                <span className={estilos.nombre}>Transparente</span>
              </button>
              <button type="button" data-bg="original" aria-label="Fondo original">
                <span className={estilos.muestra} />
                <span className={estilos.nombre}>Original</span>
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
