'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { LectorCodigo } from '@/components/lector-codigo';
import { SelectorOrden } from '@/components/selector-orden';
import { compararOrden, type OrdenLista } from '@/lib/listas/orden';
import { FotoAmpliable } from '@/components/visor-foto';
import { fechaNumerica, pesos } from '@/lib/inventario/formato';
import { AYUDA_ROTACION, rotacion, type NivelRotacion } from '@/lib/inventario/rotacion';

export interface PrendaVista {
  id: string;
  codigo: number;
  nombre: string;
  categoria: string;
  talle: string;
  color: string;
  estado: string;
  precio: number;
  fecha: string;
  varianteId: string;
  foto: string | null;
  fotoFicha: string | null;
}

const POR_PAGINA = 12;
const pill: Record<NivelRotacion, string> = {
  normal: 'bg-[#E7F6EE] text-[#1F7A4D]',
  atencion: 'bg-[#FBF6EA] text-[#8A5A12]',
  prolongada: 'bg-[#FDF2F2] text-[#9F2D2D]',
};

function normalizarCategoria(valor: string) {
  return valor.trim().toLocaleLowerCase('es');
}

function categoriasUnificadas(lista: PrendaVista[]) {
  const grupos = new Map<string, Map<string, number>>();
  const orden: string[] = [];
  for (const prenda of lista) {
    const nombre = prenda.categoria.trim();
    if (!nombre) continue;
    const clave = normalizarCategoria(nombre);
    if (!grupos.has(clave)) orden.push(clave);
    const grafias = grupos.get(clave) ?? new Map<string, number>();
    grafias.set(nombre, (grafias.get(nombre) ?? 0) + 1);
    grupos.set(clave, grafias);
  }
  return orden.map((clave) => {
    const etiqueta = [...grupos.get(clave)!.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0][0];
    return { clave, etiqueta };
  });
}

function estadoComercial(prendas: PrendaVista[]) {
  const disponibles = prendas.filter((prenda) => prenda.estado === 'en_stock').length;
  if (disponibles === prendas.length) return 'Disponible';
  if (disponibles === 0) return 'Sin stock';
  return 'Parcial';
}

