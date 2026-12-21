'use client';

import { useEffect, useRef, useState } from 'react';

const MIN = 1;
const MAX = 4;

function limitar(valor: number) {
  return Math.min(MAX, Math.max(MIN, Math.round(valor * 100) / 100));
}

export function FotoAmpliable({
  src,
  amplia,
  alt,
  className,
  marcoClassName,
}: {
  src: string;
  amplia?: string | null;
  alt: string;
  className?: string;
  marcoClassName?: string;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`group block ${marcoClassName ?? 'relative'}`}
        aria-haspopup="dialog"
        aria-label={`Ampliar foto de ${alt}`}
        onClick={(evento) => {
          evento.preventDefault();
          evento.stopPropagation();
          setAbierto(true);
        }}
      >
        {/* URL firmada o archivo local de la previsualización. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} draggable={false} className={className} />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full bg-[#1A1A1A]/70 text-white" aria-hidden="true">
          <Lupa />
        </span>
      </button>
      {abierto && <Visor src={amplia || src} alt={alt} onClose={() => setAbierto(false)} />}
    </>
  );
}

function Visor({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const dialogo = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const escenario = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef(onClose);
  const escalaRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ tipo: 'mover' | 'pellizco'; distancia: number; escala: number; x: number; y: number; pan: { x: number; y: number } } | null>(null);
  const ultimoToque = useRef(0);
  const [escala, setEscala] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  cerrarRef.current = onClose;

  function aplicarEscala(valor: number) {
    const siguiente = limitar(valor);
    escalaRef.current = siguiente;
    setEscala(siguiente);
    if (siguiente === 1) {
      panRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
    }
  }

  function mover(x: number, y: number) {
    if (escalaRef.current <= 1) return;
    const tope = 420 * (escalaRef.current - 1);
    const siguiente = { x: Math.max(-tope, Math.min(tope, x)), y: Math.max(-tope, Math.min(tope, y)) };
    panRef.current = siguiente;
    setPan(siguiente);
  }

  useEffect(() => {
    const scroll = window.scrollY;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrar.current?.focus();
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        cerrarRef.current();
        return;
      }
      if (evento.key !== 'Tab' || !dialogo.current) return;
      const nodos = [...dialogo.current.querySelectorAll<HTMLElement>('button')];
      if (nodos.length === 0) return;
      const primero = nodos[0];
      const ultimo = nodos[nodos.length - 1];
      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
      window.scrollTo(0, scroll);
      anterior?.focus();
    };
  }, []);

  useEffect(() => {
    const nodo = escenario.current;
    if (!nodo) return;
    const rueda = (evento: WheelEvent) => {
      evento.preventDefault();
      aplicarEscala(escalaRef.current + (evento.deltaY < 0 ? 0.25 : -0.25));
    };
    nodo.addEventListener('wheel', rueda, { passive: false });
    return () => nodo.removeEventListener('wheel', rueda);
  }, []);

  function alBajar(evento: React.PointerEvent<HTMLDivElement>) {
    evento.currentTarget.setPointerCapture(evento.pointerId);
    punteros.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      gesto.current = {
        tipo: 'pellizco',
        distancia: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        escala: escalaRef.current,
        x: evento.clientX,
        y: evento.clientY,
        pan: panRef.current,
      };
      return;
    }
    gesto.current = { tipo: 'mover', distancia: 0, escala: escalaRef.current, x: evento.clientX, y: evento.clientY, pan: panRef.current };
  }

  function alMover(evento: React.PointerEvent<HTMLDivElement>) {
    if (!punteros.current.has(evento.pointerId) || !gesto.current) return;
    punteros.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (gesto.current.tipo === 'pellizco' && punteros.current.size >= 2) {
      const [a, b] = [...punteros.current.values()];
      const distancia = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      aplicarEscala(gesto.current.escala * (distancia / gesto.current.distancia));
      return;
    }
    if (gesto.current.tipo === 'mover' && escalaRef.current > 1) {
      mover(gesto.current.pan.x + evento.clientX - gesto.current.x, gesto.current.pan.y + evento.clientY - gesto.current.y);
    }
  }

  function alSoltar(evento: React.PointerEvent<HTMLDivElement>) {
    const inicio = punteros.current.get(evento.pointerId);
    punteros.current.delete(evento.pointerId);
    if (punteros.current.size === 0 && inicio && gesto.current?.tipo === 'mover') {
      const recorrido = Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y);
      const ahora = Date.now();
      if (recorrido < 8 && ahora - ultimoToque.current < 280) aplicarEscala(escalaRef.current > 1 ? 1 : 2);
      if (recorrido < 8) ultimoToque.current = ahora;
    }
    if (punteros.current.size < 2) gesto.current = null;
  }

  return (
    <div
      ref={dialogo}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ampliada de ${alt}`}
      data-visor="abierto"
      translate="no"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414] p-3 notranslate"
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) onClose();
      }}
    >
      <button ref={cerrar} type="button" className="absolute right-3 top-3 min-h-11 min-w-11 rounded-full bg-white/10 px-4 text-sm font-medium text-white" onClick={onClose}>
        Cerrar foto
      </button>
      <div
        ref={escenario}
        className="flex h-full w-full touch-none items-center justify-center overflow-hidden"
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="max-h-[82vh] max-w-[94vw] object-contain select-none"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${escala})` }}
        />
      </div>
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
        <button type="button" className="min-h-11 min-w-11 rounded-full bg-white/10 px-4 text-sm text-white" onClick={() => aplicarEscala(escala - 0.5)}>
          Alejar
        </button>
        <button type="button" className="min-h-11 rounded-full bg-white/10 px-4 text-sm text-white" onClick={() => aplicarEscala(1)}>
          Tamaño real
        </button>
        <button type="button" className="min-h-11 min-w-11 rounded-full bg-white/10 px-4 text-sm text-white" onClick={() => aplicarEscala(escala + 0.5)}>
          Acercar
        </button>
      </div>
    </div>
  );
}

function Lupa() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
      <circle cx="6" cy="6" r="3.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8.7 8.7 12 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
