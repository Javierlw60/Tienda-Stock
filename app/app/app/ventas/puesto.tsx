'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FotoPrenda } from '@/components/foto-prenda';
import { LectorCodigo, type ConfirmacionLectura } from '@/components/lector-codigo';
import { SelectorOrden } from '@/components/selector-orden';
import { compararOrden, type OrdenLista } from '@/lib/listas/orden';
import { estadoDeCodigo } from '@/lib/etiquetas/consulta';
import { abrirCaja, confirmarVenta } from '@/lib/ventas/acciones';
import { MEDIOS, centavos, descuentoDe, importeNatural, leerImporte, pesos, textoImporte, type MedioPago } from '@/lib/ventas/dinero';
import { agruparVariantes, referenciaCodigos, siguienteDisponible } from '@/lib/ventas/grupos';

export interface PrendaCaja {
  id: string;
  codigo: number;
  nombre: string;
  modeloId: string | null;
  categoria: string;
  talle: string;
  color: string;
  precio: string;
  fecha: string;
  variantes: number;
  foto: string | null;
}

interface Linea {
  prenda: PrendaCaja;
  tipo: 'ninguno' | 'importe' | 'porcentaje';
  valor: string;
}

interface LineaPago {
  medio: MedioPago;
  importe: string;
  manual: boolean;
  recibido: string;
  vuelto: boolean;
}

type Cobro =
  | { tipo: 'unico'; medio: Exclude<MedioPago, 'efectivo'> }
  | { tipo: 'efectivo'; recibido: string; exacto: boolean }
  | { tipo: 'combinado'; lineas: LineaPago[] }
  | null;

interface PagoResuelto {
  medio: string;
  importe: string | number;
  recibido?: string | number | null;
  vuelto?: string | number;
}

interface VentaLista {
  id: string;
  numero: string;
  total: string | number;
  pagos: PagoResuelto[];
}

function valorSql(tipo: string, valor: string) {
  if (tipo === 'porcentaje') {
    const numero = Number(valor.replace(',', '.'));
    return Number.isFinite(numero) ? String(numero) : '0';
  }
  if (tipo === 'importe') {
    const leido = leerImporte(valor);
    return leido === null ? '0' : textoImporte(leido);
  }
  return '0';
}

