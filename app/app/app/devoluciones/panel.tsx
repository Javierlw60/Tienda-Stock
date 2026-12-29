'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LectorCodigo } from '@/components/lector-codigo';
import { abrirCajaParaDevolucion, confirmarOperacion } from '@/lib/devoluciones/acciones';
import { repartirProporcional, type Medio } from '@/lib/devoluciones/reparto';
import { centavosDeImporte } from '@/lib/devoluciones/reparto-dos';
import { nombreMedio, pesosVisible } from '@/lib/ventas/dinero';
import { createClient } from '@/lib/supabase/client';
import { RepartoDosMedios } from './reparto-dos';

const CAMPO = 'min-h-11 w-full min-w-0 max-w-full rounded-xl border border-line px-3';

export interface ItemDevolucion {
  ventaItemId: string;
  piezaId: string;
  codigo: number;
  nombre: string;
  talle: string | null;
  color: string | null;
  estado: string;
  neto: number;
  condicion: string;
  cambioVoluntario: boolean;
  devuelta: boolean;
  foto: string | null;
}

export interface PrendaEntrega {
  id: string;
  codigo: number;
  nombre: string;
  talle: string | null;
  color: string | null;
  precio: number;
}

interface VentaVista {
  id: string;
  numero: string;
  fecha: string;
  total: number;
  descuento: number;
  reintegrado: number;
  pagos: { medio: string; importe: number }[];
  items: ItemDevolucion[];
}

const CLAVE = 'ts-devolucion-borrador';

