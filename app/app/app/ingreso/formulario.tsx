'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { FotoAmpliable } from '@/components/visor-foto';
import { EditorForma } from './editor-forma';
import { AsistenteIngreso, type SugerenciaVista } from './asistente';
import { createClient } from '@/lib/supabase/client';
import { pesos } from '@/lib/inventario/formato';

export interface ModeloIngreso {
  id: string;
  nombre: string;
  categoria: string;
  marca: string | null;
  descripcion: string | null;
  variantes: { talle: string; color: string }[];
}

type OrigenCampo = 'vacio' | 'sugerido' | 'manual';

const campo = 'min-h-11 w-full rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm outline-none focus:border-[#6D5BD0]';
const boton = 'min-h-11 w-full rounded-full bg-[#32275F] px-5 text-sm font-medium text-white disabled:opacity-60 sm:w-auto';
const secundario = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E4DEF5] bg-white px-4 text-sm';
const TALLES_RAPIDOS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const COLORES_RAPIDOS = [
  { nombre: 'negro', fondo: '#1B1B1B' },
  { nombre: 'blanco', fondo: '#F4F4F4' },
  { nombre: 'azul', fondo: '#3D5A80' },
  { nombre: 'verde', fondo: '#3E6B4F' },
  { nombre: 'beige', fondo: '#C8B59A' },
  { nombre: 'gris', fondo: '#8E8E93' },
];

