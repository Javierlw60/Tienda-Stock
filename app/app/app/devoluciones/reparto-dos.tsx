'use client';

import { useEffect, useState } from 'react';
import type { Medio } from '@/lib/devoluciones/reparto';
import {
  indiceDeslizador,
  leerCentavosExactos,
  partirDosMedios,
  posicionesDeslizador,
  textoDesdeCentavos,
} from '@/lib/devoluciones/reparto-dos';
import { nombreMedio, pesosVisible } from '@/lib/ventas/dinero';

const MEDIOS: Medio[] = ['efectivo', 'debito', 'credito', 'transferencia', 'billetera_virtual'];

export function RepartoDosMedios({
  totalCentavos,
  primero,
  segundo,
  onCambiarMedio,
  onCambiarImportes,
  onRestablecer,
}: {
  totalCentavos: number;
  primero: { medio: Medio; importe: string };
  segundo: { medio: Medio; importe: string };
  onCambiarMedio: (indice: 0 | 1, medio: Medio) => void;
  onCambiarImportes: (primero: string, segundo: string) => void;
  onRestablecer: () => void;
}) {
  const segundoActual = leerCentavosExactos(segundo.importe) ?? 0;
  const partes = partirDosMedios(totalCentavos, segundoActual);
  const posiciones = posicionesDeslizador(totalCentavos, primero.medio, segundo.medio);
  const indice = indiceDeslizador(posiciones, partes.segundo);
  const [borradorPrimero, setBorradorPrimero] = useState(primero.importe);
  const [borradorSegundo, setBorradorSegundo] = useState(segundo.importe);

  useEffect(() => {
    setBorradorPrimero(primero.importe);
    setBorradorSegundo(segundo.importe);
  }, [primero.importe, segundo.importe]);

  function aplicarSegundo(centavosSegundo: number) {
    const siguiente = partirDosMedios(totalCentavos, centavosSegundo);
    onCambiarImportes(textoDesdeCentavos(siguiente.primero), textoDesdeCentavos(siguiente.segundo));
  }

  function confirmarManual(lado: 'primero' | 'segundo', texto: string) {
    const leido = leerCentavosExactos(texto);
    if (leido === null) {
      setBorradorPrimero(primero.importe);
      setBorradorSegundo(segundo.importe);
      return;
    }
    if (lado === 'primero') aplicarSegundo(totalCentavos - leido);
    else aplicarSegundo(leido);
  }

  const nombrePrimero = nombreMedio(primero.medio);
  const nombreSegundo = nombreMedio(segundo.medio);

  return (
    <div className="grid min-w-0 gap-3 rounded-2xl bg-[#F4F1FA] p-3">
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0 text-sm font-medium">
          Primer medio
          <select
            aria-label="Medio de reintegro 1"
            className="mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-white px-3"
            value={primero.medio}
            onChange={(evento) => onCambiarMedio(0, evento.target.value as Medio)}
          >
            {MEDIOS.map((medio) => (
              <option key={medio} value={medio}>{nombreMedio(medio)}</option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">
          Segundo medio
          <select
            aria-label="Medio de reintegro 2"
            className="mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-white px-3"
            value={segundo.medio}
            onChange={(evento) => onCambiarMedio(1, evento.target.value as Medio)}
          >
            {MEDIOS.map((medio) => (
              <option key={medio} value={medio}>{nombreMedio(medio)}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="min-w-0">
          <span className="block text-sm font-semibold">{nombrePrimero}</span>
          <input
            aria-label="Importe de reintegro 1"
            inputMode="decimal"
            className="mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-white px-3"
            value={borradorPrimero}
            onChange={(evento) => setBorradorPrimero(evento.target.value)}
            onBlur={(evento) => confirmarManual('primero', evento.target.value)}
          />
        </label>
        <label className="min-w-0 text-right">
          <span className="block text-sm font-semibold">{nombreSegundo}</span>
          <input
            aria-label="Importe de reintegro 2"
            inputMode="decimal"
            className="mt-1 min-h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-white px-3 text-right"
            value={borradorSegundo}
            onChange={(evento) => setBorradorSegundo(evento.target.value)}
            onBlur={(evento) => confirmarManual('segundo', evento.target.value)}
          />
        </label>
      </div>
      <input
        aria-label={`Distribuir el reintegro entre ${nombrePrimero} y ${nombreSegundo}`}
        aria-valuemin={0}
        aria-valuemax={Math.max(posiciones.length - 1, 0)}
        aria-valuenow={indice}
        aria-valuetext={`${nombrePrimero} ${pesosVisible(textoDesdeCentavos(partes.primero))}, ${nombreSegundo} ${pesosVisible(textoDesdeCentavos(partes.segundo))}`}
        className="h-11 w-full min-w-0 accent-[#32275F]"
        type="range"
        min={0}
        max={Math.max(posiciones.length - 1, 0)}
        step={1}
        value={indice}
        onChange={(evento) => aplicarSegundo(posiciones[Number(evento.target.value)] ?? 0)}
      />
      <div className="flex min-w-0 flex-wrap gap-2">
        <button
          type="button"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-3 text-sm font-medium"
          onClick={() => aplicarSegundo(0)}
        >
          Todo en {nombrePrimero}
        </button>
        <button
          type="button"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-3 text-sm font-medium"
          onClick={() => aplicarSegundo(totalCentavos)}
        >
          Todo en {nombreSegundo}
        </button>
      </div>
      <button
        type="button"
        className="min-h-11 w-full rounded-full border border-[#32275F] px-3 text-sm font-medium text-[#32275F]"
        onClick={onRestablecer}
      >
        Restablecer distribución sugerida
      </button>
    </div>
  );
}