export function PanelDevolucion({
  venta,
  codigoInicial,
  dueno,
  cajaAbierta,
  tenantId,
  entregas,
}: {
  venta: VentaVista;
  codigoInicial: string;
  dueno: boolean;
  cajaAbierta: boolean;
  tenantId: string;
  entregas: PrendaEntrega[];
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<'devolucion' | 'cambio'>('devolucion');
  const [motivo, setMotivo] = useState('defecto');
  const [decision, setDecision] = useState<'aceptada' | 'rechazada'>('aceptada');
  const [fundamento, setFundamento] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [elegidas, setElegidas] = useState<Record<string, { destino: 'en_stock' | 'merma'; observaciones: string }>>({});
  const [entregaId, setEntregaId] = useState('');
  const [efectivo, setEfectivo] = useState('');
  const [motivoCaja, setMotivoCaja] = useState('Apertura excepcional para devolución');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState(false);
  const [clave] = useState(() => crypto.randomUUID());
  const [cajaLista, setCajaLista] = useState(cajaAbierta);
  const [fotos, setFotos] = useState<{ piezaId: string; ruta: string }[]>([]);
  const [entregarEfectivo, setEntregarEfectivo] = useState(true);
  const [medioCobro, setMedioCobro] = useState<Medio>('efectivo');
  const [excepcion, setExcepcion] = useState(false);
  const [motivoExcepcion, setMotivoExcepcion] = useState('');
  const [partes, setPartes] = useState<{ medio: Medio; importe: string }[]>([]);
  const [avisoImporte, setAvisoImporte] = useState(false);
  const firmaReparto = useRef<string | null>(null);

  useEffect(() => {
    const guardado = sessionStorage.getItem(`${CLAVE}:${venta.id}`);
    if (guardado) {
      const borrador = JSON.parse(guardado) as { elegidas?: typeof elegidas; fundamento?: string };
      if (borrador.elegidas) setElegidas(borrador.elegidas);
      if (borrador.fundamento) setFundamento(borrador.fundamento);
    }
    if (codigoInicial) marcarCodigo(codigoInicial);
    // El código escaneado solo selecciona. No confirma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venta.id]);

  useEffect(() => {
    sessionStorage.setItem(`${CLAVE}:${venta.id}`, JSON.stringify({ elegidas, fundamento }));
  }, [elegidas, fundamento, venta.id]);

  function marcarCodigo(codigo: string) {
    const item = venta.items.find((fila) => String(fila.codigo) === codigo.trim());
    if (!item) {
      setError('Ese código no pertenece a esta venta.');
      return;
    }
    if (item.devuelta) {
      setError('Esa unidad ya fue devuelta en esta venta.');
      return;
    }
    setError(null);
    setElegidas((actual) => ({ ...actual, [item.piezaId]: actual[item.piezaId] ?? { destino: 'en_stock', observaciones: '' } }));
  }

  const seleccion = venta.items.filter((item) => elegidas[item.piezaId]);
  const credito = seleccion.reduce((suma, item) => suma + Number(item.neto), 0);
  const entrega = entregas.find((pieza) => pieza.id === entregaId);
  const diferencia = tipo === 'cambio' && entrega ? Number(entrega.precio) - credito : -credito;
  const aReintegrar = decision === 'aceptada' ? Math.max(0, tipo === 'cambio' ? -diferencia : credito) : 0;
  const aCobrar = decision === 'aceptada' && tipo === 'cambio' ? Math.max(0, diferencia) : 0;
  const sugeridos = useMemo(
    () => repartirProporcional(aReintegrar, venta.pagos.map((pago) => ({ medio: pago.medio, importe: Number(pago.importe) }))),
    [aReintegrar, venta.pagos],
  );

  const firmaActual = `${tipo}|${decision}|${centavosDeImporte(aReintegrar)}|${sugeridos.map((parte) => `${parte.medio}:${centavosDeImporte(parte.importe)}`).join(',')}`;

  useEffect(() => {
    const siguientes = sugeridos.map((parte) => ({ medio: parte.medio, importe: parte.importe.toFixed(2) }));
    if (firmaReparto.current === null) {
      firmaReparto.current = firmaActual;
      setPartes(siguientes);
      return;
    }
    if (firmaReparto.current === firmaActual) {
      if (!excepcion) setPartes(siguientes);
      return;
    }
    firmaReparto.current = firmaActual;
    setPartes(aReintegrar > 0 ? siguientes : []);
    setExcepcion(false);
    setMotivoExcepcion('');
    setAvisoImporte(true);
  }, [firmaActual, sugeridos, excepcion, aReintegrar]);

  function restablecerDistribucion() {
    setPartes(sugeridos.map((parte) => ({ medio: parte.medio, importe: parte.importe.toFixed(2) })));
    setAvisoImporte(false);
  }

  async function abrirCaja() {
    setError(null);
    const resultado = await abrirCajaParaDevolucion(efectivo, motivoCaja);
    if (resultado.error) setError(resultado.error);
    else {
      setCajaLista(true);
      router.refresh();
    }
  }

  async function confirmar() {
    if (pendiente) return;
    setPendiente(true);
    setError(null);
    const resultado = await confirmarOperacion({
      clave,
      ventaId: venta.id,
      tipo,
      motivo,
      decision,
      fundamento,
      observaciones,
      lineas: seleccion.map((item) => ({
        piezaId: item.piezaId,
        destino: elegidas[item.piezaId]?.destino ?? 'en_stock',
        observaciones: elegidas[item.piezaId]?.observaciones ?? '',
      })),
      reintegros: aCobrar > 0
        ? [{ medio: medioCobro, importe: aCobrar.toFixed(2), estado: 'realizado', sugerido: true, motivoExcepcion: '' }]
        : partes
            .filter((parte) => Number(parte.importe) > 0)
            .map((parte) => ({
              medio: parte.medio,
              importe: parte.importe,
              estado: parte.medio === 'efectivo' && entregarEfectivo ? 'realizado' : 'pendiente',
              sugerido: !excepcion,
              motivoExcepcion: excepcion ? motivoExcepcion : '',
            })),
      entregas: tipo === 'cambio' && entrega ? [{ piezaId: entrega.id }] : [],
      fotos,
    });
    setPendiente(false);
    if (resultado.error) {
      setError(resultado.error);
      return;
    }
    sessionStorage.removeItem(`${CLAVE}:${venta.id}`);
    const resumen = resultado.resumen as { id?: string } | null;
    if (resumen?.id) router.push(`/app/devoluciones/${resumen.id}`);
  }

  async function subirFoto(piezaId: string, archivo: File) {
    const supabase = createClient();
    try {
      const bitmap = await createImageBitmap(archivo);
      const lienzo = document.createElement('canvas');
      const escala = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      lienzo.width = Math.max(1, Math.round(bitmap.width * escala));
      lienzo.height = Math.max(1, Math.round(bitmap.height * escala));
      lienzo.getContext('2d')?.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
      const webp = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/webp', 0.82));
      if (!webp) throw new Error('foto');
      const ruta = `${tenantId}/devoluciones/${venta.id}/${piezaId}-${Date.now()}.webp`;
      const { error: falla } = await supabase.storage.from('prendas').upload(ruta, webp, { contentType: 'image/webp' });
      if (falla) setError('No se pudo guardar la foto del estado recibido.');
      else setFotos((actual) => [...actual.filter((foto) => foto.piezaId !== piezaId), { piezaId, ruta }]);
    } catch {
      setError('No se pudo guardar la foto del estado recibido.');
    }
  }

  return (
    <div className="min-w-0 max-w-full">
      <a href="/app/devoluciones" className="text-sm font-medium text-[#32275F]">Volver a devoluciones</a>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Venta {venta.numero}</h1>
      <p className="mt-1 text-sm text-muted">Total cobrado {pesosVisible(venta.total)}. Ya reintegrado {pesosVisible(venta.reintegrado)}.</p>
      <p className="mt-1 text-sm">{venta.pagos.map((pago) => `${nombreMedio(pago.medio)} ${pesosVisible(pago.importe)}`).join(' · ')}</p>
      <div className="mt-4">
        <LectorCodigo onCodigo={marcarCodigo} placeholder="Escanear unidad de esta venta" />
      </div>
      <ul className="mt-4 space-y-3">
        {venta.items.map((item) => (
          <li key={item.piezaId} className="rounded-3xl bg-white p-4 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-2"
                disabled={item.devuelta}
                checked={Boolean(elegidas[item.piezaId])}
                onChange={(evento) => {
                  setElegidas((actual) => {
                    const copia = { ...actual };
                    if (evento.target.checked) copia[item.piezaId] = { destino: 'en_stock', observaciones: '' };
                    else delete copia[item.piezaId];
                    return copia;
                  });
                }}
              />
              {item.foto ? <img src={item.foto} alt="" className="h-16 w-16 rounded-xl object-contain bg-[#F4F1FA]" /> : <span className="h-16 w-16 rounded-xl bg-[#ECE8F4]" />}
              <span className="min-w-0 flex-1">
                <strong className="block">#{item.codigo} {item.nombre}</strong>
                <span className="block text-sm text-muted">{item.talle} {item.color} · pagado {pesosVisible(item.neto)} · {item.condicion}</span>
                {item.devuelta && <span className="text-sm text-[#8E2424]">Ya devuelta en esta venta</span>}
              </span>
            </label>
            {elegidas[item.piezaId] && decision === 'aceptada' && (
              <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
                <select
                  aria-label={`Destino de ${item.codigo}`}
                  className={CAMPO}
                  value={elegidas[item.piezaId].destino}
                  onChange={(evento) => setElegidas((actual) => ({ ...actual, [item.piezaId]: { ...actual[item.piezaId], destino: evento.target.value as 'en_stock' | 'merma' } }))}
                >
                  <option value="en_stock">Reingresar al stock</option>
                  <option value="merma">Registrar como merma</option>
                </select>
                <input
                  aria-label={`Observación de ${item.codigo}`}
                  className={CAMPO}
                  placeholder="Estado recibido"
                  value={elegidas[item.piezaId].observaciones}
                  onChange={(evento) => setElegidas((actual) => ({ ...actual, [item.piezaId]: { ...actual[item.piezaId], observaciones: evento.target.value } }))}
                />
                <input
                  aria-label={`Foto de ${item.codigo}`}
                  className="min-h-11 w-full min-w-0 max-w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#32275F] file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
                  type="file"
                  accept="image/*"
                  onChange={(evento) => {
                    const archivo = evento.target.files?.[0];
                    if (archivo) void subirFoto(item.piezaId, archivo);
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid min-w-0 max-w-full gap-3 rounded-3xl bg-white p-4">
        <label className="text-sm font-medium">Operación
          <select className={`mt-1 ${CAMPO}`} value={tipo} onChange={(evento) => setTipo(evento.target.value as 'devolucion' | 'cambio')}>
            <option value="devolucion">Devolución</option>
            <option value="cambio">Cambio</option>
          </select>
        </label>
        <label className="text-sm font-medium">Motivo
          <select className={`mt-1 ${CAMPO}`} value={motivo} onChange={(evento) => setMotivo(evento.target.value)}>
            <option value="defecto">Defecto de origen</option>
            <option value="cambio">Cambio voluntario</option>
            <option value="error_carga">Error de carga</option>
            <option value="otro">Otro, incluido posible daño por uso</option>
          </select>
        </label>
        <label className="text-sm font-medium">Decisión
          <select className={`mt-1 ${CAMPO}`} value={decision} onChange={(evento) => setDecision(evento.target.value as 'aceptada' | 'rechazada')}>
            <option value="aceptada">Aceptar</option>
            <option value="rechazada">No aceptar</option>
          </select>
        </label>
        {tipo === 'cambio' && (
          <label className="text-sm font-medium">Prenda que se entrega
            <select className={`mt-1 ${CAMPO}`} value={entregaId} onChange={(evento) => setEntregaId(evento.target.value)}>
              <option value="">Elegir unidad disponible</option>
              {entregas.map((pieza) => (
                <option key={pieza.id} value={pieza.id}>#{pieza.codigo} {pieza.nombre} · {pesosVisible(pieza.precio)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm font-medium">Fundamento
          <textarea className="mt-1 min-h-20 w-full min-w-0 max-w-full rounded-xl border border-line px-3 py-2" value={fundamento} onChange={(evento) => setFundamento(evento.target.value)} />
        </label>
        <label className="text-sm font-medium">Observaciones
          <textarea className="mt-1 min-h-16 w-full min-w-0 max-w-full rounded-xl border border-line px-3 py-2" value={observaciones} onChange={(evento) => setObservaciones(evento.target.value)} />
        </label>
        <p className="text-sm">Unidades elegidas: {seleccion.length}. Crédito histórico {pesosVisible(credito)}.</p>
        {avisoImporte && <p className="text-sm text-[#32275F]">Se actualizó el importe.</p>}
        {aReintegrar > 0 && <p className="text-sm">Reintegro sugerido: {sugeridos.map((parte) => `${nombreMedio(parte.medio)} ${pesosVisible(parte.importe)}`).join(' · ')}. El efectivo sale solo si se entrega ahora. Tarjeta, transferencia y billetera quedan pendientes.</p>}
        {aReintegrar > 0 && dueno && excepcion && partes.length === 2 ? (
          <RepartoDosMedios
            totalCentavos={centavosDeImporte(aReintegrar)}
            primero={partes[0]}
            segundo={partes[1]}
            onCambiarMedio={(indice, medio) => setPartes((actual) => actual.map((fila, i) => i === indice ? { ...fila, medio } : fila))}
            onCambiarImportes={(primero, segundo) => {
              setAvisoImporte(false);
              setPartes((actual) => [
                { ...actual[0], importe: primero },
                { ...actual[1], importe: segundo },
              ]);
            }}
            onRestablecer={restablecerDistribucion}
          />
        ) : aReintegrar > 0 && partes.map((parte, indice) => (
          <div key={`${parte.medio}-${indice}`} className="grid min-w-0 gap-2 sm:grid-cols-2">
            <select
              aria-label={`Medio de reintegro ${indice + 1}`}
              className={CAMPO}
              disabled={!dueno || !excepcion}
              value={parte.medio}
              onChange={(evento) => setPartes((actual) => actual.map((fila, i) => i === indice ? { ...fila, medio: evento.target.value as Medio } : fila))}
            >
              <option value="efectivo">Efectivo</option>
              <option value="debito">Débito</option>
              <option value="credito">Crédito</option>
              <option value="transferencia">Transferencia</option>
              <option value="billetera_virtual">Billetera virtual</option>
            </select>
            <input
              aria-label={`Importe de reintegro ${indice + 1}`}
              className={CAMPO}
              disabled={!dueno || !excepcion}
              value={parte.importe}
              onChange={(evento) => setPartes((actual) => actual.map((fila, i) => i === indice ? { ...fila, importe: evento.target.value } : fila))}
            />
          </div>
        ))}
        {dueno && aReintegrar > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={excepcion} onChange={(evento) => setExcepcion(evento.target.checked)} />
            Cambiar la distribución sugerida
          </label>
        )}
        {dueno && excepcion && (
          <input aria-label="Motivo de la excepción" className={CAMPO} placeholder="Motivo de la excepción" value={motivoExcepcion} onChange={(evento) => setMotivoExcepcion(evento.target.value)} />
        )}
        {aReintegrar > 0 && partes.some((parte) => parte.medio === 'efectivo') && (
          <label className="flex items-start gap-2 text-sm">
            <input className="mt-1" type="checkbox" checked={entregarEfectivo} onChange={(evento) => setEntregarEfectivo(evento.target.checked)} />
            <span>Entregar el efectivo ahora. Eso saca el efectivo de la caja. Si no se entrega, el reintegro queda pendiente y todavía no está realizado.</span>
          </label>
        )}
        {aCobrar > 0 && (
          <label className="text-sm font-medium">Diferencia a cobrar {pesosVisible(aCobrar)}
            <select className={`mt-1 ${CAMPO}`} value={medioCobro} onChange={(evento) => setMedioCobro(evento.target.value as Medio)}>
              <option value="efectivo">Efectivo</option>
              <option value="debito">Débito</option>
              <option value="credito">Crédito</option>
              <option value="transferencia">Transferencia</option>
              <option value="billetera_virtual">Billetera virtual</option>
            </select>
          </label>
        )}
        {tipo === 'cambio' && entrega && <p className="text-sm">Valor devuelto {pesosVisible(credito)}. Valor de la prenda nueva {pesosVisible(entrega.precio)}. Crédito aplicado {pesosVisible(Math.min(credito, Number(entrega.precio)))}.</p>}
        {tipo === 'cambio' && diferencia === 0 && entrega && <p className="text-sm">El cambio no mueve dinero.</p>}
        {!dueno && <p className="text-sm text-muted">La distribución sugerida no se modifica desde un usuario empleado.</p>}
        {(tipo === 'cambio' || (aReintegrar > 0 && entregarEfectivo && partes.some((parte) => parte.medio === 'efectivo')) || (aCobrar > 0 && medioCobro === 'efectivo')) && !cajaLista && (
          <div className="rounded-2xl bg-[#F4F1FA] p-3">
            <p className="text-sm font-medium">{tipo === 'cambio' ? 'Hace falta una caja abierta para registrar la entrega del cambio.' : 'Hace falta una caja abierta para entregar efectivo.'}</p>
            <input aria-label="Efectivo disponible" className={`mt-2 ${CAMPO}`} value={efectivo} onChange={(evento) => setEfectivo(evento.target.value)} placeholder="Efectivo realmente disponible" />
            <input aria-label="Motivo de apertura" className={`mt-2 ${CAMPO}`} value={motivoCaja} onChange={(evento) => setMotivoCaja(evento.target.value)} />
            <button type="button" className="mt-2 min-h-11 rounded-full bg-[#32275F] px-4 text-sm font-semibold text-white" onClick={() => void abrirCaja()}>Abrir caja y seguir</button>
          </div>
        )}
        {error && <p className="text-sm text-[#8E2424]">{error}</p>}
        <button type="button" disabled={pendiente || seleccion.length === 0} className="min-h-12 rounded-full bg-[#32275F] px-5 font-semibold text-white disabled:opacity-60" onClick={() => void confirmar()}>
          {pendiente ? 'Confirmando…' : 'Confirmar operación'}
        </button>
      </div>
    </div>
  );
}
