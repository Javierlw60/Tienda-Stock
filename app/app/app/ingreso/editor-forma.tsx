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
        const inicio = Date.now();
        while (!controlador.signal.aborted && Date.now() - inicio < 120_000) {
          await new Promise((resolver) => window.setTimeout(resolver, 1500));
          const estado = await fetch(`/api/forma/trabajos/${trabajo.trabajoId}`, { cache: 'no-store', signal: controlador.signal });
          const actual = (await estado.json()) as { estado?: string; error?: string; mascara?: string };
          if (actual.estado === 'listo' && actual.mascara) return bytesDe(actual.mascara);
          if (actual.estado === 'error' || actual.estado === 'cancelado') throw new Error(actual.error || 'No se pudo quitar el fondo. Podés usar la fotografía original.');
        }
        return null;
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
        <span id="medida" />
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
            <div className={estilos.par}>
              <button id="deshacer" type="button">Deshacer</button>
              <button id="rehacer" type="button">Rehacer</button>
            </div>
            <div className={estilos.grupo}>
              <button type="button" data-v="result">Resultado</button>
              <button type="button" data-v="compare">Comparar</button>
              <button type="button" data-v="source">Original</button>
            </div>
            <button id="contorno" type="button">Contorno</button>
          </div>
          <div className={estilos.escenario}>
            <canvas id="pantalla" className={estilos.pantalla} />
            <div id="aviso" className={estilos.aviso} />
            <div id="lados" className={estilos.lados} hidden>
              <span>Original</span>
              <span>Edición</span>
            </div>
            <div id="ocupado" className={estilos.ocupado} hidden />
            <div id="cursor" className={estilos.cursor} />
            <div className={estilos.zoom}>
              <button id="alejar" type="button">−</button>
              <button id="porcentaje" type="button">100%</button>
              <button id="acercar" type="button">+</button>
            </div>
          </div>
        </div>
        <aside className={estilos.panel}>
          <section className={estilos.bloque}>
            <h2>Corrección</h2>
            <div className={estilos.herramientas}>
              <button type="button" data-t="move">Mover</button>
              <button type="button" data-t="paint">Recuperar</button>
              <button type="button" data-t="erase">Borrar</button>
              <button id="izquierda" type="button">Izquierda</button>
              <button id="derecha" type="button">Derecha</button>
              <button id="centrar" type="button">Centrar</button>
            </div>
            <label className={estilos.etiqueta} htmlFor="pincel">
              Pincel <output id="pincelValor">28 px</output>
            </label>
            <input id="pincel" className={estilos.rango} type="range" min="4" max="180" defaultValue="28" />
            <label className={estilos.etiqueta} htmlFor="margen">
              Margen <output id="margenValor">8 %</output>
            </label>
            <input id="margen" className={estilos.rango} type="range" min="0" max="40" defaultValue="8" />
            <button id="restablecer" className={estilos.secundario} type="button">
              Restablecer selección
            </button>
            <p id="advertencia" className={estilos.advertencia} hidden />
          </section>
          <section className={estilos.bloque}>
            <h2>Fondo</h2>
            <div className={estilos.fondos}>
              <button type="button" data-bg="white">
                <span className={estilos.muestra} />
                Blanco
              </button>
              <button type="button" data-bg="transparent">
                <span className={`${estilos.muestra} ${estilos.transparente}`} />
                Transparente
              </button>
              <button type="button" data-bg="original">
                <span className={estilos.muestra} />
                Original
              </button>
            </div>
          </section>
        </aside>
      </div>
      <p id="toast" className={estilos.toast} hidden />
    </div>
  );
}
