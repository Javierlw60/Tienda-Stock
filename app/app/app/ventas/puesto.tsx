'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { abrirCaja, confirmarVenta } from '@/lib/ventas/acciones';
import { MEDIOS, centavos, descuentoDe, pesos, textoImporte, type MedioPago } from '@/lib/ventas/dinero';

export interface PrendaCaja {
  id: string;
  codigo: number;
  nombre: string;
  categoria: string;
  talle: string;
  color: string;
  precio: string;
  variantes: number;
  foto: string | null;
}

interface Linea {
  prenda: PrendaCaja;
  tipo: 'ninguno' | 'importe' | 'porcentaje';
  valor: string;
}

interface Pago {
  medio: MedioPago;
  importe: string;
  recibido: string;
}

declare class BarcodeDetector {
  constructor(opciones?: { formats?: string[] });
  detect(fuente: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}

function opciones(valores: string[]) {
  return [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

export function Apertura({ responsable }: { responsable: string }) {
  const [efectivo, setEfectivo] = useState('0.00');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function abrir(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    const resultado = await abrirCaja(textoImporte(centavos(efectivo)), nota);
    setEnviando(false);
    if ('error' in resultado && resultado.error) {
      setError(resultado.error);
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={abrir} className="mx-auto max-w-xl rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)] md:p-6">
      <p className="text-sm font-medium text-[#32275F]">Caja principal</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Abrir caja</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        {responsable} va a quedar como responsable de este turno. Hay una caja operativa por comercio.
      </p>
      <label className="mt-5 block text-sm font-medium" htmlFor="efectivo-inicial">Efectivo inicial</label>
      <input
        id="efectivo-inicial"
        inputMode="decimal"
        required
        value={efectivo}
        onChange={(evento) => setEfectivo(evento.target.value)}
        className="mt-1 min-h-12 w-full rounded-xl border border-line bg-canvas px-4"
      />
      <label className="mt-4 block text-sm font-medium" htmlFor="nota-apertura">Observaciones</label>
      <textarea
        id="nota-apertura"
        value={nota}
        onChange={(evento) => setNota(evento.target.value)}
        maxLength={500}
        className="mt-1 min-h-24 w-full rounded-xl border border-line bg-canvas px-4 py-3"
      />
      {error && <p role="alert" className="mt-4 rounded-xl bg-[#F8E8E8] px-4 py-3 text-sm text-[#8E2424]">{error}</p>}
      <button type="submit" disabled={enviando} className="mt-5 min-h-12 rounded-full bg-[#32275F] px-6 font-semibold text-white disabled:opacity-50">
        {enviando ? 'Abriendo…' : 'Abrir caja'}
      </button>
    </form>
  );
}

export function Puesto({
  prendas,
  responsable,
  puedeDescontar,
}: {
  prendas: PrendaCaja[];
  responsable: string;
  puedeDescontar: boolean;
}) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const clave = useRef(crypto.randomUUID());
  const [consulta, setConsulta] = useState('');
  const [categoria, setCategoria] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [descuentoTipo, setDescuentoTipo] = useState<'ninguno' | 'importe' | 'porcentaje'>('ninguno');
  const [descuentoValor, setDescuentoValor] = useState('');
  const [pagos, setPagos] = useState<Pago[]>([{ medio: 'efectivo', importe: '0.00', recibido: '0.00' }]);
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const visibles = useMemo(() => {
    const texto = consulta.trim().toLowerCase();
    return prendas.filter((prenda) => {
      const coincide = !texto || prenda.nombre.toLowerCase().includes(texto) || String(prenda.codigo).includes(texto);
      return coincide && (!categoria || prenda.categoria === categoria) && (!talle || prenda.talle === talle) && (!color || prenda.color === color);
    });
  }, [categoria, color, consulta, prendas, talle]);

  const cuentas = useMemo(() => {
    const subtotal = carrito.reduce((suma, linea) => suma + centavos(linea.prenda.precio), 0);
    const descuentosItems = carrito.reduce(
      (suma, linea) => suma + descuentoDe(centavos(linea.prenda.precio), linea.tipo, linea.valor),
      0,
    );
    const base = subtotal - descuentosItems;
    const descuentoVenta = descuentoDe(base, descuentoTipo, descuentoValor);
    const total = base - descuentoVenta;
    const cobrado = pagos.reduce((suma, pago) => suma + centavos(pago.importe), 0);
    return { subtotal, descuentos: descuentosItems + descuentoVenta, total, cobrado, diferencia: total - cobrado };
  }, [carrito, descuentoTipo, descuentoValor, pagos]);

  function agregar(prenda: PrendaCaja) {
    setError(null);
    setCarrito((actual) => (actual.some((linea) => linea.prenda.id === prenda.id) ? actual : [...actual, { prenda, tipo: 'ninguno', valor: '' }]));
  }

  function buscarCodigo(codigo: string) {
    const encontrada = prendas.find((prenda) => String(prenda.codigo) === codigo);
    if (!encontrada) {
      setError(`No hay una unidad disponible con el código ${codigo}.`);
      return;
    }
    agregar(encontrada);
    setConsulta('');
  }

  function cerrarCamara() {
    stream.current?.getTracks().forEach((pista) => pista.stop());
    stream.current = null;
    setCamara(false);
  }

  async function escanear() {
    if (!('BarcodeDetector' in window)) {
      setError('Este navegador no lee códigos con la cámara. Tipeá el código o usá un lector de teclado.');
      return;
    }
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      stream.current = flujo;
      setCamara(true);
      window.setTimeout(async () => {
        if (!video.current) return;
        video.current.srcObject = flujo;
        await video.current.play();
        const detector = new BarcodeDetector({ formats: ['code_128', 'ean_13', 'ean_8', 'code_39', 'qr_code'] });
        const leer = async () => {
          if (!video.current || !stream.current) return;
          const marcas = await detector.detect(video.current);
          const digitos = marcas[0]?.rawValue.replace(/\D/g, '') ?? '';
          if (digitos) {
            buscarCodigo(digitos);
            cerrarCamara();
            return;
          }
          window.requestAnimationFrame(() => void leer());
        };
        void leer();
      }, 200);
    } catch {
      setError('No se pudo usar la cámara. El ingreso manual sigue disponible.');
    }
  }

  async function confirmar() {
    if (cuentas.diferencia !== 0 || carrito.length === 0 || enviando) return;
    setEnviando(true);
    setError(null);
    const resultado = await confirmarVenta({
      clave: clave.current,
      items: carrito.map((linea) => ({ piezaId: linea.prenda.id, tipo: linea.tipo, valor: linea.valor || '0' })),
      descuentoTipo,
      descuentoValor: descuentoValor || '0',
      pagos: pagos
        .filter((pago) => centavos(pago.importe) > 0)
        .map((pago) =>
          pago.medio === 'efectivo'
            ? { medio: pago.medio, importe: textoImporte(centavos(pago.importe)), recibido: textoImporte(centavos(pago.recibido)) }
            : { medio: pago.medio, importe: textoImporte(centavos(pago.importe)) },
        ),
    });
    setEnviando(false);
    if ('error' in resultado && resultado.error) {
      setError(resultado.error);
      return;
    }
    if ('venta' in resultado && resultado.venta?.id) router.push(`/app/ventas/${resultado.venta.id}`);
  }

  return (
    <div className="grid min-w-0 gap-4 pb-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)] lg:pb-0">
      <section className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#32275F]">Caja abierta · {responsable}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Venta</h1>
          </div>
          <div className="flex gap-2 text-sm font-medium">
            <a href="/app/ventas/caja" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[#32275F]">Caja</a>
            <a href="/app/ventas/historial" className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[#32275F]">Historial</a>
          </div>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          El código se puede tipear o recibir de un lector que funcione como teclado. Todavía no se imprimen etiquetas.
        </p>
        <div className="mt-4 flex gap-2">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Buscar por código o nombre</span>
            <input
              autoFocus
              value={consulta}
              placeholder="Código o nombre"
              onChange={(evento) => setConsulta(evento.target.value)}
              onKeyDown={(evento) => {
                if (evento.key !== 'Enter') return;
                evento.preventDefault();
                const codigo = consulta.trim();
                if (/^\d+$/.test(codigo)) buscarCodigo(codigo);
              }}
              className="min-h-12 w-full rounded-xl border border-line bg-white px-4"
            />
          </label>
          <button type="button" onClick={() => void escanear()} className="min-h-12 shrink-0 rounded-full bg-[#32275F] px-4 text-sm font-semibold text-white">
            Cámara
          </button>
        </div>
        {camara && (
          <div className="mt-3 overflow-hidden rounded-2xl bg-black">
            <video ref={video} muted playsInline className="max-h-64 w-full object-contain" />
            <button type="button" onClick={cerrarCamara} className="min-h-11 w-full bg-white text-sm font-semibold">Cerrar cámara</button>
          </div>
        )}
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <select aria-label="Categoría" value={categoria} onChange={(evento) => setCategoria(evento.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3">
            <option value="">Categoría</option>
            {opciones(prendas.map((prenda) => prenda.categoria)).map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Talle" value={talle} onChange={(evento) => setTalle(evento.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3">
            <option value="">Talle</option>
            {opciones(prendas.map((prenda) => prenda.talle)).map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Color" value={color} onChange={(evento) => setColor(evento.target.value)} className="min-h-11 rounded-xl border border-line bg-white px-3">
            <option value="">Color</option>
            {opciones(prendas.map((prenda) => prenda.color)).map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          {visibles.map((prenda) => (
            <li key={prenda.id}>
              <button type="button" onClick={() => agregar(prenda)} className="flex h-full w-full min-w-0 flex-col rounded-2xl bg-white p-3 text-left shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
                {prenda.foto ? (
                  <img src={prenda.foto} alt="" className="aspect-[3/4] w-full rounded-xl bg-[#F4F1FA] object-contain" />
                ) : (
                  <span className="grid aspect-[3/4] w-full place-items-center rounded-xl bg-[#F4F1FA] text-xs text-muted">Sin foto</span>
                )}
                <span className="mt-2 truncate text-sm font-semibold">{prenda.nombre}</span>
                <span className="text-xs text-muted">#{prenda.codigo} · {prenda.talle} · {prenda.color}</span>
                <span className="mt-1 text-sm font-medium">{pesos(prenda.precio)}</span>
                <span className="text-xs text-[#146C36]">{prenda.variantes === 1 ? 'Última unidad' : 'Disponible'}</span>
              </button>
            </li>
          ))}
        </ul>
        {visibles.length === 0 && <p className="mt-6 text-sm text-muted">Ninguna unidad disponible coincide con la búsqueda.</p>}
      </section>

      <section id="carrito" className="min-w-0 rounded-3xl bg-white p-4 shadow-[0_8px_24px_rgba(50,39,95,0.06)] lg:sticky lg:top-0 lg:max-h-full lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Carrito</h2>
          <button
            type="button"
            onClick={() => {
              setCarrito([]);
              clave.current = crypto.randomUUID();
              setError(null);
            }}
            className="min-h-11 text-sm font-medium text-[#32275F]"
          >
            Cancelar
          </button>
        </div>
        <ul className="mt-2 divide-y divide-[#F0ECF7]">
          {carrito.map((linea) => (
            <li key={linea.prenda.id} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-3 py-3">
              {linea.prenda.foto ? (
                <img src={linea.prenda.foto} alt="" className="h-12 w-12 rounded-lg bg-[#F4F1FA] object-contain" />
              ) : (
                <span className="h-12 w-12 rounded-lg bg-[#F4F1FA]" />
              )}
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold">{linea.prenda.nombre}</p>
                  <button type="button" onClick={() => setCarrito((actual) => actual.filter((item) => item.prenda.id !== linea.prenda.id))} className="min-h-11 shrink-0 text-sm text-[#8E2424]">Quitar</button>
                </div>
                <p className="text-xs text-muted">#{linea.prenda.codigo} · {linea.prenda.talle} · {linea.prenda.color}</p>
                <p className="text-sm">{pesos(linea.prenda.precio)}</p>
                {puedeDescontar ? (
                  <div className="mt-2 flex gap-2">
                    <select
                      aria-label={`Descuento de ${linea.prenda.nombre}`}
                      value={linea.tipo}
                      onChange={(evento) => setCarrito((actual) => actual.map((item) => item.prenda.id === linea.prenda.id ? { ...item, tipo: evento.target.value as Linea['tipo'] } : item))}
                      className="min-h-11 rounded-lg border border-line px-2 text-sm"
                    >
                      <option value="ninguno">Sin descuento</option>
                      <option value="porcentaje">Porcentaje</option>
                      <option value="importe">Importe</option>
                    </select>
                    {linea.tipo !== 'ninguno' && (
                      <input
                        aria-label="Valor del descuento"
                        inputMode="decimal"
                        value={linea.valor}
                        onChange={(evento) => setCarrito((actual) => actual.map((item) => item.prenda.id === linea.prenda.id ? { ...item, valor: evento.target.value } : item))}
                        className="min-h-11 w-24 rounded-lg border border-line px-2"
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {carrito.length === 0 && <p className="py-6 text-sm text-muted">Todavía no hay prendas en la venta. Cancelar el carrito no toca el inventario.</p>}

        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><dt>Prendas</dt><dd>{carrito.length}</dd></div>
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{pesos(textoImporte(cuentas.subtotal))}</dd></div>
          <div className="flex justify-between"><dt>Descuentos</dt><dd>{pesos(textoImporte(cuentas.descuentos))}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{pesos(textoImporte(cuentas.total))}</dd></div>
        </dl>

        {puedeDescontar && (
          <div className="mt-3 flex gap-2">
            <select aria-label="Descuento de la venta" value={descuentoTipo} onChange={(evento) => setDescuentoTipo(evento.target.value as typeof descuentoTipo)} className="min-h-11 flex-1 rounded-lg border border-line px-2 text-sm">
              <option value="ninguno">Sin descuento general</option>
              <option value="porcentaje">Porcentaje general</option>
              <option value="importe">Importe general</option>
            </select>
            {descuentoTipo !== 'ninguno' && (
              <input aria-label="Valor del descuento general" inputMode="decimal" value={descuentoValor} onChange={(evento) => setDescuentoValor(evento.target.value)} className="min-h-11 w-24 rounded-lg border border-line px-2" />
            )}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {pagos.map((pago, indice) => {
            const vuelto = pago.medio === 'efectivo' ? centavos(pago.recibido) - centavos(pago.importe) : 0;
            return (
              <div key={indice} className="rounded-2xl bg-[#F7F4FC] p-3">
                <div className="flex gap-2">
                  <select
                    aria-label={`Medio de pago ${indice + 1}`}
                    value={pago.medio}
                    onChange={(evento) => setPagos((actual) => actual.map((item, i) => i === indice ? { ...item, medio: evento.target.value as MedioPago } : item))}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-sm"
                  >
                    {MEDIOS.map((medio) => <option key={medio.id} value={medio.id}>{medio.nombre}</option>)}
                  </select>
                  <input
                    aria-label={`Importe del pago ${indice + 1}`}
                    inputMode="decimal"
                    value={pago.importe}
                    onChange={(evento) => setPagos((actual) => actual.map((item, i) => i === indice ? { ...item, importe: evento.target.value } : item))}
                    className="min-h-11 w-28 rounded-lg border border-line bg-white px-2"
                  />
                </div>
                {pago.medio === 'efectivo' && (
                  <label className="mt-2 block text-xs font-medium">
                    Efectivo recibido
                    <input
                      inputMode="decimal"
                      value={pago.recibido}
                      onChange={(evento) => setPagos((actual) => actual.map((item, i) => i === indice ? { ...item, recibido: evento.target.value } : item))}
                      className="mt-1 min-h-11 w-full rounded-lg border border-line bg-white px-2"
                    />
                  </label>
                )}
                {pago.medio === 'efectivo' && vuelto > 0 && <p className="mt-2 text-sm">Vuelto {pesos(textoImporte(vuelto))}</p>}
                {pagos.length > 1 && (
                  <button type="button" onClick={() => setPagos((actual) => actual.filter((_, i) => i !== indice))} className="mt-1 min-h-11 text-sm text-[#8E2424]">Quitar pago</button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setPagos((actual) => [...actual, { medio: 'transferencia', importe: textoImporte(Math.max(0, cuentas.diferencia)), recibido: '' }])}
            className="min-h-11 text-sm font-medium text-[#32275F]"
          >
            Agregar otro medio
          </button>
        </div>
        <p className={`mt-3 text-sm ${cuentas.diferencia === 0 ? 'text-[#146C36]' : 'text-[#8E2424]'}`}>
          {cuentas.diferencia === 0 ? 'Los pagos coinciden con el total.' : `Diferencia ${pesos(textoImporte(cuentas.diferencia))}`}
        </p>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#F8E8E8] px-3 py-2 text-sm text-[#8E2424]">{error}</p>}
        <button
          type="button"
          disabled={enviando || carrito.length === 0 || cuentas.diferencia !== 0}
          onClick={() => void confirmar()}
          className="mt-3 min-h-12 w-full rounded-full bg-[#32275F] font-semibold text-white disabled:opacity-50"
        >
          {enviando ? 'Confirmando…' : 'Confirmar venta'}
        </button>
      </section>
      <a href="#carrito" className="fixed inset-x-4 bottom-3 z-20 flex min-h-12 items-center justify-between rounded-full bg-[#32275F] px-4 text-sm font-semibold text-white shadow-lg lg:hidden">
        <span>{carrito.length} prendas</span>
        <span>{pesos(textoImporte(cuentas.total))}</span>
      </a>
    </div>
  );
}
