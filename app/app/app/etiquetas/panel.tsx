'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { CodigoBarras } from '@/components/codigo-barras';
import { LectorCodigo, type ConfirmacionLectura } from '@/components/lector-codigo';
import { SelectorOrden } from '@/components/selector-orden';
import { compararOrden, type OrdenLista } from '@/lib/listas/orden';
import { anchoDeModulo } from '@/lib/etiquetas/code128';
import { FotoPrenda } from '@/components/foto-prenda';
import { fechaNumerica, pesos } from '@/lib/inventario/formato';

export type UnidadEtiqueta = {
  id: string;
  codigo: number;
  nombre: string;
  categoria: string;
  talle: string;
  color: string;
  precio: number;
  fecha: string;
  loteId: string | null;
  foto: string | null;
};

export type LoteEtiqueta = {
  id: string;
  texto: string;
};

type Diseno = {
  soporte: 'unidad' | 'a4';
  ancho: number;
  alto: number;
  margen: number;
  separacion: number;
  margenHoja: number;
  comercio: boolean;
  logo: boolean;
  nombre: boolean;
  talle: boolean;
  color: boolean;
  precio: boolean;
  barras: boolean;
  numero: boolean;
};

const INICIAL: Diseno = {
  soporte: 'unidad',
  ancho: 50,
  alto: 30,
  margen: 1.5,
  separacion: 2,
  margenHoja: 8,
  comercio: true,
  logo: true,
  nombre: true,
  talle: true,
  color: true,
  precio: true,
  barras: true,
  numero: true,
};

const CLAVE = 'tienda-stock-etiquetas';
const POR_PAGINA = 40;
const MM = 3.7795275591;

function acotar(valor: unknown, minimo: number, maximo: number, respaldo: number) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return respaldo;
  return Math.min(maximo, Math.max(minimo, numero));
}

function leerDiseno(guardado: string): Diseno {
  const dato = JSON.parse(guardado) as Partial<Diseno>;
  return {
    ...INICIAL,
    soporte: dato.soporte === 'a4' ? 'a4' : 'unidad',
    ancho: acotar(dato.ancho, 25, 120, INICIAL.ancho),
    alto: acotar(dato.alto, 20, 160, INICIAL.alto),
    margen: acotar(dato.margen, 0, 6, INICIAL.margen),
    separacion: acotar(dato.separacion, 0, 12, INICIAL.separacion),
    margenHoja: acotar(dato.margenHoja, 0, 20, INICIAL.margenHoja),
    comercio: dato.comercio !== false,
    logo: dato.logo !== false,
    nombre: dato.nombre !== false,
    talle: dato.talle !== false,
    color: dato.color !== false,
    precio: dato.precio !== false,
    barras: dato.barras !== false,
    numero: dato.numero !== false,
  };
}

function medidas(diseno: Diseno) {
  const utilesAncho = 210 - diseno.margenHoja * 2;
  const utilesAlto = 297 - diseno.margenHoja * 2;
  const columnas = Math.max(1, Math.floor((utilesAncho + diseno.separacion) / (diseno.ancho + diseno.separacion)));
  const filas = Math.max(1, Math.floor((utilesAlto + diseno.separacion) / (diseno.alto + diseno.separacion)));
  const entra = diseno.ancho <= utilesAncho && diseno.alto <= utilesAlto;
  return { columnas, filas, porHoja: columnas * filas, entra };
}

