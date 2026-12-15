'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { cerrarCaja, registrarMovimiento } from '@/lib/ventas/acciones';
import { centavos, fechaLocal, leerImporte, nombreMedio, pesos, textoImporte } from '@/lib/ventas/dinero';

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
  const [confirma, setConfirma] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const esperado = centavos(resumen.efectivoEsperado);
  const contadoCentavos = leerImporte(contado);
  const diferencia = contadoCentavos === null ? null : contadoCentavos - esperado;
  const resultado = diferencia === null ? null : diferencia === 0 ? 'Caja equilibrada' : diferencia < 0 ? 'Faltante' : 'Sobrante';
  const efectivoCobrado = resumen.porMedio.filter((medio) => medio.medio === 'efectivo').reduce((suma, medio) => suma + centavos(medio.importe), 0);
  const electronico = resumen.porMedio.filter((medio) => medio.medio !== 'efectivo').reduce((suma, medio) => suma + centavos(medio.importe), 0);

  async function mover(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const centavosImporte = leerImporte(importe);
    if (centavosImporte === null || centavosImporte <= 0) {
      setEnviando(false);
      setError('Ingresá el importe.');
      return;
    }
    const resultado = await registrarMovimiento(tipo, textoImporte(centavosImporte), motivo);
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
    if (!confirma || contadoCentavos === null || (diferencia !== 0 && nota.trim() === '')) return;
    setEnviando(true);
    setError(null);
    const resultado = await cerrarCaja(textoImporte(contadoCentavos), nota);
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
        <p className="text-sm font-medium text-[#146C36]">Caja abierta</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{resumen.caja}</h1>
        <p className="mt-1 text-sm text-muted">
          {resumen.abiertaPor} · {fechaLocal(resumen.abiertaEn, zona)}
        </p>
        <p className="mt-4 text-xs uppercase tracking-wide text-muted">Efectivo esperado</p>
        <p className="text-4xl font-semibold text-[#32275F]">{pesos(resumen.efectivoEsperado)}</p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt>Efectivo inicial</dt><dd>{pesos(resumen.efectivoInicial)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Ventas totales</dt><dd>{resumen.ventas} · {pesos(resumen.totalVendido)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Cobros en efectivo</dt><dd>{pesos(textoImporte(efectivoCobrado))}</dd></div>
          <div className="flex justify-between gap-3"><dt>Cobros electrónicos</dt><dd>{pesos(textoImporte(electronico))}</dd></div>
          <div className="flex justify-between gap-3"><dt>Ingresos extraordinarios</dt><dd>{pesos(resumen.ingresos)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Egresos extraordinarios</dt><dd>{pesos(resumen.egresos)}</dd></div>
        </dl>
        <ul className="mt-4 space-y-1 text-sm">
          {resumen.porMedio.map((medio) => (
            <li key={medio.medio} className="flex justify-between gap-3">
              <span>{nombreMedio(medio.medio)}</span>
              <span>{pesos(medio.importe)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-5 text-muted">El vuelto no es un ingreso. Una transferencia o un pago con tarjeta no suma al efectivo esperado.</p>
        {resumen.observacionesApertura && <p className="mt-3 text-sm">Apertura: {resumen.observacionesApertura}</p>}
      </section>

      <section className="space-y-4">
        <form onSubmit={mover} className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
          <h2 className="font-semibold">Movimiento extraordinario</h2>
          <p className="mt-1 text-xs text-muted">No es una venta.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-sm font-medium">Tipo
              <select aria-label="Tipo de movimiento" value={tipo} onChange={(evento) => setTipo(evento.target.value as 'ingreso' | 'egreso')} className="mt-1 min-h-11 w-full rounded-xl border border-line px-3">
                <option value="ingreso">Ingreso de efectivo</option>
                <option value="egreso">Retiro de efectivo</option>
              </select>
            </label>
            <label className="text-sm font-medium">Importe
              <input aria-label="Importe" inputMode="decimal" required value={importe} onChange={(evento) => setImporte(evento.target.value)} placeholder="Ej. 10000" className="mt-1 min-h-11 w-full rounded-xl border border-line px-3" />
            </label>
          </div>
          <label className="mt-2 block text-sm font-medium">Motivo
            <input aria-label="Motivo" required value={motivo} onChange={(evento) => setMotivo(evento.target.value)} placeholder="Motivo" maxLength={200} className="mt-1 min-h-11 w-full rounded-xl border border-line px-3" />
          </label>
          <button type="submit" disabled={enviando} className="mt-3 min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-semibold text-white disabled:opacity-50">Registrar</button>
        </form>

        <form onSubmit={cerrar} className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
          <h2 className="font-semibold">Arqueo y cierre</h2>
          <label className="mt-3 block text-sm font-medium" htmlFor="contado">Efectivo contado</label>
          <input id="contado" inputMode="decimal" placeholder="Ej. 10500" value={contado} onChange={(evento) => { setContado(evento.target.value); setConfirma(false); }} className="mt-1 min-h-11 w-full rounded-xl border border-line px-3" />
          {contadoCentavos !== null && diferencia !== null && (
            <dl className="mt-3 space-y-1 rounded-xl bg-[#F7F4FC] px-3 py-2 text-sm">
              <div className="flex justify-between"><dt>Efectivo esperado</dt><dd>{pesos(resumen.efectivoEsperado)}</dd></div>
              <div className="flex justify-between"><dt>Efectivo contado</dt><dd>{pesos(textoImporte(contadoCentavos))}</dd></div>
              <div className="flex justify-between"><dt>Diferencia</dt><dd>{pesos(textoImporte(diferencia))}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Estado</dt><dd>{resultado}</dd></div>
            </dl>
          )}
          <label className="mt-3 block text-sm font-medium" htmlFor="nota-cierre">Observación {diferencia !== null && diferencia !== 0 ? '(obligatoria)' : ''}</label>
          <textarea id="nota-cierre" value={nota} onChange={(evento) => setNota(evento.target.value)} maxLength={500} placeholder={diferencia !== null && diferencia !== 0 ? 'Explicá la diferencia' : 'Opcional si la caja está equilibrada'} className="mt-1 min-h-20 w-full rounded-xl border border-line px-3 py-2" />
          <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={confirma} onChange={(evento) => setConfirma(evento.target.checked)} />
            Confirmo el cierre definitivo
          </label>
          {confirma && contado.trim() === '' && <p role="alert" className="mt-2 text-sm text-[#8E2424]">Ingresá el efectivo contado. Un campo vacío no es cero pesos.</p>}
          <button type="submit" disabled={enviando || !confirma || contado.trim() === '' || contadoCentavos === null || (diferencia !== 0 && nota.trim() === '')} className="mt-3 min-h-11 rounded-full bg-[#8E2424] px-5 text-sm font-semibold text-white disabled:opacity-50">{enviando ? 'Cerrando…' : 'Cerrar caja'}</button>
        </form>
      </section>

      {error && <p role="alert" className="rounded-xl bg-[#F8E8E8] px-4 py-3 text-sm text-[#8E2424] lg:col-span-2">{error}</p>}

      <section className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)] lg:col-span-2">
        <h2 className="font-semibold">Movimientos del turno</h2>
        <ul className="mt-3 divide-y divide-[#F0ECF7] text-sm">
          {resumen.movimientos.length === 0 && <li className="py-3 text-muted">Todavía no hay ingresos ni egresos extraordinarios.</li>}
          {resumen.movimientos.map((movimiento) => (
            <li key={movimiento.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>{movimiento.tipo === 'ingreso' ? 'Ingreso de efectivo' : 'Retiro de efectivo'} · {movimiento.motivo}</span>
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
              <span>Diferencia {pesos(cierre.diferencia)} · {Number(cierre.diferencia) === 0 ? 'Caja equilibrada' : Number(cierre.diferencia) < 0 ? 'Faltante' : 'Sobrante'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
