'use client';

import { useState, type ReactNode } from 'react';

export function Comprobante({ children }: { children: ReactNode }) {
  const [ancho, setAncho] = useState<'80mm' | '58mm'>('80mm');

  return (
    <div style={{ ['--ticket' as string]: ancho }}>
      <style>{`
        @media print {
          html, body, body > div, body > div > div, main {
            height: auto !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
          }
          aside, nav, header, .no-imprimir { display: none !important; }
          .comprobante { width: var(--ticket); max-width: var(--ticket); margin: 0; padding: 0; box-shadow: none; }
        }
      `}</style>
      <div className="no-imprimir mb-4 flex flex-wrap items-center justify-between gap-3">
        <a href="/app/ventas/historial" className="inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">Historial</a>
        <div className="flex items-center gap-2">
          <label className="text-sm" htmlFor="ancho-ticket">Ancho</label>
          <select id="ancho-ticket" value={ancho} onChange={(evento) => setAncho(evento.target.value as '80mm' | '58mm')} className="min-h-11 rounded-xl border border-line bg-white px-3">
            <option value="80mm">80 mm</option>
            <option value="58mm">58 mm</option>
          </select>
          <button type="button" onClick={() => window.print()} className="min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-semibold text-white">Imprimir</button>
        </div>
      </div>
      <div className="mx-auto" style={{ width: ancho, maxWidth: '100%' }}>{children}</div>
      <p className="no-imprimir mx-auto mt-3 max-w-xl text-center text-xs leading-5 text-muted">
        La impresión usa el diálogo del navegador. El ancho prepara el ticket para una térmica de 58 o 80 mm.
      </p>
    </div>
  );
}