export function FormularioIngreso({
  modelosIniciales,
  categorias,
  coeficiente,
  formaActiva = false,
  asistenteActivo = false,
}: {
  modelosIniciales: ModeloIngreso[];
  categorias: string[];
  coeficiente: number | null;
  formaActiva?: boolean;
  asistenteActivo?: boolean;
}) {
  const [modelos, setModelos] = useState(modelosIniciales);
  const [modeloId, setModeloId] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [origenNombre, setOrigenNombre] = useState<OrigenCampo>('vacio');
  const [origenCategoria, setOrigenCategoria] = useState<OrigenCampo>('vacio');
  const [marca, setMarca] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [costo, setCosto] = useState('');
  const [notas, setNotas] = useState('');
  const [precio, setPrecio] = useState<number | null>(null);
  const [foto, setFoto] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [decision, setDecision] = useState<'pendiente' | 'original' | 'editada'>('pendiente');
  const [editor, setEditor] = useState(false);
  const [activoId, setActivoId] = useState<string | null>(null);
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [publicar, setPublicar] = useState(false);
  const [clave, setClave] = useState(() => crypto.randomUUID());
  const [aviso, setAviso] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [etiquetas, setEtiquetas] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const elegido = modelos.find((modelo) => modelo.id === modeloId) ?? null;
  const talles = useMemo(() => [...new Set(modelos.flatMap((modelo) => modelo.variantes.map((variante) => variante.talle).filter(Boolean)))], [modelos]);
  const colores = useMemo(() => [...new Set(modelos.flatMap((modelo) => modelo.variantes.map((variante) => variante.color).filter(Boolean)))], [modelos]);

  function marcarNombre(valor: string) {
    setNombre(valor);
    setOrigenNombre(valor.trim() ? 'manual' : 'vacio');
  }

  function marcarCategoria(valor: string) {
    setCategoria(valor);
    setOrigenCategoria(valor.trim() ? 'manual' : 'vacio');
  }

  function aceptarSugerencia(sugerencia: SugerenciaVista, reemplazarManual: boolean) {
    if (elegido) return;
    if (origenNombre !== 'manual' || reemplazarManual) {
      setNombre(sugerencia.nombre);
      setOrigenNombre('sugerido');
    }
    if (sugerencia.categoriaLocal && (origenCategoria !== 'manual' || reemplazarManual)) {
      setCategoria(sugerencia.categoriaLocal);
      setOrigenCategoria('sugerido');
    }
  }

  function elegirFoto(archivo: File | null) {
    if (vista) URL.revokeObjectURL(vista);
    if (origenNombre === 'sugerido') {
      setNombre('');
      setOrigenNombre('vacio');
    }
    if (origenCategoria === 'sugerido') {
      setCategoria('');
      setOrigenCategoria('vacio');
    }
    setFoto(archivo);
    setVista(archivo ? URL.createObjectURL(archivo) : null);
    setDecision('pendiente');
    setEditor(false);
    setActivoId(null);
    setRevisionId(null);
    setPublicar(false);
    setError(null);
  }

  useEffect(() => {
    if (!foto && !revisionId) return;
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [foto, revisionId]);

  async function preverPrecio(valor: string) {
    const numero = Number(valor.replace(',', '.'));
    if (!valor || Number.isNaN(numero) || numero < 0) {
      setPrecio(null);
      return;
    }
    if (coeficiente !== null) {
      setPrecio(Math.round(numero * (1 + coeficiente / 100)));
      return;
    }
    const supabase = createClient();
    const { data } = await supabase.rpc('precio_previsto', { p_costo: numero });
    setPrecio(typeof data === 'number' ? data : null);
  }

  async function guardar(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setAviso(null);
    if (!foto) {
      setError('Elegí una foto antes de guardar.');
      return;
    }
    if (formaActiva && decision === 'pendiente') {
      setError('Elegí si querés usar la foto original o editarla.');
      return;
    }
    if (!elegido && (!nombre.trim() || !categoria.trim())) {
      setError('El modelo nuevo necesita nombre y categoría.');
      return;
    }
    const unidades = Number(cantidad);
    if (!Number.isInteger(unidades) || unidades < 1 || unidades > 30) {
      setError('La cantidad tiene que estar entre 1 y 30.');
      return;
    }
    setGuardando(true);
    const datos = new FormData();
    datos.set('clave', clave);
    datos.set('publicar', publicar ? '1' : '0');
    if (revisionId && activoId) {
      datos.set('activoId', activoId);
      datos.set('revisionId', revisionId);
    } else {
      datos.set('foto', foto);
    }
    datos.set('modeloId', elegido?.id ?? '');
    datos.set('nombre', elegido?.nombre ?? nombre);
    datos.set('categoria', elegido?.categoria ?? categoria);
    datos.set('marca', elegido ? (elegido.marca ?? '') : marca);
    datos.set('descripcion', elegido ? (elegido.descripcion ?? '') : descripcion);
    datos.set('talle', talle);
    datos.set('color', color);
    datos.set('cantidad', String(unidades));
    datos.set('costo', costo);
    datos.set('notas', notas);

    const respuesta = await fetch('/api/inventario/ingreso', { method: 'POST', body: datos });
    const cuerpo = (await respuesta.json().catch(() => null)) as {
      error?: string;
      codigos?: number[];
      modeloId?: string;
      varianteId?: string;
      piezaIds?: string[];
      vidriera?: { publicacion?: string; motivo?: string };
    } | null;
    setGuardando(false);
    if (!respuesta.ok || !cuerpo || cuerpo.error) {
      setError(cuerpo?.error ?? 'No se pudo ingresar la prenda.');
      return;
    }

    const codigos = cuerpo.codigos ?? [];
    if (cuerpo.modeloId) {
      const modeloGuardado = cuerpo.modeloId;
      const variante = { talle: talle.trim(), color: color.trim() };
      const nombreGuardado = nombre.trim();
      const categoriaGuardada = categoria.trim();
      const marcaGuardada = marca.trim() || null;
      const descripcionGuardada = descripcion.trim() || null;
      setModelos((lista) => {
        const actual = lista.find((modelo) => modelo.id === modeloGuardado);
        if (!actual) {
          return [
            ...lista,
            {
              id: modeloGuardado,
              nombre: nombreGuardado,
              categoria: categoriaGuardada,
              marca: marcaGuardada,
              descripcion: descripcionGuardada,
              variantes: [variante],
            },
          ];
        }
        if (actual.variantes.some((item) => item.talle === variante.talle && item.color === variante.color)) return lista;
        return lista.map((modelo) => (modelo.id === actual.id ? { ...modelo, variantes: [...modelo.variantes, variante] } : modelo));
      });
    }
    elegirFoto(null);
    setModeloId('');
    setNombre('');
    setCategoria('');
    setOrigenNombre('vacio');
    setOrigenCategoria('vacio');
    setMarca('');
    setDescripcion('');
    setTalle('');
    setColor('');
    setCantidad('1');
    setCosto('');
    setPrecio(null);
    setNotas('');
    setPublicar(false);
    setClave(crypto.randomUUID());
    const ingreso = codigos.length > 1 ? `Ingresaste ${codigos.map((codigo) => `#${codigo}`).join(', ')}.` : `Ingresaste #${codigos[0]}.`;
    const vidriera = cuerpo.vidriera?.motivo
      ? ` ${cuerpo.vidriera.motivo}`
      : cuerpo.vidriera?.publicacion === 'listo'
        ? ' Quedó lista para la vidriera.'
        : '';
    setAviso(`${ingreso}${vidriera}`);
    setEnlace(cuerpo.piezaIds?.[0] ? `/app/stock/${cuerpo.piezaIds[0]}` : '/app/stock');
    setEtiquetas(cuerpo.piezaIds?.length ? `/app/etiquetas?piezas=${cuerpo.piezaIds.join(',')}` : null);
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <form onSubmit={guardar} className="grid items-start gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
      {aviso && (
        <p className="rounded-2xl bg-[#F3F0FA] px-4 py-3 text-sm lg:col-span-2">
          {aviso}{' '}
          {enlace && (
            <Link href={enlace} className="font-medium text-[#32275F] underline">
              Ver ficha
            </Link>
          )}
          {etiquetas && (
            <>
              {' '}
              <Link href={etiquetas} className="font-medium text-[#32275F] underline">
                Imprimir etiquetas
              </Link>
            </>
          )}
        </p>
      )}
      <section className="rounded-3xl border border-[#E7E2F5] bg-white p-3">
        <div className="relative h-44 overflow-hidden rounded-2xl bg-[#F3F0FA] sm:h-52">
          {vista ? (
            <FotoAmpliable src={vista} alt="Foto elegida, todavía sin guardar" className="absolute inset-0 h-full w-full object-contain" marcoClassName="absolute inset-0" />
          ) : (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">La foto va a verse acá, con su proporción.</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className={secundario}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 5.5h2l.8-1.5h5.4l.8 1.5h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <circle cx="8" cy="9" r="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            </svg>
            Tomar foto
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(evento) => elegirFoto(evento.target.files?.[0] ?? null)} />
          </label>
          <label className={secundario}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M2.5 11.5 6 8l2.2 2.2L10 8.5l3.5 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            Galería
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(evento) => elegirFoto(evento.target.files?.[0] ?? null)} />
          </label>
          {foto && (
            <button type="button" className={secundario} onClick={() => elegirFoto(null)}>
              Quitar
            </button>
          )}
          <AsistenteIngreso
            foto={foto}
            activo={asistenteActivo}
            modeloElegido={Boolean(elegido)}
            nombreManual={origenNombre === 'manual'}
            categoriaManual={origenCategoria === 'manual'}
            onAceptar={aceptarSugerencia}
          />
          {formaActiva && foto && decision === 'pendiente' && (
            <>
              <button type="button" className={boton} onClick={() => setDecision('original')}>
                Usar original
              </button>
              <button type="button" className={secundario} onClick={() => setEditor(true)}>
                Editar fotografía
              </button>
            </>
          )}
        </div>
        {decision === 'original' && <p className="mt-3 text-sm text-muted">Se va a guardar la fotografía original.</p>}
        {foto && (!formaActiva || decision !== 'pendiente') && (
          <div className="mt-3">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={publicar} onChange={(evento) => setPublicar(evento.target.checked)} />
              Guardar y mostrar en la vidriera
            </label>
            <p className="mt-1 text-xs leading-5 text-muted">
              Si no lo marcás, la prenda queda solo en stock. Si lo marcás, esta fotografía queda autorizada y el modelo pasa a lista para la vidriera. Las fotografías de otras variantes no cambian de autorización.
            </p>
          </div>
        )}
      </section>
      {editor && foto && (
        <EditorForma
          archivo={foto}
          clave={clave}
          onCancelar={() => setEditor(false)}
          onAplicar={(activo, revision, vistaUrl) => {
            if (vista) URL.revokeObjectURL(vista);
            setVista(vistaUrl);
            setActivoId(activo);
            setRevisionId(revision);
            setDecision('editada');
            setPublicar(false);
            setEditor(false);
          }}
        />
      )}

      <div className="grid gap-3">
      <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
        <h2 className="font-semibold">Datos de la prenda</h2>

        <label className="mt-4 block text-sm">
          Modelo
          <select className={`${campo} mt-1`} value={modeloId} onChange={(evento) => setModeloId(evento.target.value)}>
            <option value="">Modelo nuevo</option>
            {modelos.map((modelo) => (
              <option key={modelo.id} value={modelo.id}>
                {modelo.nombre}
              </option>
            ))}
          </select>
        </label>

        {!elegido && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Nombre
              <input className={`${campo} mt-1 notranslate`} value={nombre} onChange={(evento) => marcarNombre(evento.target.value)} maxLength={80} translate="no" />
            </label>
            <label className="text-sm">
              Categoría
              <input className={`${campo} mt-1 notranslate`} value={categoria} onChange={(evento) => marcarCategoria(evento.target.value)} list="categorias-tienda" maxLength={40} translate="no" />
            </label>
            {categorias.length > 0 && (
              <div className="flex flex-wrap gap-1.5 sm:col-span-2">
                {categorias.map((item) => (
                  <button key={item} type="button" translate="no" className={`min-h-9 rounded-full px-3 text-sm capitalize notranslate ${categoria === item ? 'bg-[#32275F] text-white' : 'bg-[#F3F0FA]'}`} onClick={() => marcarCategoria(item)}>
                    {item}
                  </button>
                ))}
              </div>
            )}
            <label className="text-sm">
              Marca
              <input className={`${campo} mt-1 notranslate`} value={marca} onChange={(evento) => setMarca(evento.target.value)} maxLength={40} translate="no" />
            </label>
            <label className="text-sm sm:col-span-2">
              Descripción
              <input className={`${campo} mt-1`} value={descripcion} onChange={(evento) => setDescripcion(evento.target.value)} maxLength={400} />
            </label>
          </div>
        )}

        {elegido && (
          <p className="mt-3 text-sm text-muted">
            {elegido.categoria}
            {elegido.variantes.length > 0
              ? ` · Ya tiene ${elegido.variantes.map((variante) => [variante.color, variante.talle].filter(Boolean).join(' ') || 'sin talle').join(', ')}`
              : ''}
          </p>
        )}

        </section>

        <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
        <h2 className="font-semibold">Variantes y cantidades</h2>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TALLES_RAPIDOS.map((item) => (
            <button key={item} type="button" className={`grid h-10 w-10 place-items-center rounded-full text-sm ${talle === item ? 'bg-[#32275F] text-white' : 'bg-[#F3F0FA]'}`} onClick={() => setTalle(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {COLORES_RAPIDOS.map((item) => (
            <button key={item.nombre} type="button" aria-label={item.nombre} aria-pressed={color === item.nombre} className={`h-8 w-8 rounded-full border ${color === item.nombre ? 'border-[#32275F] ring-2 ring-[#32275F] ring-offset-2' : 'border-[#E4DEF5]'}`} style={{ background: item.fondo }} onClick={() => setColor(item.nombre)} />
          ))}
          <span className="text-sm text-muted">O escribí otro color</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Talle
            <input className={`${campo} mt-1`} value={talle} onChange={(evento) => setTalle(evento.target.value)} list="talles-tienda" maxLength={24} placeholder="Otro talle" />
          </label>
          <label className="text-sm">
            Color
            <input className={`${campo} mt-1`} value={color} onChange={(evento) => setColor(evento.target.value)} list="colores-tienda" maxLength={40} placeholder="Otro color" />
          </label>
          <label className="text-sm">
            Cantidad
            <input className={`${campo} mt-1`} inputMode="numeric" value={cantidad} onChange={(evento) => setCantidad(evento.target.value)} />
          </label>
          <label className="text-sm">
            Costo
            <input
              className={`${campo} mt-1`}
              inputMode="decimal"
              value={costo}
              onChange={(evento) => {
                setCosto(evento.target.value);
                void preverPrecio(evento.target.value);
              }}
            />
          </label>
        </div>

        <div className="mt-3 rounded-2xl bg-[#F6F3FC] px-4 py-3">
          <p className="text-sm text-muted">Precio de venta</p>
          <p className="text-2xl font-semibold tracking-tight">{pesos(precio)}</p>
          {coeficiente !== null && <p className="text-sm text-muted">Calculado con el coeficiente del local, {coeficiente}%.</p>}
        </div>

        <label className="mt-3 block text-sm">
          Notas
          <input className={`${campo} mt-1`} value={notas} onChange={(evento) => setNotas(evento.target.value)} maxLength={180} />
        </label>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        <button className={`${boton} mt-4`} type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar y cargar otra'}
        </button>
        </section>
      </div>

      <datalist id="categorias-tienda">
        {categorias.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="talles-tienda">
        {talles.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
      <datalist id="colores-tienda">
        {colores.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </form>
  );
}
