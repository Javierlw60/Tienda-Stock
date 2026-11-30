'use client';

/* eslint-disable @next/next/no-img-element -- la vista previa es un archivo local, no una imagen pública */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { pesos } from '@/lib/inventario/formato';
import { motorVisual } from '@/lib/inventario/motor';

export interface ModeloIngreso {
  id: string;
  nombre: string;
  categoria: string;
  marca: string | null;
  descripcion: string | null;
  variantes: { talle: string; color: string }[];
}

const campo = 'min-h-11 w-full rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm outline-none focus:border-[#6D5BD0]';
const boton = 'min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-medium text-white disabled:opacity-60';
const secundario = 'min-h-11 rounded-full border border-[#E4DEF5] bg-white px-4 text-sm';

export function FormularioIngreso({
  modelosIniciales,
  categorias,
  coeficiente,
}: {
  modelosIniciales: ModeloIngreso[];
  categorias: string[];
  coeficiente: number | null;
}) {
  const [modelos, setModelos] = useState(modelosIniciales);
  const [modeloId, setModeloId] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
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
  const [clave, setClave] = useState(() => crypto.randomUUID());
  const [aviso, setAviso] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const elegido = modelos.find((modelo) => modelo.id === modeloId) ?? null;
  const talles = useMemo(() => [...new Set(modelos.flatMap((modelo) => modelo.variantes.map((variante) => variante.talle).filter(Boolean)))], [modelos]);
  const colores = useMemo(() => [...new Set(modelos.flatMap((modelo) => modelo.variantes.map((variante) => variante.color).filter(Boolean)))], [modelos]);

  function elegirFoto(archivo: File | null) {
    if (vista) URL.revokeObjectURL(vista);
    setFoto(archivo);
    setVista(archivo ? URL.createObjectURL(archivo) : null);
    setError(null);
  }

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
    datos.set('foto', foto);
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
    } | null;
    setGuardando(false);
    if (!respuesta.ok || !cuerpo || cuerpo.error) {
      setError(cuerpo?.error ?? 'No se pudo ingresar la prenda.');
      return;
    }

    const codigos = cuerpo.codigos ?? [];
    setAviso(codigos.length > 1 ? `Ingresaste ${codigos.map((codigo) => `#${codigo}`).join(', ')}.` : `Ingresaste #${codigos[0]}.`);
    setEnlace(cuerpo.piezaIds?.[0] ? `/app/stock/${cuerpo.piezaIds[0]}` : '/app/stock');
    if (cuerpo.modeloId) {
      setModelos((lista) => {
        const actual = lista.find((modelo) => modelo.id === cuerpo.modeloId);
        const variante = { talle: talle.trim(), color: color.trim() };
        if (!actual) {
          return [
            ...lista,
            {
              id: cuerpo.modeloId!,
              nombre: nombre.trim(),
              categoria: categoria.trim(),
              marca: marca.trim() || null,
              descripcion: descripcion.trim() || null,
              variantes: [variante],
            },
          ];
        }
        if (actual.variantes.some((item) => item.talle === variante.talle && item.color === variante.color)) return lista;
        return lista.map((modelo) => (modelo.id === actual.id ? { ...modelo, variantes: [...modelo.variantes, variante] } : modelo));
      });
      setModeloId(cuerpo.modeloId);
    }
    elegirFoto(null);
    setCantidad('1');
    setClave(crypto.randomUUID());
  }

  return (
    <form onSubmit={guardar} className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
      <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#F3F0FA]">
          {vista ? (
            <img src={vista} alt="Foto elegida, todavía sin guardar" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">La foto va a verse acá antes de confirmar.</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className={secundario}>
            Tomar foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="sr-only"
              onChange={(evento) => elegirFoto(evento.target.files?.[0] ?? null)}
            />
          </label>
          <label className={secundario}>
            Galería
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(evento) => elegirFoto(evento.target.files?.[0] ?? null)}
            />
          </label>
          {foto && (
            <button type="button" className={secundario} onClick={() => elegirFoto(null)}>
              Quitar
            </button>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4 md:p-5">
        <p className="text-sm text-muted">
          {motorVisual
            ? 'Hay sugerencias del motor visual para confirmar.'
            : 'El reconocimiento visual todavía no está conectado. Elegí el modelo a mano.'}
        </p>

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
              <input className={`${campo} mt-1`} value={nombre} onChange={(evento) => setNombre(evento.target.value)} maxLength={80} />
            </label>
            <label className="text-sm">
              Categoría
              <input className={`${campo} mt-1`} value={categoria} onChange={(evento) => setCategoria(evento.target.value)} list="categorias-tienda" maxLength={40} />
            </label>
            <label className="text-sm">
              Marca
              <input className={`${campo} mt-1`} value={marca} onChange={(evento) => setMarca(evento.target.value)} maxLength={40} />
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

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Talle
            <input className={`${campo} mt-1`} value={talle} onChange={(evento) => setTalle(evento.target.value)} list="talles-tienda" maxLength={24} />
          </label>
          <label className="text-sm">
            Color
            <input className={`${campo} mt-1`} value={color} onChange={(evento) => setColor(evento.target.value)} list="colores-tienda" maxLength={40} />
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

        <p className="mt-3 text-sm">
          Precio de venta <span className="font-semibold">{pesos(precio)}</span>
          {coeficiente !== null && <span className="text-muted"> · Coeficiente del local {coeficiente}%</span>}
        </p>

        <label className="mt-3 block text-sm">
          Notas
          <input className={`${campo} mt-1`} value={notas} onChange={(evento) => setNotas(evento.target.value)} maxLength={180} />
        </label>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        {aviso && (
          <p className="mt-3 text-sm">
            {aviso}{' '}
            {enlace && (
              <Link href={enlace} className="font-medium text-[#32275F] underline">
                Ver ficha
              </Link>
            )}
          </p>
        )}

        <button className={`${boton} mt-4`} type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar y cargar otra'}
        </button>
      </section>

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
