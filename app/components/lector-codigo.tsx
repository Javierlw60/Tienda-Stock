'use client';

import { useEffect, useRef, useState } from 'react';

type Controles = { stop: () => void };
type Detector = {
  detect: (fuente: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};

export function LectorCodigo({
  onCodigo,
  placeholder = 'Escanear o escribir el código',
}: {
  onCodigo: (codigo: string) => void;
  placeholder?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const controles = useRef<Controles | null>(null);
  const entrega = useRef(onCodigo);
  const ultimo = useRef({ codigo: '', cuando: 0 });
  const campo = useRef<HTMLInputElement>(null);
  const [abierta, setAbierta] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  entrega.current = onCodigo;

  function entregar(codigo: string) {
    const limpio = codigo.replace(/\D/g, '');
    if (!limpio) return;
    const ahora = Date.now();
    if (ultimo.current.codigo === limpio && ahora - ultimo.current.cuando < 1200) return;
    ultimo.current = { codigo: limpio, cuando: ahora };
    setMensaje(null);
    entrega.current(limpio);
    if (campo.current) campo.current.value = '';
  }

  function cerrar() {
    controles.current?.stop();
    controles.current = null;
    stream.current?.getTracks().forEach((pista) => pista.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setAbierta(false);
  }

  useEffect(() => () => {
    controles.current?.stop();
    stream.current?.getTracks().forEach((pista) => pista.stop());
  }, []);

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

      const Detector = (window as Window & { BarcodeDetector?: new (opciones: { formats: string[] }) => Detector }).BarcodeDetector;
      if (Detector) {
        const detector = new Detector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'] });
        const paso = async () => {
          if (!vigente || !stream.current) return;
          try {
            const marcas = await detector.detect(elemento);
            const valor = marcas.find((marca) => marca.rawValue)?.rawValue ?? '';
            if (valor.replace(/\D/g, '')) {
              vigente = false;
              entregar(valor);
              cerrar();
              return;
            }
          } catch {
            // Un cuadro incompleto no corta la lectura.
          }
          if (vigente) window.requestAnimationFrame(() => void paso());
        };
        void paso();
        return;
      }

      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (!vigente) return;
        const lector = new BrowserMultiFormatReader();
        controles.current = await lector.decodeFromVideoElement(elemento, (resultado) => {
          const valor = resultado?.getText() ?? '';
          if (!vigente || !valor.replace(/\D/g, '')) return;
          vigente = false;
          entregar(valor);
          cerrar();
        });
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
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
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
      {abierta ? (
        <div className="mt-2 overflow-hidden rounded-2xl bg-black">
          <video ref={video} muted playsInline className="max-h-56 w-full bg-black object-contain" />
        </div>
      ) : null}
      {mensaje ? <p role="alert" className="mt-2 text-sm text-[#8E2424]">{mensaje}</p> : null}
    </div>
  );
}