function opciones(valores: string[]) {
  return [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

function Campo({ id, etiqueta, valor, alCambiar, alTerminar, alto = false }: { id: string; etiqueta: string; valor: string; alCambiar: (valor: string) => void; alTerminar?: () => void; alto?: boolean }) {
  return (
    <label className="block text-xs font-medium" htmlFor={id}>
      {etiqueta}
      <input
        id={id}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        placeholder="Ej. 10000"
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
        onBlur={() => {
          requestAnimationFrame(() => alTerminar?.());
        }}
        onKeyDown={(evento) => {
          if (evento.key !== 'Enter') return;
          evento.preventDefault();
          evento.currentTarget.blur();
        }}
        className={`mt-0.5 w-full rounded-xl border border-line bg-white px-3 text-base ${alto ? 'min-h-11' : 'min-h-10'}`}
      />
    </label>
  );
}

function vueltoLinea(linea: LineaPago & { aplicado: number }) {
  if (linea.medio !== 'efectivo' || linea.aplicado <= 0) return null;
  if (!linea.vuelto) return 0;
  const recibido = leerImporte(linea.recibido);
  if (recibido === null) return null;
  return recibido - linea.aplicado;
}

function VueltoResumen({ lineas }: { lineas: Array<LineaPago & { aplicado: number }> }) {
  const efectivo = lineas.filter((linea) => linea.medio === 'efectivo' && linea.aplicado > 0);
  const vueltos = efectivo.map(vueltoLinea);
  const falta = vueltos.find((valor) => valor !== null && valor < 0);
  if (falta !== undefined && falta !== null) return <p role="alert" className="text-sm text-[#8E2424]">Faltan {pesos(textoImporte(-falta))}</p>;
  if (efectivo.length === 0 || vueltos.some((valor) => valor === null)) return null;
  const total = vueltos.reduce<number>((suma, valor) => suma + (valor ?? 0), 0);
  return <p className="text-sm">Vuelto {pesos(textoImporte(total))}</p>;
}

function Combinado({ lineas, resuelto, total, saldo, alCambiar, alListo, alImporte }: {
  lineas: LineaPago[];
  resuelto: Array<LineaPago & { aplicado: number }>;
  total: number;
  saldo: number;
  alCambiar: (valor: Extract<Cobro, { tipo: 'combinado' }>) => void;
  alListo?: () => void;
  alImporte?: () => void;
}) {
  const primera = lineas[0];
  const segunda = lineas[1];
  const primeraResuelta = resuelto[0];
  if (!primera || !primeraResuelta) return null;

  function guardar(nuevas: LineaPago[]) {
    alCambiar({ tipo: 'combinado', lineas: nuevas });
  }

  function elegirSegundo(medio: MedioPago) {
    const aplicado = leerImporte(primera.importe) ?? 0;
    const resto = Math.max(0, total - aplicado);
    guardar([primera, { medio, importe: importeNatural(resto), manual: false, recibido: '', vuelto: false }]);
    alListo?.();
  }

  const vueltoPrimero = vueltoLinea(primeraResuelta);

  return (
    <div className="mt-2 space-y-1.5">
      <label className="block text-xs font-medium">Primer medio
        <select aria-label="Primer medio" value={primera.medio} onChange={(evento) => {
          const medio = evento.target.value as MedioPago;
          guardar([{ ...primera, medio, vuelto: medio === 'efectivo' ? primera.vuelto : false }, ...lineas.slice(1)]);
        }} className="mt-0.5 min-h-10 w-full rounded-xl border border-line bg-white px-2 text-sm">
          {MEDIOS.map((medio) => <option key={medio.id} value={medio.id}>{medio.nombre}</option>)}
        </select>
      </label>
      <Campo
        id="importe-combinado-0"
        etiqueta={primera.medio === 'efectivo' ? 'Importe en efectivo' : 'Importe'}
        valor={primera.importe}
        alCambiar={(valor) => guardar([{ ...primera, importe: valor, manual: true }, ...lineas.slice(1)])}
        alTerminar={() => {
          if (!segunda && (leerImporte(primera.importe) ?? 0) > 0) alImporte?.();
          else alListo?.();
        }}
      />
      {primera.medio === 'efectivo' && primeraResuelta.aplicado > 0 && (
        <button type="button" onClick={() => guardar([{ ...primera, vuelto: !primera.vuelto, recibido: '' }, ...lineas.slice(1)])} className="min-h-10 text-sm font-medium text-[#32275F]">Calcular vuelto</button>
      )}
      {primera.vuelto && primera.medio === 'efectivo' && (
        <Campo id="recibido-combinado-0" etiqueta="Efectivo recibido" valor={primera.recibido} alCambiar={(valor) => guardar([{ ...primera, recibido: valor }, ...lineas.slice(1)])} alTerminar={alListo} />
      )}
      {!segunda && primera.vuelto && vueltoPrimero !== null && vueltoPrimero >= 0 && <p className="text-sm">Vuelto {pesos(textoImporte(vueltoPrimero))}</p>}
      {!segunda && primera.vuelto && vueltoPrimero !== null && vueltoPrimero < 0 && <p role="alert" className="text-sm text-[#8E2424]">Faltan {pesos(textoImporte(-vueltoPrimero))}</p>}
      <label className="block text-xs font-medium">Segundo medio
        <select aria-label="Segundo medio" value={segunda?.medio ?? ''} onChange={(evento) => { if (evento.target.value) elegirSegundo(evento.target.value as MedioPago); }} className="mt-0.5 min-h-10 w-full rounded-xl border border-line bg-white px-2 text-sm">
          <option value="">Elegir</option>
          {MEDIOS.map((medio) => <option key={medio.id} value={medio.id}>{medio.nombre}</option>)}
        </select>
      </label>
      {segunda && resuelto[1] && (
        <>
          {segunda.medio === 'efectivo' && resuelto[1].aplicado > 0 && (
            <button type="button" onClick={() => guardar([primera, { ...segunda, vuelto: !segunda.vuelto, recibido: '' }])} className="min-h-10 text-sm font-medium text-[#32275F]">Calcular vuelto</button>
          )}
          {segunda.vuelto && segunda.medio === 'efectivo' && (
            <Campo id="recibido-combinado-1" etiqueta="Efectivo recibido" valor={segunda.recibido} alCambiar={(valor) => guardar([primera, { ...segunda, recibido: valor }])} alTerminar={alListo} />
          )}
          <ul className="text-sm">
            {resuelto.map((linea, indice) => (
              <li key={indice} className="flex justify-between gap-3">
                <span>{MEDIOS.find((medio) => medio.id === linea.medio)?.nombre}</span>
                <span>{pesos(textoImporte(Math.max(0, linea.aplicado)))}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm">{resuelto.some((linea) => linea.aplicado <= 0) ? 'Revisá los importes' : saldo > 0 ? `Saldo pendiente ${pesos(textoImporte(saldo))}` : saldo < 0 ? `Exceso ${pesos(textoImporte(-saldo))}` : `Saldo pendiente ${pesos(textoImporte(0))}`}</p>
          <VueltoResumen lineas={resuelto} />
        </>
      )}
      {!segunda && primeraResuelta.aplicado > 0 && (
        <p className="text-sm">Saldo pendiente {pesos(textoImporte(Math.max(0, total - primeraResuelta.aplicado)))}</p>
      )}
    </div>
  );
}

export function Apertura({ responsable }: { responsable: string }) {
  const [efectivo, setEfectivo] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();
  const inicial = leerImporte(efectivo);

  async function abrir(evento: React.FormEvent) {
    evento.preventDefault();
    if (inicial === null || inicial < 0) {
      setError('Ingresá el efectivo inicial.');
      return;
    }
    setEnviando(true);
    setError(null);
    const resultado = await abrirCaja(textoImporte(inicial), nota);
    setEnviando(false);
    if ('error' in resultado && resultado.error) {
      setError(resultado.error);
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={abrir} className="mx-auto max-w-xl rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
      <p className="text-sm font-medium text-[#32275F]">Caja principal</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Abrir caja</h1>
      <p className="mt-2 text-sm leading-6 text-muted">{responsable} queda a cargo de este turno.</p>
      <div className="mt-4">
        <Campo id="efectivo-inicial" etiqueta="Efectivo inicial" valor={efectivo} alCambiar={setEfectivo} alto />
      </div>
      <label className="mt-4 block text-sm font-medium" htmlFor="nota-apertura">Observaciones</label>
      <textarea id="nota-apertura" value={nota} onChange={(evento) => setNota(evento.target.value)} maxLength={500} className="mt-1 min-h-20 w-full rounded-xl border border-line px-3 py-2" />
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#F8E8E8] px-3 py-2 text-sm text-[#8E2424]">{error}</p>}
      <button type="submit" disabled={enviando} className="mt-4 min-h-12 rounded-full bg-[#32275F] px-6 font-semibold text-white disabled:opacity-50">
        {enviando ? 'Abriendo…' : 'Abrir caja'}
      </button>
    </form>
  );
}

export function VentaRealizada({ venta }: { venta: VentaLista }) {
  const vuelto = venta.pagos.reduce((suma, pago) => suma + centavos(pago.vuelto ?? 0), 0);
  return (
    <section className="mx-auto flex w-full max-w-lg flex-col rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
      <p className="text-sm font-semibold text-[#146C36]">Venta realizada correctamente</p>
      <h1 className="mt-1 text-2xl font-semibold">Venta {venta.numero}</h1>
      <p className="mt-2 text-3xl font-semibold text-[#32275F]">{pesos(venta.total)}</p>
      <ul className="mt-3 space-y-1 text-sm">
        {venta.pagos.map((pago, indice) => (
          <li key={`${pago.medio}-${indice}`} className="flex justify-between gap-3">
            <span>{MEDIOS.find((medio) => medio.id === pago.medio)?.nombre ?? pago.medio}</span>
            <span>{pesos(pago.importe)}</span>
          </li>
        ))}
      </ul>
      {vuelto > 0 && <p className="mt-3 rounded-xl bg-[#F7F4FC] px-3 py-2 text-sm">Vuelto {pesos(textoImporte(vuelto))}</p>}
      <div className="mt-5 grid gap-2">
        <a href="/app/ventas" className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#32275F] font-semibold text-white">Nueva venta</a>
        <a href={`/app/ventas/${venta.id}`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#32275F] font-medium text-[#32275F]">Ver comprobante</a>
        <a href={`/app/ventas/${venta.id}`} className="inline-flex min-h-11 items-center justify-center rounded-full border border-line font-medium">Imprimir comprobante</a>
        <a href="/app/ventas/caja" className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-[#32275F]">Ir a caja</a>
      </div>
    </section>
  );
}

export function Puesto({ prendas, responsable, puedeDescontar, usuarioId, comercioId }: { prendas: PrendaCaja[]; responsable: string; puedeDescontar: boolean; usuarioId: string; comercioId: string }) {
  const router = useRouter();
  const clave = useRef(crypto.randomUUID());
  const enviandoRef = useRef(false);
  const [consulta, setConsulta] = useState('');
  const [orden, setOrden] = useState<OrdenLista>('nombre-asc');
  const [categoria, setCategoria] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [descuentoTipo, setDescuentoTipo] = useState<'ninguno' | 'importe' | 'porcentaje'>('ninguno');
  const [descuentoValor, setDescuentoValor] = useState('');
  const [cobro, setCobro] = useState<Cobro>(null);
  const [editor, setEditor] = useState<string | null>(null);
  const parametros = useSearchParams();
  const vista = parametros.get('cobro') === '1' ? 'cobro' : 'productos';
  const [filtros, setFiltros] = useState(false);
  const [pantallaBaja, setPantallaBaja] = useState(false);
  const [resumen, setResumen] = useState(false);
  const [avisoEscaneo, setAvisoEscaneo] = useState<ConfirmacionLectura | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const scrollLista = useRef(0);
  const carritoRef = useRef(carrito);
  carritoRef.current = carrito;
  const confirmarRef = useRef<HTMLButtonElement>(null);
  const avisoTimer = useRef(0);
  const prendasRef = useRef(prendas);
  prendasRef.current = prendas;
  const [acercar, setAcercar] = useState(0);
  const [listo, setListo] = useState(false);
  const [retomada, setRetomada] = useState(false);
  const claveBorrador = usuarioId && comercioId ? `tienda-stock-venta:${usuarioId}:${comercioId}` : '';

  const visibles = useMemo(() => {
    const texto = consulta.trim().toLowerCase();
    return prendas.filter((prenda) => {
      const coincide = !texto || prenda.nombre.toLowerCase().includes(texto) || String(prenda.codigo).includes(texto);
      return coincide && (!categoria || prenda.categoria === categoria) && (!talle || prenda.talle === talle) && (!color || prenda.color === color);
    }).sort(compararOrden(orden));
  }, [categoria, color, consulta, orden, prendas, talle]);

  const gruposVisibles = useMemo(
    () => agruparVariantes(visibles).sort((a, b) => compararOrden(orden)(a.muestra, b.muestra)),
    [orden, visibles],
  );

  useEffect(() => {
    const vistaVisual = window.visualViewport;
    const ajustarTeclado = () => {
      if (!vistaVisual) return;
      const tapa = Math.max(0, window.innerHeight - vistaVisual.height - vistaVisual.offsetTop);
      document.documentElement.style.setProperty('--teclado', `${Math.round(tapa)}px`);
    };
    const consultaAltura = window.matchMedia('(max-height: 540px)');
    const aplicarAltura = () => setPantallaBaja(consultaAltura.matches);
    aplicarAltura();
    consultaAltura.addEventListener('change', aplicarAltura);
    ajustarTeclado();
    vistaVisual?.addEventListener('resize', ajustarTeclado);
    vistaVisual?.addEventListener('scroll', ajustarTeclado);
    return () => {
      vistaVisual?.removeEventListener('resize', ajustarTeclado);
      vistaVisual?.removeEventListener('scroll', ajustarTeclado);
      document.documentElement.style.removeProperty('--teclado');
      consultaAltura.removeEventListener('change', aplicarAltura);
    };
  }, []);

  useEffect(() => {
    const main = document.querySelector('main');
    if (!main) return;
    if (vista === 'productos') main.scrollTop = scrollLista.current;
    else main.scrollTop = 0;
  }, [vista]);

  useEffect(() => {
    if (!claveBorrador) {
      setListo(true);
      return;
    }
    const texto = sessionStorage.getItem(claveBorrador);
    if (texto) {
      try {
        const datos = JSON.parse(texto) as { lineas?: { id: string; tipo?: Linea['tipo']; valor?: string }[] };
        const restauradas: Linea[] = [];
        let faltan = false;
        for (const linea of datos.lineas ?? []) {
          const prenda = prendasRef.current.find((item) => item.id === linea.id);
          if (!prenda) {
            faltan = true;
            continue;
          }
          restauradas.push({
            prenda,
            tipo: linea.tipo === 'importe' || linea.tipo === 'porcentaje' ? linea.tipo : 'ninguno',
            valor: linea.valor ?? '',
          });
        }
        if (restauradas.length > 0) {
          carritoRef.current = restauradas;
          setCarrito(restauradas);
          setRetomada(true);
          if (faltan) setError('Algunas unidades ya no están disponibles y salieron de la venta.');
        } else sessionStorage.removeItem(claveBorrador);
      } catch {
        sessionStorage.removeItem(claveBorrador);
      }
    }
    setListo(true);
  }, [claveBorrador]);

  useEffect(() => {
    if (!listo || !claveBorrador) return;
    if (carrito.length === 0) {
      sessionStorage.removeItem(claveBorrador);
      return;
    }
    sessionStorage.setItem(claveBorrador, JSON.stringify({
      lineas: carrito.map((linea) => ({ id: linea.prenda.id, tipo: linea.tipo, valor: linea.valor })),
    }));
  }, [carrito, claveBorrador, listo]);

  useEffect(() => () => window.clearTimeout(avisoTimer.current), []);

  const cuentas = useMemo(() => {
    const subtotal = carrito.reduce((suma, linea) => suma + centavos(linea.prenda.precio), 0);
    const descuentos = carrito.reduce((suma, linea) => suma + descuentoDe(centavos(linea.prenda.precio), linea.tipo, linea.valor), 0);
    const base = subtotal - descuentos;
    const general = descuentoDe(base, descuentoTipo, descuentoValor);
    return { subtotal, descuentos: descuentos + general, general, total: base - general };
  }, [carrito, descuentoTipo, descuentoValor]);

  const resuelto = useMemo(() => {
    if (!cobro || cobro.tipo === 'unico') return [];
    if (cobro.tipo === 'efectivo') return [];
    const manual = cobro.lineas.reduce((suma, linea) => suma + (linea.manual ? (leerImporte(linea.importe) ?? 0) : 0), 0);
    const automaticas = cobro.lineas.filter((linea) => !linea.manual).length;
    return cobro.lineas.map((linea) => {
      const aplicado = linea.manual ? (leerImporte(linea.importe) ?? 0) : automaticas === 1 ? cuentas.total - manual : (leerImporte(linea.importe) ?? 0);
      return { ...linea, aplicado };
    });
  }, [cobro, cuentas.total]);

  const recibidoEfectivo = cobro?.tipo === 'efectivo' ? (cobro.exacto ? cuentas.total : leerImporte(cobro.recibido)) : null;
  const vueltoUnico = cobro?.tipo === 'efectivo' && recibidoEfectivo !== null ? recibidoEfectivo - cuentas.total : null;
  const sumaCombinada = resuelto.reduce((suma, linea) => suma + linea.aplicado, 0);
  const saldoCombinado = cobro?.tipo === 'combinado' ? cuentas.total - sumaCombinada : 0;
  const combinadoValido = cobro?.tipo === 'combinado'
    && resuelto.length >= 2
    && saldoCombinado === 0
    && resuelto.every((linea) => linea.aplicado > 0)
    && resuelto.every((linea) => {
      if (linea.medio !== 'efectivo') return true;
      const recibido = linea.vuelto ? leerImporte(linea.recibido) : linea.aplicado;
      return recibido !== null && recibido >= linea.aplicado;
    });

  function detallePrenda(prenda: PrendaCaja) {
    const talle = prenda.talle || 'Sin talle';
    const color = prenda.color ? prenda.color.charAt(0).toLocaleUpperCase('es-AR') + prenda.color.slice(1) : 'Sin color';
    return `${prenda.nombre} · ${talle} · ${color}`;
  }

  function publicarAviso(aviso: ConfirmacionLectura | null) {
    window.clearTimeout(avisoTimer.current);
    setAvisoEscaneo(aviso);
    if (!aviso) return;
    avisoTimer.current = window.setTimeout(() => setAvisoEscaneo(null), 3200);
  }

  function agregar(prenda: PrendaCaja) {
    if (carritoRef.current.some((linea) => linea.prenda.id === prenda.id)) {
      publicarAviso({
        titulo: `Ya estaba: #${prenda.codigo}`,
        detalle: detallePrenda(prenda),
      });
      setError(`La unidad ${prenda.codigo} ya está en el carrito.`);
      return;
    }
    const siguiente = [...carritoRef.current, { prenda, tipo: 'ninguno' as const, valor: '' }];
    carritoRef.current = siguiente;
    setCarrito(siguiente);
    publicarAviso({
      titulo: `Agregado: #${prenda.codigo}`,
      detalle: detallePrenda(prenda),
    });
    setError(null);
  }

  function mostrarConfirmacion() {
    setAcercar((valor) => valor + 1);
  }

  function mostrarSegundo() {
    window.setTimeout(() => {
      document.querySelector<HTMLElement>('[aria-label="Segundo medio"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
  }

  useEffect(() => {
    if (acercar === 0 || !puedeConfirmar()) return;
    const id = window.setTimeout(() => {
      confirmarRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(id);
  }, [acercar]);

  function abrirCobro() {
    if (carrito.length === 0) return;
    setError(null);
    scrollLista.current = document.querySelector('main')?.scrollTop ?? 0;
    const url = new URL(window.location.href);
    url.searchParams.set('cobro', '1');
    router.push(`${url.pathname}${url.search}`);
  }

  function volverAlCatalogo() {
    if (parametros.get('cobro') === '1') router.back();
  }

  function vaciarVenta() {
    carritoRef.current = [];
    setCarrito([]);
    setCobro(null);
    setEditor(null);
    setError(null);
    publicarAviso(null);
    setResumen(false);
    setRetomada(false);
    if (claveBorrador) sessionStorage.removeItem(claveBorrador);
    clave.current = crypto.randomUUID();
    volverAlCatalogo();
  }

  function quitar(id: string) {
    const linea = carritoRef.current.find((item) => item.prenda.id === id);
    const siguiente = carritoRef.current.filter((item) => item.prenda.id !== id);
    carritoRef.current = siguiente;
    setCarrito(siguiente);
    setEditor((actual) => (actual === id ? null : actual));
    setError(null);
    if (siguiente.length === 0) {
      vaciarVenta();
      return;
    }
    if (linea) publicarAviso({ titulo: `Quitado: #${linea.prenda.codigo}`, detalle: detallePrenda(linea.prenda) });
  }

  function quitarUltima(ids: string[]) {
    const linea = [...carritoRef.current].reverse().find((item) => ids.includes(item.prenda.id));
    if (linea) quitar(linea.prenda.id);
  }

  async function buscarCodigo(codigo: string) {
    const encontrada = prendas.find((prenda) => String(prenda.codigo) === codigo);
    if (encontrada) {
      agregar(encontrada);
      return;
    }
    setConsulta('');
    setError(await estadoDeCodigo(Number(codigo)));
  }

  function elegirMedio(medio: MedioPago | 'combinado') {
    setError(null);
    if (medio === 'combinado') {
      setCobro({ tipo: 'combinado', lineas: [{ medio: 'efectivo', importe: '', manual: true, recibido: '', vuelto: false }] });
      return;
    }
    if (medio === 'efectivo') {
      setCobro({ tipo: 'efectivo', recibido: '', exacto: false });
      return;
    }
    setCobro({ tipo: 'unico', medio });
    mostrarConfirmacion();
  }

  function puedeConfirmar() {
    if (carrito.length === 0 || cuentas.total < 0 || enviando) return false;
    if (!cobro) return false;
    if (cobro.tipo === 'unico') return cuentas.total > 0;
    if (cobro.tipo === 'efectivo') return recibidoEfectivo !== null && vueltoUnico !== null && vueltoUnico >= 0 && cuentas.total > 0;
    return combinadoValido;
  }

  function ventaVigente() {
    const siguientes: Linea[] = [];
    let cambio = false;
    for (const linea of carritoRef.current) {
      const actual = prendas.find((item) => item.id === linea.prenda.id);
      if (!actual) {
        cambio = true;
        continue;
      }
      if (actual.precio !== linea.prenda.precio) cambio = true;
      siguientes.push({ ...linea, prenda: actual });
    }
    if (!cambio) return true;
    carritoRef.current = siguientes;
    setCarrito(siguientes);
    setError('La disponibilidad o el precio cambiaron. Revisá la venta antes de confirmar.');
    return false;
  }

  async function confirmar() {
    if (!puedeConfirmar() || enviandoRef.current || !cobro) return;
    if (!ventaVigente()) return;
    enviandoRef.current = true;
    setEnviando(true);
    setError(null);
    const pagos = cobro.tipo === 'unico'
      ? [{ medio: cobro.medio, importe: textoImporte(cuentas.total) }]
      : cobro.tipo === 'efectivo'
        ? [{ medio: 'efectivo', importe: textoImporte(cuentas.total), recibido: textoImporte(recibidoEfectivo ?? 0) }]
        : resuelto.map((linea) => (
          linea.medio === 'efectivo'
            ? { medio: linea.medio, importe: textoImporte(linea.aplicado), recibido: textoImporte(linea.vuelto ? (leerImporte(linea.recibido) ?? 0) : linea.aplicado) }
            : { medio: linea.medio, importe: textoImporte(linea.aplicado) }
        ));
    const resultado = await confirmarVenta({
      clave: clave.current,
      items: carrito.map((linea) => ({ piezaId: linea.prenda.id, tipo: linea.tipo, valor: valorSql(linea.tipo, linea.valor) })),
      descuentoTipo,
      descuentoValor: valorSql(descuentoTipo, descuentoValor),
      pagos,
    });
    if ('error' in resultado && resultado.error) {
      enviandoRef.current = false;
      setEnviando(false);
      setError(resultado.error);
      return;
    }
    if ('venta' in resultado && resultado.venta?.id) {
      if (claveBorrador) sessionStorage.removeItem(claveBorrador);
      router.push(`/app/ventas?venta=${resultado.venta.id}`);
      return;
    }
    enviandoRef.current = false;
    setEnviando(false);
  }

  const botonMedio = (medio: MedioPago | 'combinado', nombre: string) => {
    const activo = (medio === 'combinado' && cobro?.tipo === 'combinado')
      || (medio === 'efectivo' && cobro?.tipo === 'efectivo')
      || (cobro?.tipo === 'unico' && cobro.medio === medio);
    return (
      <button
        key={medio}
        type="button"
        aria-pressed={activo}
        onClick={() => elegirMedio(medio)}
        className={`min-h-10 w-full rounded-full px-2 text-sm font-semibold ${activo ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F] ring-1 ring-[#D9D3EA]'}`}
      >
        {nombre}
      </button>
    );
  };

  return (
    <div className="flex w-full flex-col lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      <header className="shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className={`text-xs font-medium text-[#32275F] ${pantallaBaja ? 'sr-only' : ''}`}>Caja abierta · {responsable}</p>
            <h1 className={`font-semibold tracking-tight ${pantallaBaja ? 'text-base' : 'text-xl'}`}>Venta</h1>
          </div>
          <div className="flex gap-2 text-sm font-medium">
            <a href="/app/ventas/caja" className={`inline-flex items-center rounded-full bg-white px-3 text-[#32275F] ${pantallaBaja ? 'min-h-8' : 'min-h-10'}`}>Caja</a>
            <a href="/app/ventas/historial" className={`inline-flex items-center rounded-full bg-white px-3 text-[#32275F] ${pantallaBaja ? 'min-h-8' : 'min-h-10'}`}>Historial</a>
          </div>
        </div>
        <div className={`${vista === 'cobro' ? 'hidden lg:block' : ''}`}>
          <div className="mt-2 grid gap-2 [@media(max-height:540px)]:mt-1 [@media(max-height:540px)]:grid-cols-2">
            <LectorCodigo onCodigo={(codigo) => void buscarCodigo(codigo)} confirmacion={avisoEscaneo} />
            <label className="block min-w-0">
              <span className="sr-only">Buscar por nombre</span>
              <input
                value={consulta}
                placeholder="Nombre"
                onChange={(evento) => setConsulta(evento.target.value)}
                onKeyDown={(evento) => {
                  if (evento.key !== 'Enter') return;
                  evento.preventDefault();
                  const codigo = consulta.trim();
                  if (/^\d+$/.test(codigo)) void buscarCodigo(codigo);
                }}
                className="min-h-11 w-full rounded-xl border border-line bg-white px-3"
              />
            </label>
          </div>
          {pantallaBaja && (
            <button type="button" aria-expanded={filtros} onClick={() => setFiltros((valor) => !valor)} className="mt-1 min-h-10 text-sm font-medium text-[#32275F]">
              {filtros ? 'Ocultar filtros' : 'Filtros'}
            </button>
          )}
          {(!pantallaBaja || filtros) && <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SelectorOrden valor={orden} onChange={setOrden} />
            <select aria-label="Categoría" value={categoria} onChange={(evento) => setCategoria(evento.target.value)} className="min-h-10 rounded-lg border border-line bg-white px-2 text-sm">
              <option value="">Categoría</option>
              {opciones(prendas.map((prenda) => prenda.categoria)).map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Talle" value={talle} onChange={(evento) => setTalle(evento.target.value)} className="min-h-10 rounded-lg border border-line bg-white px-2 text-sm">
              <option value="">Talle</option>
              {opciones(prendas.map((prenda) => prenda.talle)).map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Color" value={color} onChange={(evento) => setColor(evento.target.value)} className="min-h-10 rounded-lg border border-line bg-white px-2 text-sm">
              <option value="">Color</option>
              {opciones(prendas.map((prenda) => prenda.color)).map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>}
        </div>
      </header>

      <div className="mt-2 flex flex-col gap-3 lg:grid lg:h-0 lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)] lg:overflow-hidden">
        <section className={`${vista === 'cobro' ? 'hidden lg:block' : ''} ${resumen ? 'pb-64' : 'pb-28'} lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0`}>
          {retomada && carrito.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#E7E2FF] px-3 py-2 text-sm text-[#32275F]">
              <p className="min-w-0 flex-1">Hay una venta en preparación.</p>
              <button type="button" onClick={() => setRetomada(false)} className="min-h-10 font-medium">Continuar</button>
              <button type="button" onClick={() => { setRetomada(false); vaciarVenta(); }} className="min-h-10 text-[#8E2424]">Descartar</button>
            </div>
          )}
          <ul className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
            {gruposVisibles.map((grupo) => {
              const ocupadas = new Set(carrito.map((linea) => linea.prenda.id));
              const enVenta = grupo.unidades.filter((unidad) => ocupadas.has(unidad.id)).length;
              const restantes = grupo.unidades.length - enVenta;
              const foto = grupo.unidades.find((unidad) => unidad.foto)?.foto ?? null;
              const muestra = grupo.muestra;
              return (
                <li key={`${muestra.modeloId ?? muestra.id}|${muestra.talle}|${muestra.color}|${muestra.precio}`} className="relative">
                  <button
                    type="button"
                    disabled={restantes === 0}
                    onClick={() => {
                      const unidad = siguienteDisponible(grupo.unidades, ocupadas);
                      if (!unidad) {
                        setError('No quedan unidades de esa variante fuera de esta venta.');
                        return;
                      }
                      agregar(unidad);
                    }}
                    className={`flex w-full min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 pr-11 text-left disabled:opacity-100 ${restantes === 0 ? 'bg-[#E4DFF8] ring-2 ring-[#32275F]' : enVenta > 0 ? 'bg-[#F4F1FF] ring-2 ring-[#6D5BD0]' : 'bg-white'}`}
                  >
                    <FotoPrenda src={foto} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{muestra.nombre}</span>
                      <span className="block text-xs leading-4 text-muted">{muestra.talle || 'Sin talle'} · {muestra.color ? muestra.color.charAt(0).toLocaleUpperCase('es-AR') + muestra.color.slice(1) : 'Sin color'}</span>
                      <span className="block text-xs leading-4 text-[#32275F]">Stock: {grupo.unidades.length}</span>
                      <span className="block text-xs leading-4 text-[#32275F]">En esta venta: {enVenta} · Restantes: {restantes}</span>
                      <span className="block text-xs leading-4 text-muted">{referenciaCodigos(grupo.unidades.map((unidad) => unidad.codigo))}</span>
                    </span>
                    <span className="shrink-0 pt-6 text-right text-sm font-semibold">{pesos(muestra.precio)}<span className="block text-[10px] font-normal text-muted">por unidad</span></span>
                  </button>
                  {enVenta > 0 && (
                    <button
                      type="button"
                      aria-label={`Quitar una unidad de ${muestra.nombre}`}
                      onClick={() => quitarUltima(grupo.unidades.map((unidad) => unidad.id))}
                      className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-full text-lg font-semibold leading-none text-[#32275F]"
                    >
                      ×
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {gruposVisibles.length === 0 && <p className="py-6 text-sm text-muted">Ninguna unidad disponible coincide.</p>}
        </section>

        <section className={`${vista === 'productos' ? 'hidden lg:flex' : 'flex'} flex-col rounded-2xl bg-white shadow-[0_8px_24px_rgba(50,39,95,0.06)] lg:h-full lg:min-h-0 lg:overflow-y-auto`} style={{ paddingBottom: 'var(--teclado, 0px)' }}>
          <div className="flex shrink-0 items-center justify-between px-3 pt-2 lg:hidden">
            <button type="button" onClick={volverAlCatalogo} className="min-h-10 text-sm font-medium text-[#32275F]">← Productos</button>
            <button type="button" onClick={vaciarVenta} className="min-h-10 text-sm text-[#8E2424]">Vaciar</button>
          </div>
          <div className="hidden shrink-0 items-center justify-between px-3 pt-2 lg:flex">
            <h2 className="text-sm font-semibold">Cobro</h2>
            <button type="button" onClick={vaciarVenta} className="min-h-10 text-sm font-medium text-[#32275F]">Cancelar</button>
          </div>
          <ul className="px-3">
            {carrito.map((linea) => {
              const base = centavos(linea.prenda.precio);
              const descuento = descuentoDe(base, linea.tipo, linea.valor);
              const abierto = editor === linea.prenda.id;
              return (
                <li key={linea.prenda.id} className="border-b border-[#F0ECF7] py-1.5">
                  <div className="flex items-start gap-2">
                    <FotoPrenda src={linea.prenda.foto} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-medium">{linea.prenda.nombre}</p>
                        <button type="button" onClick={() => quitar(linea.prenda.id)} className="min-h-10 shrink-0 text-xs text-[#8E2424]">Quitar</button>
                      </div>
                      <p className="text-xs text-muted">#{linea.prenda.codigo} · {linea.prenda.talle} · {linea.prenda.color}</p>
                      <p className="text-sm">{pesos(linea.prenda.precio)}{descuento > 0 ? ` − ${pesos(textoImporte(descuento))} = ${pesos(textoImporte(base - descuento))}` : ''}</p>
                    </div>
                  </div>
                  {puedeDescontar && !abierto && descuento === 0 && (
                    <button type="button" onClick={() => setEditor(linea.prenda.id)} className="min-h-10 text-sm font-medium text-[#32275F]">Descuento</button>
                  )}
                  {puedeDescontar && descuento > 0 && !abierto && (
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-medium text-[#32275F]">Descuento − {pesos(textoImporte(descuento))}</span>
                      <button type="button" onClick={() => setEditor(linea.prenda.id)} className="min-h-10 font-medium text-[#32275F]">Modificar</button>
                      <button type="button" onClick={() => setCarrito((actual) => actual.map((item) => item.prenda.id === linea.prenda.id ? { ...item, tipo: 'ninguno', valor: '' } : item))} className="min-h-10 text-[#8E2424]">Quitar descuento</button>
                    </p>
                  )}
                  {puedeDescontar && abierto && (
                    <div className="mt-1 flex gap-2">
                      <select aria-label={`Descuento de ${linea.prenda.nombre}`} value={linea.tipo === 'ninguno' ? '' : linea.tipo} onChange={(evento) => setCarrito((actual) => actual.map((item) => item.prenda.id === linea.prenda.id ? { ...item, tipo: (evento.target.value || 'ninguno') as Linea['tipo'] } : item))} className="min-h-10 rounded-lg border border-line px-2 text-sm">
                        <option value="">Tipo</option>
                        <option value="porcentaje">Porcentaje</option>
                        <option value="importe">Importe</option>
                      </select>
                      <input aria-label="Valor del descuento" inputMode="decimal" placeholder={linea.tipo === 'importe' ? '1000' : '10'} value={linea.valor} onChange={(evento) => setCarrito((actual) => actual.map((item) => item.prenda.id === linea.prenda.id ? { ...item, valor: evento.target.value } : item))} className="min-h-10 w-24 rounded-lg border border-line px-2" />
                      <button type="button" onClick={() => setEditor(null)} className="min-h-10 text-sm font-medium text-[#32275F]">Listo</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {carrito.length === 0 && <p className="px-3 py-3 text-sm text-muted">Elegí una prenda.</p>}
          <div className="border-t border-[#F0ECF7] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {carrito.length > 0 && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span>Subtotal {pesos(textoImporte(cuentas.subtotal))}</span>
                {puedeDescontar && editor !== 'general' && cuentas.general === 0 && (
                  <button type="button" onClick={() => setEditor('general')} className="min-h-10 font-medium text-[#32275F]">Aplicar descuento general</button>
                )}
              </div>
            )}
            {puedeDescontar && cuentas.general > 0 && editor !== 'general' && (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium text-[#32275F]">Descuento general − {pesos(textoImporte(cuentas.general))}</span>
                <button type="button" onClick={() => setEditor('general')} className="min-h-10 font-medium text-[#32275F]">Modificar</button>
                <button type="button" onClick={() => { setDescuentoTipo('ninguno'); setDescuentoValor(''); }} className="min-h-10 text-[#8E2424]">Quitar descuento</button>
              </p>
            )}
            {puedeDescontar && editor === 'general' && (
              <div className="mt-1 flex gap-2">
                <select aria-label="Descuento de la venta" value={descuentoTipo === 'ninguno' ? '' : descuentoTipo} onChange={(evento) => setDescuentoTipo((evento.target.value || 'ninguno') as typeof descuentoTipo)} className="min-h-10 flex-1 rounded-lg border border-line px-2 text-sm">
                  <option value="">Tipo</option>
                  <option value="porcentaje">Porcentaje</option>
                  <option value="importe">Importe</option>
                </select>
                <input aria-label="Valor del descuento general" inputMode="decimal" placeholder={descuentoTipo === 'importe' ? '1000' : '10'} value={descuentoValor} onChange={(evento) => setDescuentoValor(evento.target.value)} className="min-h-10 w-24 rounded-lg border border-line px-2" />
                <button type="button" onClick={() => setEditor(null)} className="min-h-10 text-sm font-medium text-[#32275F]">Listo</button>
              </div>
            )}
            <p className="mt-1 text-xs uppercase tracking-wide text-muted">Total</p>
            <p className="text-2xl font-semibold leading-none text-[#32275F]">{pesos(textoImporte(cuentas.total))}</p>
            <p className="text-xs text-muted">{carrito.length} {carrito.length === 1 ? 'prenda' : 'prendas'} · Ahorro {pesos(textoImporte(cuentas.descuentos))}</p>

            <div className="mt-2 grid grid-cols-6 gap-1.5">
              <div className="col-span-2">{botonMedio('efectivo', 'Efectivo')}</div>
              <div className="col-span-2">{botonMedio('debito', 'Débito')}</div>
              <div className="col-span-2">{botonMedio('credito', 'Crédito')}</div>
              <div className="col-span-3">{botonMedio('transferencia', 'Transferencia')}</div>
              <div className="col-span-3">{botonMedio('billetera_virtual', 'Billetera virtual')}</div>
              <div className="col-span-4 col-start-2">{botonMedio('combinado', 'Pago combinado')}</div>
            </div>

            {cobro?.tipo === 'unico' && (
              <p className="mt-2 text-sm font-medium">{MEDIOS.find((medio) => medio.id === cobro.medio)?.nombre} {pesos(textoImporte(cuentas.total))}</p>
            )}
            {cobro?.tipo === 'efectivo' && (
              <div className="mt-2 space-y-1">
                <p className="text-sm">Efectivo {pesos(textoImporte(cuentas.total))}</p>
                <Campo id="efectivo-recibido" etiqueta="Efectivo recibido" valor={cobro.exacto ? importeNatural(cuentas.total) : cobro.recibido} alCambiar={(valor) => setCobro({ tipo: 'efectivo', recibido: valor, exacto: false })} alTerminar={mostrarConfirmacion} />
                <button type="button" onClick={() => setCobro({ tipo: 'efectivo', recibido: importeNatural(cuentas.total), exacto: true })} className="min-h-10 rounded-full bg-[#E7E2FF] px-3 text-sm font-semibold text-[#32275F]">Importe exacto</button>
                {recibidoEfectivo !== null && vueltoUnico !== null && vueltoUnico >= 0 && (
                  <p className="text-sm">Recibido {pesos(textoImporte(recibidoEfectivo))} · Vuelto {pesos(textoImporte(vueltoUnico))}</p>
                )}
                {recibidoEfectivo !== null && vueltoUnico !== null && vueltoUnico < 0 && (
                  <p role="alert" className="text-sm text-[#8E2424]">Faltan {pesos(textoImporte(-vueltoUnico))}. Usá un pago combinado o un importe mayor.</p>
                )}
              </div>
            )}
            {cobro?.tipo === 'combinado' && (
              <Combinado lineas={cobro.lineas} resuelto={resuelto} total={cuentas.total} saldo={saldoCombinado} alCambiar={(valor) => setCobro(valor)} alListo={mostrarConfirmacion} alImporte={mostrarSegundo} />
            )}
            {error && <p role="alert" className="mt-2 rounded-xl bg-[#F8E8E8] px-3 py-2 text-sm text-[#8E2424]">{error}</p>}
            <button ref={confirmarRef} type="button" disabled={!puedeConfirmar()} onClick={() => void confirmar()} className="mt-2 min-h-12 w-full scroll-mb-3 rounded-full bg-[#32275F] text-base font-semibold text-white disabled:opacity-40">
              {enviando ? 'Confirmando…' : 'Confirmar venta'}
            </button>
          </div>
        </section>
      </div>

      <div className={`${vista === 'cobro' ? 'hidden' : ''} sticky bottom-0 z-20 mt-2 bg-[#F6F3FC] lg:hidden`} style={{ paddingBottom: 'var(--teclado, 0px)' }}>
        {resumen && carrito.length > 0 && (
          <ul className="absolute inset-x-0 bottom-full mb-1 max-h-36 overflow-y-auto rounded-2xl bg-white px-3 py-2 text-sm shadow-[0_8px_24px_rgba(50,39,95,0.12)]">
            {carrito.map((linea, indice) => (
              <li key={linea.prenda.id} className="flex items-center gap-1 py-0.5">
                <span className="min-w-0 flex-1 truncate">{indice + 1}. #{linea.prenda.codigo} · {linea.prenda.talle || '—'} · {linea.prenda.color || '—'}</span>
                <span className="shrink-0">{pesos(linea.prenda.precio)}</span>
                <button type="button" aria-label={`Quitar #${linea.prenda.codigo}`} onClick={() => quitar(linea.prenda.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base leading-none text-[#8E2424]">×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2 pb-[max(0rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => setResumen((valor) => !valor)} className="min-h-12 min-w-0 flex-1 rounded-full bg-white px-3 text-left text-sm font-medium text-[#32275F] ring-1 ring-[#D9D3EA]">
            {carrito.length} {carrito.length === 1 ? 'prenda' : 'prendas'} · {pesos(textoImporte(cuentas.total))}
          </button>
          <button type="button" onClick={abrirCobro} disabled={carrito.length === 0} className="min-h-12 shrink-0 rounded-full bg-[#32275F] px-4 text-sm font-semibold text-white disabled:opacity-40">Cobrar</button>
        </div>
      </div>
    </div>
  );
}
