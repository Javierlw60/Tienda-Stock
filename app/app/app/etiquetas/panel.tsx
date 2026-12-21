'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { CodigoBarras } from '@/components/codigo-barras';
import { LectorCodigo, type ConfirmacionLectura } from '@/components/lector-codigo';
import { SelectorOrden } from '@/components/selector-orden';
import { compararOrden, type OrdenLista } from '@/lib/listas/orden';
import { anchoDeModulo } from '@/lib/etiquetas/code128';
import {
  capacidadPlantilla,
  hojasNecesarias,
  margenesCentrados,
  posicionEtiqueta,
  resolverHojaLibre,
  resolverPlantilla,
  type OrientacionElegida,
  type PlantillaEtiqueta,
} from '@/lib/etiquetas/hoja';
import { createClient } from '@/lib/supabase/client';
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
  orientacion: OrientacionElegida;
  plantillaId: string | null;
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
  orientacion: 'vertical',
  plantillaId: null,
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
    orientacion: dato.orientacion === 'horizontal' || dato.orientacion === 'automatica' ? dato.orientacion : 'vertical',
    plantillaId: typeof dato.plantillaId === 'string' ? dato.plantillaId : null,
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
  plantillasIniciales = [],
}: {
  comercio: string;
  logo: string | null;
  unidades: UnidadEtiqueta[];
  lotes: LoteEtiqueta[];
  piezasIniciales?: string[];
  plantillasIniciales?: PlantillaEtiqueta[];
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
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [leida, setLeida] = useState<ConfirmacionLectura | null>(null);
  const scrollListado = useRef(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const [anchoPanel, setAnchoPanel] = useState(320);
  const [altoPantalla, setAltoPantalla] = useState(800);
  const marco = useRef<HTMLDivElement>(null);
  const [plantillas, setPlantillas] = useState(plantillasIniciales);
  const [referencia, setReferencia] = useState(false);
  const [avisoPlantilla, setAvisoPlantilla] = useState<string | null>(null);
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

  const plantillaActiva = plantillas.find((plantilla) => plantilla.id === diseno.plantillaId) ?? null;
  const hoja = diseno.soporte === 'a4'
    ? (plantillaActiva
      ? resolverPlantilla(plantillaActiva)
      : resolverHojaLibre(diseno.orientacion, diseno.ancho, diseno.alto, diseno.margenHoja, diseno.separacion))
    : null;
  const grilla = hoja ?? { columnas: 1, filas: 1, porHoja: 1, entra: true };
  const disenoImpreso = hoja?.fija ? { ...diseno, ancho: hoja.ancho, alto: hoja.alto } : diseno;
  const hojas = useMemo(() => {
    if (diseno.soporte === 'unidad') return elegidas.map((unidad) => [unidad]);
    const grupos: UnidadEtiqueta[][] = [];
    const capacidad = Math.max(1, grilla.porHoja);
    for (let indice = 0; indice < elegidas.length; indice += capacidad) {
      grupos.push(elegidas.slice(indice, indice + capacidad));
    }
    return grupos;
  }, [diseno.soporte, elegidas, grilla.porHoja]);

  const muestra = elegidas[0]?.codigo ?? unidades[0]?.codigo ?? 1000;
  const modulo = diseno.barras ? anchoDeModulo(diseno.ancho, diseno.margen, String(muestra)) : 1;
  const tamanoPagina = hoja ? `${hoja.anchoHoja}mm ${hoja.altoHoja}mm` : `${diseno.ancho}mm ${diseno.alto}mm`;

  useEffect(() => {
    const caja = marco.current;
    if (!caja) return;
    const medir = () => {
      setAnchoPanel(caja.clientWidth);
      setAltoPantalla(window.innerHeight);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(caja);
    window.addEventListener('resize', medir);
    return () => {
      observador.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [elegidas.length, vistaMovil, ampliada]);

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
    flushSync(() => {
      setReferencia(false);
      setSeleccion(new Set(ids));
    });
    window.print();
  }

  function imprimirHoja(comoReferencia: boolean) {
    flushSync(() => setReferencia(comoReferencia));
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
    const terminar = () => setReferencia(false);
    window.addEventListener('afterprint', terminar);
    return () => window.removeEventListener('afterprint', terminar);
  }, []);

  useEffect(() => {
    if (ampliada && !elegidas.some((unidad) => unidad.id === ampliada)) setAmpliada(null);
  }, [ampliada, elegidas]);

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
    setAmpliada(null);
    marco.current?.scrollIntoView({ block: 'nearest' });
  }

  const campo = 'min-h-11 w-full min-w-0 rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm';
  const formatoActivo = (ancho: number, alto: number) =>
    diseno.soporte === 'unidad' && diseno.ancho === ancho && diseno.alto === alto;

  function presentacion(cantidad: number) {
    const separacion = 12;
    const proporcion = disenoImpreso.ancho / disenoImpreso.alto;
    const disponible = Math.max(96, Math.floor(anchoPanel));
    const varias = cantidad > 1;
    const columnas = varias && disponible >= 150 * 2 + separacion ? 2 : 1;
    let ancho = columnas === 2 ? Math.floor((disponible - separacion) / 2) : Math.min(disponible, 420);
    ancho = Math.max(96, ancho);
    let alto = ancho / proporcion;
    const tope = altoPantalla < 540 ? 128 : varias ? 260 : 230;
    if (alto > tope) {
      alto = tope;
      ancho = Math.max(96, Math.floor(alto * proporcion));
    }
    return { columnas, ancho, alto, escala: ancho / (disenoImpreso.ancho * MM) };
  }

  function cajaEtiqueta(unidad: UnidadEtiqueta, ancho: number, alto: number, escala: number) {
    return (
      <div style={{ width: ancho, maxWidth: '100%', height: alto, overflow: 'hidden', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, width: `${disenoImpreso.ancho}mm`, height: `${disenoImpreso.alto}mm`, transform: `scale(${escala})`, transformOrigin: 'top left' }}>
          <Etiqueta unidad={unidad} diseno={disenoImpreso} comercio={comercio} logo={logo} />
        </div>
      </div>
    );
  }

  const dibujarHojas = (origen: string) => {
    if (diseno.soporte === 'a4' && hoja) {
      const paginas = referencia ? [elegidas.slice(0, hoja.porHoja)] : hojas;
      return paginas.map((grupo, indice) => (
        <section
          key={`${origen}-${indice}`}
          className="hoja"
          style={{
            width: `${hoja.anchoHoja}mm`,
            height: `${hoja.altoHoja}mm`,
            boxSizing: 'border-box',
            position: 'relative',
            background: '#fff',
          }}
        >
          {Array.from({ length: hoja.porHoja }, (_, posicion) => {
            const unidad = referencia ? null : grupo[posicion];
            if (!referencia && !unidad) return null;
            const punto = posicionEtiqueta(hoja, posicion);
            return (
              <div
                key={`${origen}-${indice}-${posicion}`}
                className={referencia ? 'marca-troquel' : undefined}
                style={{
                  position: 'absolute',
                  left: `${punto.x}mm`,
                  top: `${punto.y}mm`,
                  width: `${hoja.ancho}mm`,
                  height: `${hoja.alto}mm`,
                }}
              >
                {referencia ? (
                  <span className="medida-troquel">{hoja.ancho} × {hoja.alto}</span>
                ) : unidad ? (
                  <Etiqueta unidad={unidad} diseno={disenoImpreso} comercio={comercio} logo={logo} />
                ) : null}
              </div>
            );
          })}
          {referencia ? (
            <p
              className="leyenda-referencia"
              style={hoja.margenSuperior >= hoja.margenInferior
                ? { top: '1mm', bottom: 'auto' }
                : { bottom: '1mm', top: 'auto' }}
            >
              Referencia para imprenta. {hoja.orientacion === 'horizontal' ? 'Horizontal' : 'Vertical'}.
              Márgenes {hoja.margenSuperior}/{hoja.margenInferior}/{hoja.margenIzquierdo}/{hoja.margenDerecho} mm.
              Separación {hoja.separacionHorizontal} × {hoja.separacionVertical} mm.
              {hoja.columnas} × {hoja.filas}. No reemplaza la comprobación de medidas con la imprenta.
            </p>
          ) : null}
        </section>
      ));
    }
    return hojas.map((grupo) => (
      <div key={`${origen}-${grupo[0].id}`} className="pagina-termica" style={{ width: `${diseno.ancho}mm`, height: `${diseno.alto}mm`, overflow: 'hidden' }}>
        <Etiqueta unidad={grupo[0]} diseno={diseno} comercio={comercio} logo={logo} />
      </div>
    ));
  };

  return (
    <div className="marco-etiquetas md:flex md:min-h-0 md:flex-1 md:flex-col md:overflow-hidden">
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
          .marco-etiquetas {
            display: block !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            flex: none !important;
          }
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
            height: ${hoja ? `${hoja.altoHoja}mm` : '297mm'} !important;
            min-height: 0 !important;
            max-height: ${hoja ? `${hoja.altoHoja}mm` : '297mm'} !important;
            overflow: hidden !important;
          }
          .marca-troquel {
            box-sizing: border-box;
            border: 0.2mm dashed #32275F;
          }
          .medida-troquel {
            display: block;
            padding: 1mm;
            font: 2.4mm Arial, sans-serif;
            color: #32275F;
          }
          .leyenda-referencia {
            position: absolute;
            left: 2mm;
            right: 2mm;
            margin: 0;
            font: 2.2mm Arial, sans-serif;
            color: #32275F;
          }
          .pagina-termica:not(:last-child), .hoja:not(:last-child) {
            break-after: page;
            page-break-after: always;
          }
          .etiqueta { border: none !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="no-imprimir md:shrink-0">
        <h1 className="text-2xl font-semibold tracking-tight [@media(max-height:540px)]:text-lg">Etiquetas</h1>
        <p className="mt-1 text-sm text-muted [@media(max-height:540px)]:sr-only">Cada unidad conserva su código. Imprimir es opcional y no cambia el stock.</p>
      </div>

      <div className="rejilla-etiquetas mt-3 md:grid md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,13fr)_minmax(16rem,7fr)] md:grid-rows-[minmax(0,1fr)] md:gap-4 md:overflow-hidden [@media(max-height:540px)]:mt-1">
      <div className="no-imprimir min-w-0 md:min-h-0 md:overflow-y-auto">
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

          <ul className="mt-3 flex flex-col gap-1.5 overflow-x-hidden pb-28 md:pb-0">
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

      <div className={`${vistaMovil ? 'fixed inset-0 z-50 overflow-y-auto bg-[#F6F3FC] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'hidden'} md:static md:z-auto md:block md:min-h-0 md:min-w-0 md:overflow-y-auto md:bg-transparent md:p-0 md:top-0`}>
        <div className="no-imprimir">
        <button type="button" onClick={cerrarVista} className="mb-1 min-h-11 text-sm font-medium text-[#32275F] md:hidden">← Volver al listado</button>
        <div ref={marco}>
          <h2 className="text-base font-semibold [@media(max-height:540px)]:sr-only">Vista previa</h2>
          {elegidas.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Elegí una o varias unidades para ver la etiqueta.</p>
          ) : (() => {
            const visible = ampliada ? elegidas.filter((unidad) => unidad.id === ampliada) : elegidas;
            const una = visible.length <= 1;
            const medida = presentacion(una ? 1 : elegidas.length);
            const muestra = visible[0] ?? elegidas[0];
            return (
              <>
                {una && muestra ? (
                  <div className="mt-2">{cajaEtiqueta(muestra, medida.ancho, medida.alto, medida.escala)}</div>
                ) : (
                  <div className="mt-2 grid w-full max-w-full justify-start gap-3" style={{ gridTemplateColumns: `repeat(${medida.columnas}, minmax(0, 1fr))` }}>
                    {elegidas.map((unidad) => (
                      <button key={unidad.id} type="button" onClick={() => setAmpliada(unidad.id)} aria-label={`Ampliar etiqueta ${unidad.codigo}`} className="rounded-lg text-left">
                        {cajaEtiqueta(unidad, medida.ancho, medida.alto, medida.escala)}
                      </button>
                    ))}
                  </div>
                )}
                {ampliada ? (
                  <button type="button" onClick={() => setAmpliada(null)} className="mt-2 min-h-11 text-sm font-medium text-[#32275F]">Ver cuadrícula</button>
                ) : null}
              </>
            );
          })()}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={formatoActivo(50, 30)} onClick={() => aplicarFormato(50, 30)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(50, 30) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>50 × 30</button>
          <button type="button" aria-pressed={formatoActivo(60, 40)} onClick={() => aplicarFormato(60, 40)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(60, 40) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>60 × 40</button>
          <button type="button" aria-pressed={formatoActivo(40, 60)} onClick={() => aplicarFormato(40, 60)} className={`min-h-11 rounded-full px-3 text-sm font-medium ${formatoActivo(40, 60) ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>40 × 60</button>
          <button type="button" aria-pressed={diseno.soporte === 'a4'} onClick={() => cambiar({ soporte: 'a4' })} className={`min-h-11 rounded-full px-3 text-sm font-medium ${diseno.soporte === 'a4' ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}>A4</button>
        </div>

        {diseno.soporte === 'a4' ? (
          <div className="mt-2">
            <div className="flex flex-wrap gap-2">
              {([
                ['vertical', 'Vertical'],
                ['horizontal', 'Horizontal'],
                ['automatica', 'Automática'],
              ] as const).map(([valor, texto]) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={!plantillaActiva && diseno.orientacion === valor}
                  disabled={Boolean(plantillaActiva)}
                  onClick={() => cambiar({ orientacion: valor, plantillaId: null })}
                  className={`min-h-11 rounded-full px-3 text-sm font-medium disabled:opacity-40 ${!plantillaActiva && diseno.orientacion === valor ? 'bg-[#32275F] text-white' : 'bg-white text-[#32275F]'}`}
                >
                  {texto}
                </button>
              ))}
            </div>
            <label className="mt-2 block text-xs text-muted">Plantilla troquelada
              <select
                className={`${campo} mt-1`}
                value={diseno.plantillaId ?? ''}
                onChange={(evento) => cambiar({ plantillaId: evento.target.value || null })}
              >
                <option value="">Hoja libre</option>
                {plantillas.map((plantilla) => (
                  <option key={plantilla.id} value={plantilla.id}>{plantilla.nombre}</option>
                ))}
              </select>
            </label>
            <details className="mt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-medium text-[#32275F]">Crear o editar plantilla</summary>
              <PlantillaFormulario
                key={plantillaActiva?.id ?? 'nueva'}
                campo={campo}
                plantilla={plantillaActiva}
                onGuardar={async (datos, id) => {
                  if (!datos.nombre || !capacidadPlantilla({ ...datos, id: id ?? 'nueva' }).entra) {
                    setAvisoPlantilla('La plantilla no entra en la hoja.');
                    return;
                  }
                  const supabase = createClient();
                  const { data: sesion } = await supabase.auth.getUser();
                  const { data: perfil } = await supabase.from('users').select('tenant_id').eq('id', sesion.user?.id ?? '').maybeSingle();
                  if (!perfil?.tenant_id) {
                    setAvisoPlantilla('No se pudo guardar la plantilla.');
                    return;
                  }
                  const fila = {
                    tenant_id: perfil.tenant_id,
                    nombre: datos.nombre,
                    orientacion: datos.orientacion,
                    ancho_mm: datos.ancho,
                    alto_mm: datos.alto,
                    margen_superior_mm: datos.margenSuperior,
                    margen_inferior_mm: datos.margenInferior,
                    margen_izquierdo_mm: datos.margenIzquierdo,
                    margen_derecho_mm: datos.margenDerecho,
                    separacion_horizontal_mm: datos.separacionHorizontal,
                    separacion_vertical_mm: datos.separacionVertical,
                    filas: datos.filas,
                    columnas: datos.columnas,
                    updated_at: new Date().toISOString(),
                  };
                  const consulta = id
                    ? supabase.from('plantillas_etiqueta').update(fila).eq('id', id).select('id').maybeSingle()
                    : supabase.from('plantillas_etiqueta').insert(fila).select('id').maybeSingle();
                  const { data, error } = await consulta;
                  if (error || !data) {
                    setAvisoPlantilla('La plantilla no entra en la hoja o el nombre ya existe.');
                    return;
                  }
                  const guardada = { ...datos, id: data.id };
                  setPlantillas((actual) => [...actual.filter((item) => item.id !== guardada.id), guardada].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
                  cambiar({ plantillaId: guardada.id, soporte: 'a4' });
                  setAvisoPlantilla(null);
                }}
                onEliminar={async (id) => {
                  const supabase = createClient();
                  const { error } = await supabase.from('plantillas_etiqueta').delete().eq('id', id);
                  if (error) {
                    setAvisoPlantilla('No se pudo eliminar la plantilla.');
                    return;
                  }
                  setPlantillas((actual) => actual.filter((item) => item.id !== id));
                  cambiar({ plantillaId: null });
                  setAvisoPlantilla(null);
                }}
              />
              {plantillaActiva ? <p className="mt-2 text-xs text-muted">La plantilla fija la medida, la orientación y las posiciones. Las medidas libres no la cambian.</p> : null}
              {avisoPlantilla ? <p role="alert" className="mt-2 text-sm text-[#8E2424]">{avisoPlantilla}</p> : null}
            </details>
          </div>
        ) : null}

        <details className="mt-2">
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
              <label className="min-w-0 text-xs text-muted">Margen mínimo (mm)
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
        <button type="button" disabled={elegidas.length === 0 || (diseno.soporte === 'a4' && hoja !== null && !hoja.entra)} onClick={() => imprimirHoja(false)} className="mt-2 min-h-11 w-full rounded-full bg-[#6D5BD0] px-4 text-sm font-semibold text-white disabled:opacity-40">
          Imprimir
        </button>
        {diseno.soporte === 'a4' && hoja?.entra ? (
          <button type="button" onClick={() => imprimirHoja(true)} className="mt-2 min-h-11 w-full rounded-full bg-white px-4 text-sm font-medium text-[#32275F] ring-1 ring-[#D9D3EA]">
            Hoja de referencia
          </button>
        ) : null}

        {modulo < 0.25 ? (
          <p className="mt-3 text-sm text-[#8A5A12]">El código queda por debajo de 0,25 mm por módulo. Agrandá la etiqueta o achicá el margen para que se pueda escanear.</p>
        ) : null}
        {!diseno.barras ? (
          <p className="mt-3 text-sm text-[#8A5A12]">Sin el código de barras, la etiqueta no se puede escanear.</p>
        ) : null}
        {diseno.soporte === 'a4' && hoja && !hoja.entra ? (
          <p className="mt-3 text-sm text-[#8A5A12]">Esta medida no entra en la hoja con los márgenes elegidos.</p>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          {diseno.soporte === 'a4' && hoja
            ? `${hoja.columnas} columnas × ${hoja.filas} filas. Entran ${hoja.porHoja} etiquetas por hoja. Hacen falta ${hojasNecesarias(elegidas.length, hoja.porHoja)} ${hojasNecesarias(elegidas.length, hoja.porHoja) === 1 ? 'hoja' : 'hojas'}. Orientación ${hoja.orientacion}${diseno.orientacion === 'automatica' && !hoja.fija ? ', elegida automáticamente' : ''}. Márgenes ${hoja.margenIzquierdo}/${hoja.margenDerecho} mm y ${hoja.margenSuperior}/${hoja.margenInferior} mm.`
            : 'Impresora térmica: una etiqueta por hoja, en la medida elegida.'}
          {' '}En el diálogo del navegador, desactivá los encabezados y los pies. La orientación de la hoja la define Tienda-Stock.
        </p>

        </div>
      </div>
      </div>
      <div className={`${vistaMovil ? 'hidden' : 'grid'} no-imprimir fixed inset-x-0 bottom-0 z-40 grid-cols-[auto_minmax(0,1fr)_7.25rem] items-center gap-2 border-t border-[#E4DEF5] bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden`}>
        <p className="text-sm font-semibold tabular-nums" aria-label={`${seleccion.size} ${seleccion.size === 1 ? 'seleccionada' : 'seleccionadas'}`}>
          <span className="min-[420px]:hidden">{seleccion.size}</span>
          <span className="hidden min-[420px]:inline">{seleccion.size} {seleccion.size === 1 ? 'seleccionada' : 'seleccionadas'}</span>
        </p>
        <button type="button" onClick={abrirVista} disabled={elegidas.length === 0} className="min-h-11 w-full rounded-full bg-white px-3 text-sm font-medium text-[#32275F] ring-1 ring-[#D9D3EA] disabled:opacity-40">Ver etiquetas</button>
        <button type="button" disabled={elegidas.length === 0 || (diseno.soporte === 'a4' && hoja !== null && !hoja.entra)} onClick={() => imprimirHoja(false)} className="min-h-11 w-full rounded-full bg-[#6D5BD0] px-3 text-sm font-semibold text-white disabled:opacity-40">Imprimir</button>
      </div>
      <div className="solo-impresion">{dibujarHojas('impresion')}</div>
    </div>
  );
}

function PlantillaFormulario({
  campo,
  plantilla,
  onGuardar,
  onEliminar,
}: {
  campo: string;
  plantilla: PlantillaEtiqueta | null;
  onGuardar: (datos: Omit<PlantillaEtiqueta, 'id'>, id: string | null) => Promise<void>;
  onEliminar: (id: string) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(plantilla?.nombre ?? '');
  const [orientacion, setOrientacion] = useState<PlantillaEtiqueta['orientacion']>(plantilla?.orientacion ?? 'vertical');
  const [ancho, setAncho] = useState(plantilla?.ancho ?? 50);
  const [alto, setAlto] = useState(plantilla?.alto ?? 30);
  const [margenSuperior, setMargenSuperior] = useState(plantilla?.margenSuperior ?? 8);
  const [margenInferior, setMargenInferior] = useState(plantilla?.margenInferior ?? 8);
  const [margenIzquierdo, setMargenIzquierdo] = useState(plantilla?.margenIzquierdo ?? 8);
  const [margenDerecho, setMargenDerecho] = useState(plantilla?.margenDerecho ?? 8);
  const [separacionHorizontal, setSeparacionHorizontal] = useState(plantilla?.separacionHorizontal ?? 2);
  const [separacionVertical, setSeparacionVertical] = useState(plantilla?.separacionVertical ?? 2);
  const [filas, setFilas] = useState(plantilla?.filas ?? 8);
  const [columnas, setColumnas] = useState(plantilla?.columnas ?? 3);
  const [centrar, setCentrar] = useState(!plantilla);
  const centrado = margenesCentrados(
    orientacion,
    Math.round(columnas),
    Math.round(filas),
    ancho,
    alto,
    separacionHorizontal,
    separacionVertical,
  );
  const margenSuperiorFinal = centrar ? Math.round(centrado.margenSuperior * 100) / 100 : margenSuperior;
  const margenInferiorFinal = centrar ? Math.round(centrado.margenInferior * 100) / 100 : margenInferior;
  const margenIzquierdoFinal = centrar ? Math.round(centrado.margenIzquierdo * 100) / 100 : margenIzquierdo;
  const margenDerechoFinal = centrar ? Math.round(centrado.margenDerecho * 100) / 100 : margenDerecho;

  return (
    <div className="grid grid-cols-2 gap-2" key={plantilla?.id ?? 'nueva'}>
      <label className="col-span-2 min-w-0 text-xs text-muted">Nombre
        <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} className={`${campo} mt-1`} />
      </label>
      <label className="col-span-2 min-w-0 text-xs text-muted">Orientación del papel
        <select value={orientacion} onChange={(evento) => setOrientacion(evento.target.value === 'horizontal' ? 'horizontal' : 'vertical')} className={`${campo} mt-1`}>
          <option value="vertical">Vertical</option>
          <option value="horizontal">Horizontal</option>
        </select>
      </label>
      <label className="min-w-0 text-xs text-muted">Ancho (mm)
        <input type="number" value={ancho} onChange={(evento) => setAncho(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Alto (mm)
        <input type="number" value={alto} onChange={(evento) => setAlto(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm text-[#32275F]">
        <input type="checkbox" checked={centrar} onChange={(evento) => setCentrar(evento.target.checked)} className="h-5 w-5 accent-[#6D5BD0]" />
        Centrar distribución
      </label>
      <label className="min-w-0 text-xs text-muted">Margen superior
        <input type="number" value={margenSuperiorFinal} disabled={centrar} onChange={(evento) => setMargenSuperior(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Margen inferior
        <input type="number" value={margenInferiorFinal} disabled={centrar} onChange={(evento) => setMargenInferior(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Margen izquierdo
        <input type="number" value={margenIzquierdoFinal} disabled={centrar} onChange={(evento) => setMargenIzquierdo(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Margen derecho
        <input type="number" value={margenDerechoFinal} disabled={centrar} onChange={(evento) => setMargenDerecho(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      {centrar ? (
        <p className="col-span-2 text-xs text-muted">
          Márgenes resultantes: {margenIzquierdoFinal} mm a los lados y {margenSuperiorFinal} mm arriba y abajo.
        </p>
      ) : null}
      <label className="min-w-0 text-xs text-muted">Separación horizontal
        <input type="number" value={separacionHorizontal} onChange={(evento) => setSeparacionHorizontal(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Separación vertical
        <input type="number" value={separacionVertical} onChange={(evento) => setSeparacionVertical(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Filas
        <input type="number" value={filas} onChange={(evento) => setFilas(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <label className="min-w-0 text-xs text-muted">Columnas
        <input type="number" value={columnas} onChange={(evento) => setColumnas(Number(evento.target.value))} className={`${campo} mt-1`} />
      </label>
      <button
        type="button"
        className="col-span-2 min-h-11 rounded-full bg-[#32275F] px-3 text-sm font-medium text-white"
        onClick={() => onGuardar({
          nombre: nombre.trim(),
          orientacion,
          ancho,
          alto,
          margenSuperior: margenSuperiorFinal,
          margenInferior: margenInferiorFinal,
          margenIzquierdo: margenIzquierdoFinal,
          margenDerecho: margenDerechoFinal,
          separacionHorizontal,
          separacionVertical,
          filas: Math.round(filas),
          columnas: Math.round(columnas),
        }, plantilla?.id ?? null)}
      >
        {plantilla ? 'Guardar cambios' : 'Guardar plantilla'}
      </button>
      {plantilla ? (
        <button type="button" className="col-span-2 min-h-11 rounded-full bg-white px-3 text-sm font-medium text-[#8E2424] ring-1 ring-[#E4DEF5]" onClick={() => onEliminar(plantilla.id)}>
          Eliminar plantilla
        </button>
      ) : null}
    </div>
  );
}
