'use client';

import { useState } from 'react';
import type { ProductoPublico } from '@/lib/vidriera/leer';
import { enlaceWhatsapp, etiquetaDisponibilidad, textoConsulta } from '@/lib/vidriera/texto';

export function Consulta({ producto, whatsapp }: { producto: ProductoPublico; whatsapp: string }) {
  const inicial = producto.variantes.find((variante) => variante.estado !== 'agotado') ?? producto.variantes[0] ?? null;
  const [elegida, setElegida] = useState(inicial ? clave(inicial.talle, inicial.color) : '');
  const variante = producto.variantes.find((item) => clave(item.talle, item.color) === elegida) ?? null;
  const enlace = enlaceWhatsapp(whatsapp, textoConsulta(producto.nombre, variante?.talle, variante?.color));

  return (
    <div className="mt-3">
      {producto.variantes.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {producto.variantes.map((item) => {
            const id = clave(item.talle, item.color);
            const activa = id === elegida;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={activa}
                onClick={() => setElegida(id)}
                className={`min-h-11 rounded-full border px-3 text-sm ${activa ? 'border-ink bg-ink text-white' : 'border-line bg-white'}`}
              >
                <span className="font-medium">{[item.talle, item.color].filter(Boolean).join(' · ') || 'Único'}</span>
                <span className={activa ? 'text-white/80' : 'text-muted'}>
                  {' · '}
                  {etiquetaDisponibilidad(item.estado)}
                  {typeof item.cantidad === 'number' ? ` ${item.cantidad}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      {enlace ? (
        <a href={enlace} className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#128C7E] px-5 text-sm font-semibold text-white md:w-auto">
          Consultar por WhatsApp
        </a>
      ) : (
        <p className="mt-3 text-sm text-muted">Este comercio todavía no publicó un WhatsApp de consulta.</p>
      )}
    </div>
  );
}

function clave(talle?: string, color?: string) {
  return `${talle ?? ''}::${color ?? ''}`;
}
