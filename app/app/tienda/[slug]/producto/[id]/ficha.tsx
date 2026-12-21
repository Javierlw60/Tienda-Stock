'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ProductoPublico } from '@/lib/vidriera/leer';
import type { EstadoVidriera } from '@/lib/vidriera/texto';
import { MarcaDisponibilidad } from '../../../marca';
import { Consulta } from './consulta';
import { VolverAdministracion } from '../../../volver-administracion';

export function Ficha({
  slug,
  tienda,
  producto,
  precio,
  reposicion,
  agotados,
  whatsapp,
}: {
  slug: string;
  tienda: string;
  producto: ProductoPublico;
  precio: string | null;
  reposicion: string | null;
  agotados: string | null;
  whatsapp: string;
}) {
  const [abierta, setAbierta] = useState<string | null>(null);

  useEffect(() => {
    if (!abierta) return;
    function cerrar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAbierta(null);
    }
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [abierta]);

  return (
    <main className="bg-white text-ink md:min-h-screen">
      <div className="mx-auto flex h-dvh w-full max-w-5xl flex-col md:h-auto md:min-h-screen md:px-6 md:py-4">
        <div className="flex h-11 shrink-0 items-center justify-between gap-3 px-3 md:px-0">
          <Link href={`/tienda/${slug}`} className="inline-flex min-h-11 items-center text-sm font-medium text-muted">
            ← {tienda}
          </Link>
          <VolverAdministracion compacto />
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:grid md:flex-none md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-start md:gap-8">
          <Galeria slug={slug} nombre={producto.nombre} fotos={producto.fotos} onAmpliar={setAbierta} />
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:overflow-visible md:px-0 md:py-0">
            <p className="text-xs text-muted" translate="no">{producto.categoria}</p>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl" translate="no">{producto.nombre}</h1>
              {precio ? <p className="text-xl font-semibold" translate="no">{precio}</p> : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <MarcaDisponibilidad estado={producto.estado as EstadoVidriera} />
              {reposicion ? <span className="inline-flex rounded-full bg-[#E7F1FA] px-2 py-0.5 text-xs font-medium text-[#1F4E79]">{reposicion}</span> : null}
            </div>
            {producto.descripcion ? <p className="mt-3 text-sm leading-6 text-muted">{producto.descripcion}</p> : null}
            {agotados ? <p className="mt-2 text-sm text-muted">Sin stock: {agotados}.</p> : null}
            <Consulta producto={producto} whatsapp={whatsapp} />
          </div>
        </div>
      </div>
      {abierta ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#1b1840]/92" role="dialog" aria-modal="true" aria-label={`Foto de ${producto.nombre}`}>
          <button type="button" className="min-h-11 self-end px-4 text-sm font-semibold text-white" onClick={() => setAbierta(null)}>
            Cerrar
          </button>
          <button type="button" className="min-h-0 w-full flex-1" aria-label="Cerrar foto" onClick={() => setAbierta(null)}>
            <img src={`/tienda/${slug}/foto/${abierta}`} alt={producto.nombre} className="h-full w-full object-contain" />
          </button>
        </div>
      ) : null}
    </main>
  );
}

function Galeria({ slug, nombre, fotos, onAmpliar }: { slug: string; nombre: string; fotos: string[]; onAmpliar: (foto: string) => void }) {
  if (fotos.length === 0) {
    return <span className="grid h-[42dvh] place-items-center bg-[#F3F1FA] text-sm text-muted md:h-[28rem] md:rounded-3xl">Sin foto</span>;
  }
  return (
    <div className="h-[42dvh] shrink-0 bg-[#F3F1FA] md:h-[min(70dvh,40rem)] md:rounded-3xl">
      <div className="flex h-full snap-x snap-mandatory overflow-x-auto">
        {fotos.map((foto, indice) => (
          <button
            key={foto}
            type="button"
            className="h-full min-w-full shrink-0 snap-center"
            onClick={() => onAmpliar(foto)}
            aria-label={fotos.length > 1 ? `Ampliar foto ${indice + 1} de ${nombre}` : `Ampliar foto de ${nombre}`}
          >
            <img src={`/tienda/${slug}/foto/${foto}`} alt={indice === 0 ? nombre : ''} className="h-full w-full object-contain" />
          </button>
        ))}
      </div>
    </div>
  );
}