export function InventarioVista({ prendas, umbral, hoy }: { prendas: PrendaVista[]; umbral: number; hoy: string }) {
  const [modo, setModo] = useState<'fotos' | 'tabla'>('fotos');
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const [disponibilidad, setDisponibilidad] = useState('');
  const [antiguedad, setAntiguedad] = useState('');
  const [minimo, setMinimo] = useState('');
  const [maximo, setMaximo] = useState('');
  const [orden, setOrden] = useState<OrdenLista>('nombre-asc');
  const [pagina, setPagina] = useState(0);
  const [filtros, setFiltros] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const router = useRouter();

  function abrirUnidad(codigo: string) {
    const prenda = prendas.find((item) => String(item.codigo) === codigo);
    if (!prenda) {
      setAviso(`El código ${codigo} no está en este comercio.`);
      return;
    }
    setAviso(null);
    router.push(`/app/stock/${prenda.id}`);
  }

  const categorias = categoriasUnificadas(prendas);
  const talles = [...new Set(prendas.map((prenda) => prenda.talle).filter(Boolean))];
  const colores = [...new Set(prendas.map((prenda) => prenda.color).filter(Boolean))];

  const filtradas = useMemo(() => {
    const busqueda = texto.trim().toLowerCase();
    const piso = minimo === '' ? null : Number(minimo);
    const techo = maximo === '' ? null : Number(maximo);
    return prendas.filter((prenda) => {
      const nivel = rotacion(prenda.fecha, umbral, hoy).nivel;
      const coincide =
        !busqueda ||
        prenda.nombre.toLowerCase().includes(busqueda) ||
        String(prenda.codigo).includes(busqueda);
      return (
        coincide &&
        (!categoria || normalizarCategoria(prenda.categoria) === categoria) &&
        (!talle || prenda.talle === talle) &&
        (!color || prenda.color === color) &&
        (!disponibilidad || (disponibilidad === 'si' ? prenda.estado === 'en_stock' : prenda.estado !== 'en_stock')) &&
        (!antiguedad || nivel === antiguedad) &&
        (piso === null || Number.isNaN(piso) || prenda.precio >= piso) &&
        (techo === null || Number.isNaN(techo) || prenda.precio <= techo)
      );
    });
  }, [antiguedad, categoria, color, disponibilidad, hoy, maximo, minimo, prendas, talle, texto, umbral]);

  const ordenadas = useMemo(() => [...filtradas].sort(compararOrden(orden)), [filtradas, orden]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, PrendaVista[]>();
    for (const prenda of ordenadas) {
      const clave = prenda.varianteId || prenda.id;
      mapa.set(clave, [...(mapa.get(clave) ?? []), prenda]);
    }
    return [...mapa.values()];
  }, [ordenadas]);

  const fuente = modo === 'fotos' ? grupos : ordenadas;
  const paginas = Math.max(1, Math.ceil(fuente.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, paginas - 1);
  const corte = fuente.slice(paginaSegura * POR_PAGINA, paginaSegura * POR_PAGINA + POR_PAGINA);

  function cambiarFiltro(accion: () => void) {
    accion();
    setPagina(0);
  }

  function ordenar(columna: 'nombre' | 'codigo' | 'precio' | 'fecha') {
    setPagina(0);
    setOrden((actual) => {
      if (columna === 'nombre') return actual === 'nombre-asc' ? 'nombre-desc' : 'nombre-asc';
      if (columna === 'codigo') return actual === 'codigo-asc' ? 'codigo-desc' : 'codigo-asc';
      if (columna === 'precio') return actual === 'precio-asc' ? 'precio-desc' : 'precio-asc';
      return actual === 'ingreso-reciente' ? 'ingreso-antiguo' : 'ingreso-reciente';
    });
  }

  function marca(columna: 'nombre' | 'codigo' | 'precio' | 'fecha') {
    if (columna === 'nombre') return orden === 'nombre-asc' ? ' ↑' : orden === 'nombre-desc' ? ' ↓' : '';
    if (columna === 'codigo') return orden === 'codigo-asc' ? ' ↑' : orden === 'codigo-desc' ? ' ↓' : '';
    if (columna === 'precio') return orden === 'precio-asc' ? ' ↑' : orden === 'precio-desc' ? ' ↓' : '';
    return orden === 'ingreso-antiguo' ? ' ↑' : orden === 'ingreso-reciente' ? ' ↓' : '';
  }

  const campo = 'min-h-11 rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm';

  return (
    <div>
      <LectorCodigo onCodigo={abrirUnidad} />
      {aviso ? <p role="alert" className="mt-2 text-sm text-[#8E2424]">{aviso}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="min-w-[14rem] flex-1">
          <span className="sr-only">Buscar prendas, modelos o códigos</span>
          <input
            className={`${campo} w-full`}
            placeholder="Buscar prendas, modelos o códigos"
            value={texto}
            onChange={(evento) => cambiarFiltro(() => setTexto(evento.target.value))}
          />
        </label>
        <div className="inline-flex rounded-full bg-white p-1">
          <button type="button" className={`min-h-10 rounded-full px-4 text-sm ${modo === 'fotos' ? 'bg-[#32275F] text-white' : ''}`} aria-pressed={modo === 'fotos'} onClick={() => { setModo('fotos'); setPagina(0); }}>
            Fotos
          </button>
          <button type="button" className={`min-h-10 rounded-full px-4 text-sm ${modo === 'tabla' ? 'bg-[#32275F] text-white' : ''}`} aria-pressed={modo === 'tabla'} onClick={() => { setModo('tabla'); setPagina(0); }}>
            Tabla
          </button>
        </div>
        <Link href="/app/ingreso" className="inline-flex min-h-11 items-center rounded-full bg-[#6D5BD0] px-4 text-sm font-medium text-white">
          Nueva prenda
        </Link>
        <SelectorOrden valor={orden} onChange={(valor) => { setOrden(valor); setPagina(0); }} />
        <button type="button" className="min-h-11 rounded-full border border-[#E4DEF5] bg-white px-4 text-sm lg:hidden" aria-expanded={filtros} onClick={() => setFiltros((valor) => !valor)}>
          Filtros
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={`min-h-10 shrink-0 rounded-full px-3 text-sm ${categoria === '' ? 'bg-[#32275F] text-white' : 'bg-white'}`} onClick={() => cambiarFiltro(() => setCategoria(''))}>
          Todas
        </button>
        {categorias.map((item) => (
          <button key={item.clave} type="button" translate="no" className={`min-h-10 shrink-0 rounded-full px-3 text-sm capitalize notranslate ${categoria === item.clave ? 'bg-[#32275F] text-white' : 'bg-white'}`} onClick={() => cambiarFiltro(() => setCategoria(item.clave))}>
            {item.etiqueta}
          </button>
        ))}
      </div>

      <div className={`${filtros ? 'grid' : 'hidden'} mt-3 gap-2 sm:grid-cols-2 lg:grid lg:grid-cols-5`}>
        <select className={campo} value={talle} onChange={(evento) => cambiarFiltro(() => setTalle(evento.target.value))} aria-label="Talle">
          <option value="">Talle</option>
          {talles.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select className={campo} value={color} onChange={(evento) => cambiarFiltro(() => setColor(evento.target.value))} aria-label="Color">
          <option value="">Color</option>
          {colores.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select className={campo} value={disponibilidad} onChange={(evento) => cambiarFiltro(() => setDisponibilidad(evento.target.value))} aria-label="Disponibilidad">
          <option value="">Disponibilidad</option>
          <option value="si">En stock</option>
          <option value="no">Fuera de stock</option>
        </select>
        <select className={campo} value={antiguedad} onChange={(evento) => cambiarFiltro(() => setAntiguedad(evento.target.value))} aria-label="Antigüedad">
          <option value="">Antigüedad</option>
          <option value="normal">Menos de {umbral} días</option>
          <option value="atencion">De {umbral} a {umbral * 2 - 1} días</option>
          <option value="prolongada">{umbral * 2} días o más</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input className={`${campo} min-w-0`} inputMode="numeric" placeholder="Mín." aria-label="Precio mínimo" value={minimo} onChange={(evento) => cambiarFiltro(() => setMinimo(evento.target.value))} />
          <input className={`${campo} min-w-0`} inputMode="numeric" placeholder="Máx." aria-label="Precio máximo" value={maximo} onChange={(evento) => cambiarFiltro(() => setMaximo(evento.target.value))} />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">{AYUDA_ROTACION}</p>

      {ordenadas.length === 0 ? (
        <p className="mt-8 rounded-3xl bg-white px-6 py-16 text-center text-sm text-muted">
          {prendas.length === 0 ? 'Todavía no hay prendas cargadas.' : 'Ninguna prenda coincide con esos filtros.'}
        </p>
      ) : modo === 'fotos' ? (
        <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
          {(corte as PrendaVista[][]).map((grupo) => {
            const edades = grupo.map((prenda) => rotacion(prenda.fecha, umbral, hoy));
            const menor = edades.reduce((actual, candidato) => (candidato.dias < actual.dias ? candidato : actual));
            const mayor = edades.reduce((actual, candidato) => (candidato.dias > actual.dias ? candidato : actual));
            const antiguedad = menor.dias === mayor.dias ? menor.texto : `${menor.texto} a ${mayor.texto}`;
            const muestra = [...grupo].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.codigo - b.codigo)[0];
            const giro = mayor;
            const disponibles = grupo.filter((prenda) => prenda.estado === 'en_stock').length;
            const codigos = grupo.map((prenda) => prenda.codigo).sort((a, b) => a - b);
            const codigo = codigos.length > 1 ? `#${codigos[0]}–#${codigos[codigos.length - 1]}` : `#${codigos[0]}`;
            return (
              <article key={muestra.varianteId || muestra.id} className="overflow-hidden rounded-2xl border border-[#E7E2F5] bg-white">
                <div className="relative h-36 bg-[#F3F0FA] sm:h-44">
                  {muestra.foto ? (
                    <FotoAmpliable src={muestra.foto} amplia={muestra.fotoFicha} alt={muestra.nombre} className="absolute inset-0 h-full w-full object-contain" marcoClassName="absolute inset-0" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-xs text-muted" role="img" aria-label={`Sin foto de ${muestra.nombre}`}>Sin foto</span>
                  )}
                </div>
                <Link href={`/app/stock/${muestra.id}`} className="block space-y-0.5 px-3 py-2">
                  <p className="text-xs text-muted">{codigo}</p>
                  <p className="truncate text-sm font-semibold" translate="no">{muestra.nombre}</p>
                  <p className="truncate text-xs capitalize text-muted" translate="no">{[muestra.color, muestra.talle].filter(Boolean).join(' · ') || 'Sin talle ni color'}</p>
                  <p className="text-base font-semibold" translate="no">{pesos(muestra.precio)}</p>
                  <p className="text-xs text-[#1F7A4D]">{estadoComercial(grupo)} · {disponibles}</p>
                  <p className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${pill[giro.nivel]}`} translate="no">{antiguedad}</p>
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-[#E7E2F5] bg-white">
          <div className="overflow-x-auto min-[680px]:overflow-x-visible">
            <table className="w-full min-w-[34rem] text-left text-sm min-[680px]:min-w-0 min-[680px]:table-fixed">
              <thead className="bg-[#3A2F78] text-white">
                <tr>
                  <th className="w-14 px-2 py-2 font-medium">Foto</th>
                  {([
                    ['nombre', 'Prenda'],
                    ['codigo', 'Código'],
                    ['precio', 'Precio'],
                    ['fecha', 'Ingreso'],
                  ] as const).map(([columna, etiqueta]) => (
                    <th key={columna} className="px-2 py-2 font-medium">
                      <button type="button" className="min-h-10" onClick={() => ordenar(columna)}>
                        {etiqueta}{marca(columna)}
                      </button>
                    </th>
                  ))}
                  <th className="w-24 px-2 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {(corte as PrendaVista[]).map((prenda, indice) => {
                  const giro = rotacion(prenda.fecha, umbral, hoy);
                  return (
                    <tr key={prenda.id} className={indice % 2 ? 'bg-[#F7F4FC]' : 'bg-white'}>
                      <td className="px-2 py-1.5">
                        {prenda.foto ? (
                          <FotoAmpliable src={prenda.foto} amplia={prenda.fotoFicha} alt={prenda.nombre} className="h-12 w-12 rounded-lg bg-[#F3F0FA] object-contain" marcoClassName="relative h-12 w-12" />
                        ) : (
                          <span className="grid h-12 w-12 place-items-center rounded-lg bg-[#ECE8F4] text-[10px] text-muted" role="img" aria-label={`Sin foto de ${prenda.nombre}`}>Sin foto</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <Link href={`/app/stock/${prenda.id}`} className="font-medium underline-offset-2 hover:underline" translate="no">{prenda.nombre}</Link>
                        <span className="block text-xs capitalize text-muted">{[prenda.color, prenda.talle].filter(Boolean).join(' · ')}</span>
                      </td>
                      <td className="px-2 py-1.5">#{prenda.codigo}</td>
                      <td className="px-2 py-1.5" translate="no">{pesos(prenda.precio)}</td>
                      <td className="px-2 py-1.5" translate="no">{fechaNumerica(prenda.fecha)}</td>
                      <td className="px-2 py-1.5">
                        <span className="block">{prenda.estado === 'en_stock' ? 'Disponible' : prenda.estado === 'merma' ? 'Merma' : prenda.estado}</span>
                        <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs ${pill[giro.nivel]}`} translate="no">{giro.texto}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {paginas > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button type="button" className="min-h-11 rounded-full px-3 disabled:opacity-40" disabled={paginaSegura === 0} onClick={() => setPagina(paginaSegura - 1)}>
            Anterior
          </button>
          <span>{paginaSegura + 1} de {paginas}</span>
          <button type="button" className="min-h-11 rounded-full px-3 disabled:opacity-40" disabled={paginaSegura >= paginas - 1} onClick={() => setPagina(paginaSegura + 1)}>
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}
