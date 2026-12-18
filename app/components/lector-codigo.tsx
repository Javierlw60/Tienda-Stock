'use client';

import { useEffect, useRef, useState } from 'react';
import { guiaEnImagen, recorteDeGuia, unicoCodigo, type Rectangulo } from '@/lib/ventas/region-lectura';

type Controles = { stop: () => void };
type Marca = { rawValue: string };
type Detector = {
  detect: (fuente: CanvasImageSource) => Promise<Marca[]>;
};

export type ConfirmacionLectura = {
  titulo: string;
  detalle: string;
};

function interior(rect: DOMRect): Rectangulo {
  return { left: rect.left + 2, top: rect.top + 2, width: Math.max(0, rect.width - 4), height: Math.max(0, rect.height - 4) };
}

export function LectorCodigo({
  onCodigo,
  placeholder = 'Escanear o escribir el código',
  confirmacion = null,
}: {
  onCodigo: (codigo: string) => void;
  placeholder?: string;
  confirmacion?: ConfirmacionLectura | null;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const guia = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const controles = useRef<Controles | null>(null);
  const entrega = useRef(onCodigo);
  const ultimo = useRef({ codigo: '', cuando: 0 });
  const campo = useRef<HTMLInputElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [guiaCaja, setGuiaCaja] = useState<Rectangulo | null>(null);
  entrega.current = onCodigo;

  function liberar() {
    controles.current?.stop();
    controles.current = null;
    stream.current?.getTracks().forEach((pista) => pista.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }

  function entregar(codigo: string) {
    const limpio = codigo.replace(/\D/g, '');
    if (!limpio) return;
    const ahora = Date.now();
    if (ultimo.current.codigo === limpio && ahora - ultimo.current.cuando < 1600) {
      ultimo.current.cuando = ahora;
      return;
    }
    ultimo.current = { codigo: limpio, cuando: ahora };
    setMensaje(null);
    entrega.current(limpio);
    if (campo.current) campo.current.value = '';
  }

  function cerrar() {
    liberar();
    setAbierta(false);
    setGuiaCaja(null);
  }

  function colocarGuia() {
    const elemento = video.current;
    if (!elemento?.videoWidth) return;
    const caja = elemento.getBoundingClientRect();
    setGuiaCaja(guiaEnImagen(
      { left: 0, top: 0, width: caja.width, height: caja.height },
      elemento.videoWidth,
      elemento.videoHeight,
    ));
  }

  function recortar(): HTMLCanvasElement | null {
    const elemento = video.current;
    const marca = guia.current;
    const destino = lienzo.current;
    if (!elemento?.videoWidth || !marca || !destino) return null;
    const recorte = recorteDeGuia(elemento.getBoundingClientRect(), interior(marca.getBoundingClientRect()), elemento.videoWidth, elemento.videoHeight);
    if (!recorte) return null;
    destino.width = recorte.ancho;
    destino.height = recorte.alto;
    const contexto = destino.getContext('2d', { willReadFrequently: true });
    if (!contexto) return null;
    contexto.drawImage(elemento, recorte.x, recorte.y, recorte.ancho, recorte.alto, 0, 0, recorte.ancho, recorte.alto);
    return destino;
  }

  useEffect(() => () => {
    liberar();
  }, []);

  useEffect(() => {
    const alSalir = () => {
      liberar();
      setAbierta(false);
    };
    window.addEventListener('pagehide', alSalir);
    return () => window.removeEventListener('pagehide', alSalir);
  }, []);

  useEffect(() => {
    if (!abierta) return;
    const elemento = video.current;
    colocarGuia();
    elemento?.addEventListener('loadedmetadata', colocarGuia);
    elemento?.addEventListener('resize', colocarGuia);
    window.addEventListener('resize', colocarGuia);
    return () => {
      elemento?.removeEventListener('loadedmetadata', colocarGuia);
      elemento?.removeEventListener('resize', colocarGuia);
      window.removeEventListener('resize', colocarGuia);
    };
  }, [abierta]);

  useEffect(() => {
    const entrada = campo.current;
    let buffer = '';
    let anterior = 0;
    let inicio = 0;

    function onKey(evento: KeyboardEvent) {
      if (evento.target === entrada) return;
      const ahora = performance.now();
      if (evento.key === 'Enter') {
        const rapido = buffer.length >= 4 && ahora - inicio < buffer.length * 45;
        if (rapido && /^\d+$/.test(buffer)) {
          evento.preventDefault();
          entregar(buffer);
        }
        buffer = '';
        return;
      }
      if (!/^\d$/.test(evento.key)) {
        buffer = '';
        return;
      }
      if (anterior === 0 || ahora - anterior > 45) {
        buffer = evento.key;
        inicio = ahora;
      } else {
        buffer += evento.key;
        if (buffer.length >= 2) evento.preventDefault();
      }
      anterior = ahora;
    }

    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    if (!abierta) return;
    const elemento = video.current;
    const flujo = stream.current;
    if (!elemento || !flujo) return;
    let vigente = true;
    elemento.srcObject = flujo;

    async function leer() {
      if (!elemento) return;
      try {
        await elemento.play();
      } catch {
        if (vigente) setMensaje('No se pudo mostrar la cámara.');
        return;
      }
      colocarGuia();

      const Detector = (window as Window & { BarcodeDetector?: new (opciones: { formats: string[] }) => Detector }).BarcodeDetector;
      if (Detector) {
        const detector = new Detector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'] });
        const paso = async () => {
          if (!vigente || !stream.current) return;
          const cuadro = recortar();
          if (cuadro) {
            try {
              const marcas = await detector.detect(cuadro);
              const codigo = unicoCodigo(marcas.map((marca) => marca.rawValue));
              if (codigo) entregar(codigo);
              else if (marcas.length > 1) setMensaje('Hay más de un código en el recuadro. Acercá uno solo.');
            } catch {
              // Un cuadro incompleto no corta la lectura.
            }
          }
          if (vigente) window.requestAnimationFrame(() => void paso());
        };
        void paso();
        return;
      }

      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (!vigente) return;
        const mitadIzquierda = document.createElement('canvas');
        const mitadDerecha = document.createElement('canvas');
        const leer = (origen: HTMLCanvasElement) => new BrowserMultiFormatReader().decodeFromCanvas(origen).getText();
        const leerMitad = (origen: HTMLCanvasElement, destino: HTMLCanvasElement, desde: number, ancho: number) => {
          destino.width = ancho;
          destino.height = origen.height;
          destino.getContext('2d')?.drawImage(origen, desde, 0, ancho, origen.height, 0, 0, ancho, origen.height);
          return leer(destino);
        };
        const paso = () => {
          if (!vigente || !stream.current) return;
          const cuadro = recortar();
          if (cuadro) {
            const textos: string[] = [];
            const tomar = (leerZona: () => string) => {
              try { textos.push(leerZona()); } catch { /* Esta zona no tiene un código completo. */ }
            };
            tomar(() => leer(cuadro));
            const corte = Math.floor(cuadro.width / 2);
            if (corte >= 8) {
              tomar(() => leerMitad(cuadro, mitadIzquierda, 0, corte));
              tomar(() => leerMitad(cuadro, mitadDerecha, corte, cuadro.width - corte));
            }
            const codigo = unicoCodigo(textos);
            if (codigo) entregar(codigo);
            else if (textos.some((texto) => texto.replace(/\D/g, ''))) setMensaje('Hay más de un código en el recuadro. Acercá uno solo.');
          }
          if (vigente) window.requestAnimationFrame(paso);
        };
        paso();
      } catch {
        if (vigente) setMensaje('Este navegador no pudo leer con la cámara. Escribí el código o usá un lector.');
      }
    }

    void leer();
    return () => {
      vigente = false;
      controles.current?.stop();
      controles.current = null;
    };
  }, [abierta]);

  async function abrir() {
    setMensaje(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMensaje('Este navegador no abre la cámara. Escribí el código o usá un lector.');
      return;
    }
    const base = { facingMode: { ideal: 'environment' } };
    try {
      let flujo: MediaStream;
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { ...base, advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] },
        });
      } catch {
        flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: base });
      }
      const pista = flujo.getVideoTracks()[0];
      const capacidades = pista?.getCapabilities?.() as MediaTrackCapabilities & { focusMode?: string[] };
      if (pista && capacidades?.focusMode?.includes('continuous')) {
        await pista.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => undefined);
      }
      stream.current = flujo;
      setAbierta(true);
    } catch (error) {
      const nombre = error instanceof DOMException ? error.name : '';
      if (nombre === 'NotAllowedError' || nombre === 'PermissionDeniedError') {
        setMensaje('La cámara no tiene permiso. Podés escribir el código o usar un lector.');
        return;
      }
      setMensaje('No se pudo abrir la cámara. El ingreso manual sigue disponible.');
    }
  }

  return (
    <div className="min-w-0">
      <div className="flex gap-2">
        <input
          ref={campo}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          aria-label={placeholder}
          onKeyDown={(evento) => {
            if (evento.key !== 'Enter') return;
            evento.preventDefault();
            entregar(evento.currentTarget.value);
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm"
        />
        <button
          type="button"
          onClick={() => (abierta ? cerrar() : void abrir())}
          className="min-h-11 shrink-0 rounded-full bg-[#32275F] px-4 text-sm font-semibold text-white"
        >
          {abierta ? 'Cerrar' : 'Cámara'}
        </button>
      </div>
      <canvas ref={lienzo} className="hidden" />
      {abierta ? (
        <div className="fixed inset-0 z-[70] flex flex-col bg-black" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))', paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
          <div className="flex items-center justify-between gap-3 px-3 py-1 text-white">
            <p className="text-sm font-medium">Ubicá el código de barras dentro del recuadro</p>
            <button type="button" onClick={cerrar} className="min-h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-[#32275F]">Cerrar</button>
          </div>
          <div className="relative min-h-0 flex-1">
            <video ref={video} muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
            {guiaCaja ? (
              <div
                ref={guia}
                className="pointer-events-none absolute rounded-2xl border-2 border-white shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]"
                style={{ left: guiaCaja.left, top: guiaCaja.top, width: guiaCaja.width, height: guiaCaja.height }}
              />
            ) : null}
            {confirmacion ? (
              <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white px-3 py-2 text-[#1B1840] shadow-lg">
                <p className="text-sm font-semibold">{confirmacion.titulo}</p>
                <p className="text-sm">{confirmacion.detalle}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {mensaje ? <p role="alert" className="mt-2 text-sm text-[#8E2424]">{mensaje}</p> : null}
      {!abierta && confirmacion ? (
        <p className="mt-2 rounded-xl bg-[#E7E2FF] px-3 py-2 text-sm text-[#32275F]">
          <strong className="font-semibold">{confirmacion.titulo}</strong>
          <span className="block">{confirmacion.detalle}</span>
        </p>
      ) : null}
    </div>
  );
}
