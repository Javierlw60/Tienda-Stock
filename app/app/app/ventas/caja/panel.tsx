'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { cerrarCaja, registrarMovimiento } from '@/lib/ventas/acciones';
import { fechaLocal, nombreMedio, pesos } from '@/lib/ventas/dinero';

interface Movimiento {
  id: string;
  tipo: 'ingreso' | 'egreso';
  importe: string | number;
  motivo: string;
  fecha: string;
  responsable: string;
}

interface Medio {
  medio: string;
  importe: string | number;
}

export interface ResumenCaja {
  caja: string;
  abiertaEn: string;
  abiertaPor: string;
  efectivoInicial: string | number;
  observacionesApertura: string | null;
  efectivoEsperado: string | number;
  ventas: number;
  totalVendido: string | number;
  porMedio: Medio[];
  ingresos: string | number;
  egresos: string | number;
  movimientos: Movimiento[];
}

export function PanelCaja({ resumen, zona, cierres }: { resumen: ResumenCaja; zona: string; cierres: { id: string; cerradaEn: string; diferencia: string | number; contado: string | number; esperado: string | number }[] }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>('ingreso');
  const [importe, setImporte] = useState('');
  const [motivo, setMotivo] = useState('');
  const [contado, setContado] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function mover(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const resultado = await registrarMovimiento(tipo, importe, motivo);
    setEnviando(false);
    if ('error' in resultado && resultado.error) {
      setError(resultado.error);
      return;
    }
    setImporte('');
    setMotivo('');
    router.refresh();
  }

  async function cerrar(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const resultado = await cerrarCaja(contado, nota);
    setEnviando(false);
    if ('error' in resultado && resultado.error) {
      setError(resultado.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <section className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
        <p className="text-sm font-medium text-[#32275F]">{resumen.caja}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Turno abierto</h1>
        <p className="mt-2 text-sm text-muted">
          Abierta por {resumen.abiertaPor} el {fechaLocal(resumen.abiertaEn, zona)}.
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt>Efectivo inicial</dt><dd>{pesos(resumen.efectivoInicial)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Ventas</dt><dd>{resumen.ventas} · {pesos(resumen.totalVendido)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Ingresos de efectivo</dt><dd>{pesos(resumen.ingresos)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Egresos de efectivo</dt><dd>{pesos(resumen.egresos)}</dd></div>
          <div className="flex justify-between gap-3 text-base font-semibold"><dt>Efectivo esperado</dt><dd>{pesos(resumen.efectivoEsperado)}</dd></div>
        </dl>
        <ul className="mt-4 space-y-1 text-sm">
          {resumen.porMedio.map((medio) => (
            <li key={medio.medio} className="flex justify-between gap-3">
              <span>{nombreMedio(medio.medio)}</span>
              <span>{pesos(medio.importe)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-5 text-muted">Una transferencia o un pago con tarjeta no suma al efectivo esperado.</p>
        {resumen.observacionesApertura && <p className="mt-3 text-sm">Apertura: {resumen.observacionesApertura}</p>}
      </section>

      <section className="space-y-4">
        <form onSubmit={mover} className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
          <h2 className="font-semibold">Movimiento de efectivo</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select aria-label="Tipo de movimiento" value={tipo} onChange={(evento) => setTipo(evento.target.value as 'ingreso' | 'egreso')} className="min-h-11 rounded-xl border border-line px-3">
              <option value="ingreso">Ingreso</option>
              <option value="egreso">Egreso</option>
            </select>
            <input aria-label="Importe" inputMode="decimal" required value={importe} onChange={(evento) => setImporte(evento.target.value)} placeholder="Importe" className="min-h-11 rounded-xl border border-line px-3" />
          </div>
          <input aria-label="Motivo" required value={motivo} onChange={(evento) => setMotivo(evento.target.value)} placeholder="Motivo" maxLength={200} className="mt-2 min-h-11 w-full rounded-xl border border-line px-3" />
          <button type="submit" disabled={enviando} className="mt-3 min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-semibold text-white disabled:opacity-50">Registrar</button>
        </form>

        <form onSubmit={cerrar} className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
          <h2 className="font-semibold">Arqueo y cierre</h2>
          <label className="mt-3 block text-sm font-medium" htmlFor="contado">Efectivo contado</label>
          <input id="contado" inputMode="decimal" required value={contado} onChange={(evento) => setContado(evento.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-line px-3" />
          <label className="mt-3 block text-sm font-medium" htmlFor="nota-cierre">Observaciones</label>
          <textarea id="nota-cierre" value={nota} onChange={(evento) => setNota(evento.target.value)} maxLength={500} className="mt-1 min-h-20 w-full rounded-xl border border-line px-3 py-2" />
          <button type="submit" disabled={enviando} className="mt-3 min-h-11 rounded-full bg-[#23283B] px-5 text-sm font-semibold text-white disabled:opacity-50">Cerrar caja</button>
        </form>
      </section>

      {error && <p role="alert" className="rounded-xl bg-[#F8E8E8] px-4 py-3 text-sm text-[#8E2424] lg:col-span-2">{error}</p>}

      <section className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)] lg:col-span-2">
        <h2 className="font-semibold">Movimientos del turno</h2>
        <ul className="mt-3 divide-y divide-[#F0ECF7] text-sm">
          {resumen.movimientos.length === 0 && <li className="py-3 text-muted">Todavía no hay ingresos ni egresos extraordinarios.</li>}
          {resumen.movimientos.map((movimiento) => (
            <li key={movimiento.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>{movimiento.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} · {movimiento.motivo}</span>
              <span className="text-muted">{movimiento.responsable} · {fechaLocal(movimiento.fecha, zona)}</span>
              <span className="font-medium">{pesos(movimiento.importe)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)] lg:col-span-2">
        <h2 className="font-semibold">Cierres anteriores</h2>
        <ul className="mt-3 divide-y divide-[#F0ECF7] text-sm">
          {cierres.length === 0 && <li className="py-3 text-muted">Todavía no hay un turno cerrado.</li>}
          {cierres.map((cierre) => (
            <li key={cierre.id} className="flex flex-wrap justify-between gap-2 py-3">
              <span>{fechaLocal(cierre.cerradaEn, zona)}</span>
              <span>Contado {pesos(cierre.contado)} · Esperado {pesos(cierre.esperado)}</span>
              <span>Diferencia {pesos(cierre.diferencia)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