function Etiqueta({
  unidad,
  diseno,
  comercio,
  logo,
}: {
  unidad: UnidadEtiqueta;
  diseno: Diseno;
  comercio: string;
  logo: string | null;
}) {
  const factor = Math.min(1, diseno.alto / 30);
  const detalle = [
    diseno.talle ? unidad.talle : '',
    diseno.color ? unidad.color : '',
  ].filter(Boolean).join(' · ');

  return (
    <article
      className="etiqueta"
      data-codigo={unidad.codigo}
      style={{
        width: `${diseno.ancho}mm`,
        height: `${diseno.alto}mm`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: `${0.35 * factor}mm`,
        padding: `${diseno.margen}mm`,
        overflow: 'hidden',
        background: '#fff',
        color: '#1b1840',
        fontFamily: 'Arial, Helvetica, sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.2mm', minWidth: 0 }}>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          {diseno.comercio ? (
            <strong style={{ display: 'block', fontSize: `${2.1 * factor}mm`, lineHeight: 1.1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
              {comercio}
            </strong>
          ) : null}
          {diseno.nombre ? (
            <p style={{ margin: 0, fontSize: `${2.5 * factor}mm`, fontWeight: 700, lineHeight: 1.1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
              {unidad.nombre}
            </p>
          ) : null}
          {detalle ? (
            <p style={{ margin: 0, fontSize: `${2.2 * factor}mm`, lineHeight: 1.1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{detalle}</p>
          ) : null}
        </div>
        {(diseno.precio || (diseno.logo && logo)) ? (
          <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', maxWidth: '14mm' }}>
            {diseno.logo && logo ? (
              <img src={logo} alt="" style={{ height: `${5.2 * factor}mm`, width: 'auto', maxWidth: '12mm', objectFit: 'contain' }} />
            ) : null}
            {diseno.precio ? (
              <strong style={{ fontSize: `${2.2 * factor}mm`, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{pesos(unidad.precio)}</strong>
            ) : null}
          </div>
        ) : null}
      </div>
      {diseno.barras ? (
        <div style={{ flex: '1 1 auto', minHeight: `${6 * factor}mm` }}>
          <CodigoBarras codigo={String(unidad.codigo)} />
        </div>
      ) : <div style={{ flex: '1 1 auto' }} />}
      {diseno.numero ? (
        <p style={{ margin: 0, textAlign: 'center', fontSize: `${2.3 * factor}mm`, letterSpacing: '0.08em', lineHeight: 1 }}>
          {unidad.codigo}
        </p>
      ) : null}
    </article>
  );
}

export function PanelEtiquetas({
  comercio,
  logo,
  unidades,
  lotes,
  piezasIniciales = [],
}: {
  comercio: string;
  logo: string | null;
  unidades: UnidadEtiqueta[];
  lotes: LoteEtiqueta[];
  piezasIniciales?: string[];
}) {
  const [diseno, setDiseno] = useState<Diseno>(INICIAL);
  const [codigo, setCodigo] = useState('');
  const [modelo, setModelo] = useState('');
  const [categoria, setCategoria] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [lote, setLote] = useState('');
  const [orden, setOrden] = useState<OrdenLista>('nombre-asc');
  const router = useRouter();
  const parametros = useSearchParams();
  const vistaMovil = parametros.get('vista') === '1';
  const [pagina, setPagina] = useState(0);
  const [indiceEtiqueta, setIndiceEtiqueta] = useState(0);
  const [verTodas, setVerTodas] = useState(false);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [leida, setLeida] = useState<ConfirmacionLectura | null>(null);
  const scrollListado = useRef(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [escala, setEscala] = useState(1);
  const [altoPreview, setAltoPreview] = useState(0);
  const marco = useRef<HTMLDivElement>(null);
  const contenido = useRef<HTMLDivElement>(null);
  const listo = useRef(false);
  const seleccionAplicada = useRef(false);
  const saltoInicial = useRef(false);

  useEffect(() => {
    const guardado = localStorage.getItem(CLAVE);
    if (guardado) {
      try {
        setDiseno(leerDiseno(guardado));
      } catch {
        // El diseño guardado no se puede leer: queda el formato inicial.
      }
    }
    listo.current = true;
  }, []);

  useEffect(() => {
    setPagina(0);
  }, [codigo, modelo, categoria, talle, color, desde, hasta, lote, orden]);

  useEffect(() => {
    if (seleccionAplicada.current || piezasIniciales.length === 0) return;
    seleccionAplicada.current = true;
    const validas = new Set(unidades.map((unidad) => unidad.id));
    setSeleccion(new Set(piezasIniciales.filter((id) => validas.has(id))));
  }, [piezasIniciales, unidades]);

  useEffect(() => {
    if (!listo.current) return;
    localStorage.setItem(CLAVE, JSON.stringify(diseno));
  }, [diseno]);

  const categorias = useMemo(
    () => [...new Set(unidades.map((unidad) => unidad.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [unidades],
  );
  const talles = useMemo(
    () => [...new Set(unidades.map((unidad) => unidad.talle).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
    [unidades],
  );
  const colores = useMemo(
    () => [...new Set(unidades.map((unidad) => unidad.color).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [unidades],
  );

  const visibles = useMemo(() => {
    const codigoBuscado = codigo.trim();
    const modeloBuscado = modelo.trim().toLocaleLowerCase('es');
    return unidades.filter((unidad) => {
      const dia = unidad.fecha.slice(0, 10);
      return (
        (!codigoBuscado || String(unidad.codigo).includes(codigoBuscado))
        && (!modeloBuscado || unidad.nombre.toLocaleLowerCase('es').includes(modeloBuscado))
        && (!categoria || unidad.categoria === categoria)
        && (!talle || unidad.talle === talle)
        && (!color || unidad.color === color)
        && (!desde || dia >= desde)
        && (!hasta || dia <= hasta)
        && (!lote || unidad.loteId === lote)
      );
    });
  }, [categoria, codigo, color, desde, hasta, lote, modelo, talle, unidades]);

  const ordenadas = useMemo(() => [...visibles].sort(compararOrden(orden)), [orden, visibles]);
  const paginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, paginas - 1);
  const paginaActual = ordenadas.slice(paginaSegura * POR_PAGINA, paginaSegura * POR_PAGINA + POR_PAGINA);
  const paginaCompleta = paginaActual.length > 0 && paginaActual.every((unidad) => seleccion.has(unidad.id));

  useEffect(() => {
    if (saltoInicial.current || seleccion.size === 0) return;
    saltoInicial.current = true;
    const indice = ordenadas.findIndex((unidad) => seleccion.has(unidad.id));
    if (indice >= POR_PAGINA) setPagina(Math.floor(indice / POR_PAGINA));
  }, [ordenadas, seleccion]);

  const elegidas = useMemo(
    () => unidades.filter((unidad) => seleccion.has(unidad.id)).sort(compararOrden(orden)),
    [orden, seleccion, unidades],
  );

  const grilla = medidas(diseno);
  const hojas = useMemo(() => {
    if (diseno.soporte === 'unidad') return elegidas.map((unidad) => [unidad]);
    const grupos: UnidadEtiqueta[][] = [];
    for (let indice = 0; indice < elegidas.length; indice += grilla.porHoja) {
      grupos.push(elegidas.slice(indice, indice + grilla.porHoja));
    }
    return grupos;
  }, [diseno.soporte, elegidas, grilla.porHoja]);

  const muestra = elegidas[0]?.codigo ?? unidades[0]?.codigo ?? 1000;
  const modulo = diseno.barras ? anchoDeModulo(diseno.ancho, diseno.margen, String(muestra)) : 1;
  const tamanoPagina = diseno.soporte === 'a4' ? 'A4 portrait' : `${diseno.ancho}mm ${diseno.alto}mm`;
  const anchoHoja = diseno.soporte === 'a4' ? 210 : diseno.ancho;

  useEffect(() => {
    const caja = marco.current;
    const dibujo = contenido.current;
    if (!caja || !dibujo) return;
    const medir = () => {
    const porAncho = caja.clientWidth / Math.max(dibujo.offsetWidth, 1);
    const tope = window.innerHeight < 540 ? 120 : 240;
    const porAlto = tope / Math.max(dibujo.offsetHeight, 1);
    const siguiente = Math.min(2.4, Math.max(0.12, Math.min(porAncho, porAlto)));
    setEscala(siguiente);
    setAltoPreview(dibujo.offsetHeight * siguiente);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(caja);
    observador.observe(dibujo);
    window.addEventListener('resize', medir);
    return () => {
      observador.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [anchoHoja, hojas, diseno, verTodas, indiceEtiqueta]);

  function cambiar(parcial: Partial<Diseno>) {
    setDiseno((actual) => ({ ...actual, ...parcial }));
  }

  function aplicarFormato(ancho: number, alto: number) {
    cambiar({ soporte: 'unidad', ancho, alto });
  }

  function marcar(id: string) {
    setSeleccion((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  }

  function marcarVisibles() {
    const ids = paginaActual.map((unidad) => unidad.id);
    const todos = ids.length > 0 && ids.every((id) => seleccion.has(id));
    setSeleccion((actual) => {
      const siguiente = new Set(actual);
      for (const id of ids) {
        if (todos) siguiente.delete(id);
        else siguiente.add(id);
      }
      return siguiente;
    });
  }

  function prepararImpresion(ids: string[]) {
    flushSync(() => setSeleccion(new Set(ids)));
    window.print();
  }

  function abrirVista() {
    scrollListado.current = document.querySelector('main')?.scrollTop ?? 0;
    const url = new URL(window.location.href);
    url.searchParams.set('vista', '1');
    router.push(`${url.pathname}${url.search}`);
  }

  function cerrarVista() {
    if (parametros.get('vista') === '1') router.back();
  }

  useEffect(() => {
    const main = document.querySelector('main');
    if (!main) return;
    if (vistaMovil) main.scrollTop = 0;
    else main.scrollTop = scrollListado.current;
  }, [vistaMovil]);

  useEffect(() => {
    setIndiceEtiqueta((actual) => Math.min(actual, Math.max(0, elegidas.length - 1)));
  }, [elegidas.length]);

  function alEscanear(leido: string) {
    const unidad = unidades.find((item) => String(item.codigo) === leido);
    if (!unidad) {
      setAviso(`El código ${leido} no está en este comercio.`);
      setLeida({ titulo: `Sin unidad #${leido}`, detalle: 'No está en este comercio.' });
      return;
    }
    setAviso(null);
    setLeida({ titulo: `Seleccionada: #${unidad.codigo}`, detalle: `${unidad.nombre} · ${unidad.talle} · ${unidad.color}` });
    setSeleccion(new Set([unidad.id]));
    setIndiceEtiqueta(0);
    marco.current?.scrollIntoView({ block: 'nearest' });
  }

  const campo = 'min-h-11 w-full min-w-0 rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm';
  const formatoActivo = (ancho: number, alto: number) =>
    diseno.soporte === 'unidad' && diseno.ancho === ancho && diseno.alto === alto;

  const dibujarHojas = (origen: string) => hojas.map((grupo, indice) => (
    diseno.soporte === 'a4' ? (
      <section
        key={`${origen}-${grupo.map((unidad) => unidad.id).join('-') || indice}`}
        className="hoja"
        style={{
          width: '210mm',
          minHeight: '297mm',
          boxSizing: 'border-box',
          display: 'grid',
          gridTemplateColumns: `repeat(${grilla.columnas}, ${diseno.ancho}mm)`,
          gap: `${diseno.separacion}mm`,
          alignContent: 'start',
          padding: `${diseno.margenHoja}mm`,
          background: '#fff',
        }}
      >
        {grupo.map((unidad) => <Etiqueta key={unidad.id} unidad={unidad} diseno={diseno} comercio={comercio} logo={logo} />)}
      </section>
    ) : (
      <div key={`${origen}-${grupo[0].id}`} className="pagina-termica" style={{ width: `${diseno.ancho}mm`, height: `${diseno.alto}mm`, overflow: 'hidden' }}>
        <Etiqueta unidad={grupo[0]} diseno={diseno} comercio={comercio} logo={logo} />
      </div>
    )
  ));

  return (
    <div>
      <style>{`
        .solo-impresion { display: none; }
        .etiqueta { border: 0.2mm solid #e4def5; }
        .hoja { margin-bottom: 6mm; box-shadow: 0 8px 24px rgba(36, 28, 84, 0.08); }
        @media print {
          @page { size: ${tamanoPagina}; margin: 0; }
          html, body {
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
          aside, .no-imprimir, .rejilla-etiquetas { display: none !important; }
          .h-dvh, .h-full, main {
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            box-shadow: none !important;
          }
          .solo-impresion { display: block !important; }
          .pagina-termica, .hoja {
            break-inside: avoid;
            page-break-inside: avoid;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            background: #fff !important;
          }
          .hoja {
            height: 297mm !important;
            min-height: 0 !important;
            max-height: 297mm !important;
            overflow: hidden !important;
          }
          .pagina-termica:not(:last-child), .hoja:not(:last-child) {
            break-after: page;
            page-break-after: always;
          }
          .etiqueta { border: none !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="no-imprimir">
        <h1 className="text-2xl font-semibold tracking-tight [@media(max-height:540px)]:text-lg">Etiquetas</h1>
        <p className="mt-1 text-sm text-muted [@media(max-height:540px)]:sr-only">Cada unidad conserva su código. Imprimir es opcional y no cambia el stock.</p>
      </div>

      <div className="rejilla-etiquetas mt-3 md:grid md:grid-cols-[minmax(0,13fr)_minmax(16rem,7fr)] md:items-start md:gap-4 [@media(max-height:540px)]:mt-1">
      <div className="no-imprimir min-w-0 md:max-h-[calc(100dvh-7.5rem)] md:overflow-y-auto">
        <LectorCodigo onCodigo={alEscanear} confirmacion={leida} />
        {aviso ? <p role="alert" className="mt-2 text-sm text-[#8E2424]">{aviso}</p> : null}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="min-w-0">
            <span className="mb-1 block text-xs text-muted">Código</span>
            <input value={codigo} onChange={(evento) => setCodigo(evento.target.value)} className={campo} inputMode="numeric" />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block text-xs text-muted">Modelo</span>
            <input value={modelo} onChange={(evento) => setModelo(evento.target.value)} className={campo} />
          </label>
        </div>

        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-[#32275F]">Más filtros</summary>
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Categoría</span>
              <select value={categoria} onChange={(evento) => setCategoria(evento.target.value)} className={campo}>
                <option value="">Todas</option>
                {categorias.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Talle</span>
              <select value={talle} onChange={(evento) => setTalle(evento.target.value)} className={campo}>
                <option value="">Todos</option>
                {talles.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Color</span>
              <select value={color} onChange={(evento) => setColor(evento.target.value)} className={campo}>
                <option value="">Todos</option>
                {colores.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Lote</span>
              <select value={lote} onChange={(evento) => setLote(evento.target.value)} className={campo}>
                <option value="">Todos</option>
                {lotes.map((item) => <option key={item.id} value={item.id}>{item.texto}</option>)}
              </select>
              <button type="button" disabled={!lote} onClick={() => prepararImpresion(unidades.filter((unidad) => unidad.loteId === lote).map((unidad) => unidad.id))} className="mt-2 min-h-11 rounded-full bg-white px-4 text-sm font-medium text-[#32275F] disabled:opacity-40">Imprimir lote</button>
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Ingreso desde</span>
              <input type="date" value={desde} onChange={(evento) => setDesde(evento.target.value)} className={campo} />
            </label>
            <label className="min-w-0">
              <span className="mb-1 block text-xs text-muted">Ingreso hasta</span>
              <input type="date" value={hasta} onChange={(evento) => setHasta(evento.target.value)} className={campo} />
            </label>
          </div>
        </details>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SelectorOrden valor={orden} onChange={setOrden} />
          <button type="button" onClick={marcarVisibles} className="min-h-11 rounded-full bg-white px-4 text-sm font-medium text-[#32275F]">
            {paginaCompleta ? `Quitar esta página (${paginaActual.length})` : `Elegir esta página (${paginaActual.length})`}
          </button>
          <button type="button" onClick={() => setSeleccion(new Set())} className="min-h-11 rounded-full bg-white px-4 text-sm font-medium text-[#32275F]">Limpiar</button>
        </div>

        <ul className="mt-3 flex flex-col gap-1.5 overflow-x-hidden pb-24 md:pb-0">
          {paginaActual.map((unidad) => (
            <li key={unidad.id} className="grid grid-cols-[auto_2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-white px-2 py-1">
              <input
                type="checkbox"
                checked={seleccion.has(unidad.id)}
                onChange={() => marcar(unidad.id)}
                aria-label={`Elegir ${unidad.codigo}`}
                className="h-6 w-6 accent-[#6D5BD0]"
              />
              <FotoPrenda src={unidad.foto} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">#{unidad.codigo} · {unidad.nombre}</span>
                <span className="block truncate text-xs text-muted">{unidad.talle} · {unidad.color} · {fechaNumerica(unidad.fecha)}</span>
              </span>
              <button type="button" onClick={() => prepararImpresion([unidad.id])} className="min-h-11 rounded-full px-3 text-sm font-medium text-[#32275F]">
                Imprimir
              </button>
            </li>
          ))}
          {ordenadas.length === 0 ? <li className="rounded-xl bg-white px-3 py-4 text-sm text-muted">Ninguna unidad coincide con ese filtro.</li> : null}
        </ul>
        {paginas > 1 ? (
          <div className="mt-3 flex items-center justify-between gap-2">
            <button type="button" disabled={paginaSegura === 0} onClick={() => setPagina((actual) => Math.max(0, actual - 1))} className="min-h-11 rounded-full bg-white px-4 text-sm disabled:opacity-40">Anterior</button>
            <p className="text-sm text-muted">{paginaSegura + 1} de {paginas}</p>
            <button type="button" disabled={paginaSegura >= paginas - 1} onClick={() => setPagina((actual) => actual + 1)} className="min-h-11 rounded-full bg-white px-4 text-sm disabled:opacity-40">Siguiente</button>
          </div>
        ) : null}
      </div>

      <div className={`${vistaMovil ? 'fixed inset-0 z-50 overflow-y-auto bg-[#F6F3FC] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]' : 'hidden'} md:static md:z-auto md:block md:max-h-[calc(100dvh-7.5rem)] md:overflow-y-auto md:bg-transparent md:p-0 md:top-0`}>
        <div className="no-imprimir">
        <button type="button" onClick={cerrarVista} className="mb-2 min-h-11 text-sm font-medium text-[#32275F] md:hidden">← Volver al listado</button>
        <div>
          <h2 className="text-base font-semibold [@media(max-height:540px)]:sr-only">Vista previa</h2>
          <div ref={marco} className="mt-2 overflow-hidden">
            <div style={{ height: elegidas.length === 0 ? undefined : altoPreview }}>
              {elegidas.length === 0 ? (
                <p className="text-sm text-muted">Elegí una o varias unidades para ver la etiqueta.</p>
              ) : (
                <div ref={contenido} style={{ width: diseno.soporte === 'a4' ? '210mm' : `${diseno.ancho}mm`, transform: `scale(${escala})`, transformOrigin: 'top left' }}>
                  {diseno.soporte === 'a4' && hojas[Math.min(indiceEtiqueta, hojas.length - 1)] ? (
                    <section className="hoja" style={{ width: '210mm', minHeight: '297mm', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: `repeat(${grilla.columnas}, ${diseno.ancho}mm)`, gap: `${diseno.separacion}mm`, alignContent: 'start', padding: `${diseno.margenHoja}mm`, background: '#fff' }}>
                      {hojas[Math.min(indiceEtiqueta, hojas.length - 1)].map((unidad) => <Etiqueta key={unidad.id} unidad={unidad} diseno={diseno} comercio={comercio} logo={logo} />)}
                    </section>
                  ) : verTodas ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2mm' }}>
                      {elegidas.map((unidad) => <Etiqueta key={unidad.id} unidad={unidad} diseno={diseno} comercio={comercio} logo={logo} />)}
                    </div>
                  ) : (
                    <Etiqueta unidad={elegidas[Math.min(indiceEtiqueta, elegidas.length - 1)]} diseno={diseno} comercio={comercio} logo={logo} />
                  )}
                </div>
              )}
            </div>
          </div>
          {elegidas.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" disabled={indiceEtiqueta <= 0} onClick={() => { setVerTodas(false); setIndiceEtiqueta((actual) => Math.max(0, actual - 1)); }} className="min-h-11 rounded-full bg-white px-3 text-sm disabled:opacity-40">Anterior</button>
              <p className="text-sm text-muted">{diseno.soporte === 'a4' ? `Hoja ${Math.min(indiceEtiqueta, Math.max(hojas.length - 1, 0)) + 1} de ${Math.max(hojas.length, 1)}` : `Etiqueta ${Math.min(indiceEtiqueta, elegidas.length - 1) + 1} de ${elegidas.length}`}</p>
              <button type="button" disabled={diseno.soporte === 'a4' ? indiceEtiqueta >= hojas.length - 1 : indiceEtiqueta >= elegidas.length - 1} onClick={() => { setVerTodas(false); setIndiceEtiqueta((actual) => actual + 1); }} className="min-h-11 rounded-full bg-white px-3 text-sm disabled:opacity-40">Siguiente</button>
              {diseno.soporte !== 'a4' ? <button type="button" onClick={() => setVerTodas((valor) => !valor)} className="min-h-11 rounded-full bg-white px-3 text-sm font-medium text-[#32275F]">{verTodas ? 'Ver una' : 'Ver todas'}</button> : null}
            </div>
          ) : null}
        </div>
        <button type="button" disabled={elegidas.length === 0} onClick={() => window.print()} className="mt-3 min-h-11 w-full rounded-full bg-[#6D5BD0] px-4 text-sm font-semibold text-white disabled:opacity-40">
          {elegidas.length === 1 ? 'Imprimir 1 etiqueta' : elegidas.length === 0 ? 'Imprimir' : `Imprimir ${elegidas.length} etiquetas`}
        </button>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" aria-pressed={formatoActivo(50, 30)} onClick={() => aplicarFormato(50, 30)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(50, 30) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>50 × 30</button>
          <button type="button" aria-pressed={formatoActivo(60, 40)} onClick={() => aplicarFormato(60, 40)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(60, 40) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>60 × 40</button>
          <button type="button" aria-pressed={formatoActivo(40, 60)} onClick={() => aplicarFormato(40, 60)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(40, 60) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>40 × 60</button>
          <button type="button" aria-pressed={diseno.soporte === 'a4'} onClick={() => cambiar({ soporte: 'a4' })} className={`min-h-11 rounded-full px-3 text-sm font-medium ${diseno.soporte === 'a4' ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>A4</button>
        </div>

        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-[#32275F]">Opciones avanzadas</summary>
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0 text-xs text-muted">Ancho (mm)
            <input type="number" min={25} max={120} value={diseno.ancho} onChange={(evento) => cambiar({ ancho: acotar(evento.target.value, 25, 120, diseno.ancho) })} className={`${campo} mt-1`} />
          </label>
          <label className="min-w-0 text-xs text-muted">Alto (mm)
            <input type="number" min={20} max={160} value={diseno.alto} onChange={(evento) => cambiar({ alto: acotar(evento.target.value, 20, 160, diseno.alto) })} className={`${campo} mt-1`} />
          </label>
          <label className="min-w-0 text-xs text-muted">Margen (mm)
            <input type="number" min={0} max={6} step="0.5" value={diseno.margen} onChange={(evento) => cambiar({ margen: acotar(evento.target.value, 0, 6, diseno.margen) })} className={`${campo} mt-1`} />
          </label>
          {diseno.soporte === 'a4' ? (
            <>
              <label className="min-w-0 text-xs text-muted">Separación (mm)
                <input type="number" min={0} max={12} step="0.5" value={diseno.separacion} onChange={(evento) => cambiar({ separacion: acotar(evento.target.value, 0, 12, diseno.separacion) })} className={`${campo} mt-1`} />
              </label>
              <label className="min-w-0 text-xs text-muted">Margen de hoja (mm)
                <input type="number" min={0} max={20} step="0.5" value={diseno.margenHoja} onChange={(evento) => cambiar({ margenHoja: acotar(evento.target.value, 0, 20, diseno.margenHoja) })} className={`${campo} mt-1`} />
              </label>
            </>
          ) : null}
        </div>
        </details>

        <div className="mt-3 flex flex-wrap gap-2">
          {([
            ['comercio', 'Comercio'],
            ['logo', 'Logotipo'],
            ['nombre', 'Producto'],
            ['talle', 'Talle'],
            ['color', 'Color'],
            ['precio', 'Precio'],
            ['barras', 'Código de barras'],
            ['numero', 'Número'],
          ] as const).map(([clave, etiqueta]) => (
            <button
              key={clave}
              type="button"
              aria-pressed={diseno[clave]}
              onClick={() => cambiar({ [clave]: !diseno[clave] })}
              className={`min-h-11 rounded-full px-3 text-sm ${diseno[clave] ? 'bg-[#6D5BD0] text-white' : 'bg-white text-[#32275F]'}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        {modulo < 0.25 ? (
          <p className="mt-3 text-sm text-[#8A5A12]">El código queda por debajo de 0,25 mm por módulo. Agrandá la etiqueta o achicá el margen para que se pueda escanear.</p>
        ) : null}
        {!diseno.barras ? (
          <p className="mt-3 text-sm text-[#8A5A12]">Sin el código de barras, la etiqueta no se puede escanear.</p>
        ) : null}
        {diseno.soporte === 'a4' && !grilla.entra ? (
          <p className="mt-3 text-sm text-[#8A5A12]">Esta medida no entra en una hoja A4 con el margen elegido.</p>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          {diseno.soporte === 'a4'
            ? `Impresora convencional: entran ${grilla.porHoja} etiquetas por hoja A4.`
            : 'Impresora térmica: una etiqueta por hoja, en la medida elegida.'}
          {' '}En el diálogo del navegador, desactivá los encabezados y los pies.
        </p>

        </div>
      </div>
      </div>
      <div className={`${vistaMovil ? 'hidden' : 'flex'} no-imprimir fixed inset-x-0 bottom-0 z-40 items-center gap-2 border-t border-[#E4DEF5] bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden`}>
        <p className="min-w-0 flex-1 text-sm font-medium">{seleccion.size} {seleccion.size === 1 ? 'seleccionada' : 'seleccionadas'}</p>
        <button type="button" onClick={abrirVista} className="min-h-11 rounded-full bg-white px-3 text-sm font-medium text-[#32275F] ring-1 ring-[#D9D3EA]">Ver etiquetas</button>
        <button type="button" disabled={elegidas.length === 0} onClick={() => window.print()} className="min-h-11 shrink-0 rounded-full bg-[#6D5BD0] px-3 text-sm font-semibold text-white disabled:opacity-40">{elegidas.length === 1 ? 'Imprimir 1 etiqueta' : elegidas.length === 0 ? 'Imprimir' : `Imprimir ${elegidas.length} etiquetas`}</button>
      </div>
      <div className="solo-impresion">{dibujarHojas('impresion')}</div>
    </div>
  );
}
