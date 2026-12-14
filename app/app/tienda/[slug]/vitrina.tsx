'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { CatalogoPublico, ProductoPublico } from '@/lib/vidriera/leer';
import { enlaceWhatsapp, etiquetaDisponibilidad, etiquetaPrecio, etiquetaReposicion, textoConsulta } from '@/lib/vidriera/texto';

const campo = 'min-h-12 w-full rounded-xl border border-line bg-white px-4 text-base';

export function Vitrina({ slug, catalogo }: { slug: string; catalogo: CatalogoPublico }) {
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('');
  const [talle, setTalle] = useState('');
  const [color, setColor] = useState('');
  const categorias = unicos(catalogo.productos.map((producto) => producto.categoria));
  const talles = unicos(catalogo.productos.flatMap((producto) => producto.variantes.map((variante) => variante.talle ?? '')));
  const colores = unicos(catalogo.productos.flatMap((producto) => producto.variantes.map((variante) => variante.color ?? '')));
  const visibles = useMemo(
    () => catalogo.productos.filter((producto) => coincide(producto, busqueda, categoria, talle, color)),
    [catalogo.productos, busqueda, categoria, talle, color],
  );
  const destacados = visibles.filter((producto) => producto.destacado);
  const consulta = enlaceWhatsapp(catalogo.whatsapp, `Hola, escribo desde la vidriera de ${catalogo.nombre}.`);

  return (
    <main className="min-h-screen bg-white text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            {catalogo.logo ? (
              <img src={`/tienda/${slug}/logo`} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
            ) : (
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-[#F3F1FA] text-xl font-semibold">
                {catalogo.nombre.trim().charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-3xl font-semibold tracking-tight">{catalogo.nombre}</h1>
              {catalogo.descripcion ? <p className="mt-1 max-w-xl text-sm leading-6 text-muted">{catalogo.descripcion}</p> : null}
              <p className="mt-1 text-sm text-muted">{[catalogo.horarios, catalogo.contacto].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {consulta ? (
            <a href={consulta} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#128C7E] px-4 text-sm font-semibold text-white">
              Escribir por WhatsApp
            </a>
          ) : null}
        </div>
      </header>

      {!catalogo.activa ? (
        <p className="mx-auto max-w-5xl px-4 pt-4 text-sm text-warn">Esta vista previa todavía no está visible para tus clientes.</p>
      ) : null}

      <section className="mx-auto grid max-w-5xl gap-3 px-4 py-4 sm:grid-cols-4">
        <label className="sm:col-span-4">
          <span className="sr-only">Buscar</span>
          <input value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar producto" className={campo} />
        </label>
        <Filtro etiqueta="Categoría" valor={categoria} opciones={categorias} onChange={setCategoria} />
        <Filtro etiqueta="Talle" valor={talle} opciones={talles} onChange={setTalle} />
        <Filtro etiqueta="Color" valor={color} opciones={colores} onChange={setColor} />
      </section>

      {destacados.length > 0 ? (
        <section className="mx-auto max-w-5xl px-4 pb-2">
          <h2 className="text-lg font-semibold">Destacados</h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {destacados.map((producto) => (
              <Tarjeta key={producto.id} slug={slug} producto={producto} mostrarPrecio={catalogo.mostrarPrecio} compacta />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto grid max-w-5xl grid-cols-2 gap-3 px-4 py-4 md:grid-cols-3 lg:grid-cols-4">
        {visibles.length === 0 ? (
          <p className="col-span-full rounded-2xl bg-[#F7F6FB] px-4 py-8 text-center text-sm text-muted">No hay productos para esa búsqueda.</p>
        ) : (
          visibles.map((producto) => (
            <Tarjeta key={producto.id} slug={slug} producto={producto} mostrarPrecio={catalogo.mostrarPrecio} />
          ))
        )}
      </section>
      <footer className="mx-auto max-w-5xl px-4 py-8 text-center text-xs text-muted">Vidriera de {catalogo.nombre} · Tienda-Stock</footer>
    </main>
  );
}

function Filtro({ etiqueta, valor, opciones, onChange }: { etiqueta: string; valor: string; opciones: string[]; onChange: (valor: string) => void }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-muted">{etiqueta}</span>
      <select value={valor} onChange={(evento) => onChange(evento.target.value)} className={campo}>
        <option value="">Todos</option>
        {opciones.map((opcion) => (
          <option key={opcion} value={opcion}>{opcion}</option>
        ))}
      </select>
    </label>
  );
}

function Tarjeta({ slug, producto, mostrarPrecio, compacta = false }: { slug: string; producto: ProductoPublico; mostrarPrecio: boolean; compacta?: boolean }) {
  const precio = mostrarPrecio ? etiquetaPrecio(producto.precio) : null;
  const reposicion = producto.estado === 'agotado' ? etiquetaReposicion(producto.reposicion) : null;
  const foto = producto.fotos[0];
  return (
    <Link href={`/tienda/${slug}/producto/${producto.id}`} className={`block overflow-hidden rounded-2xl border border-line bg-white ${compacta ? 'w-44 shrink-0' : ''}`}>
      {foto ? (
        <img src={`/tienda/${slug}/foto/${foto}?tamano=mini`} alt="" className="aspect-square w-full object-cover" />
      ) : (
        <span className="grid aspect-square w-full place-items-center bg-[#F3F1FA] text-sm text-muted">Sin foto</span>
      )}
      <span className="block p-3">
        <span className="block text-sm font-semibold leading-5">{producto.nombre}</span>
        <span className="mt-1 block text-xs text-muted">{producto.categoria}</span>
        {precio ? <span className="mt-2 block text-sm font-semibold">{precio}</span> : null}
        <span className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-medium ${producto.estado === 'agotado' ? 'bg-[#F8EAEA] text-[#9F2D2D]' : 'bg-[#F3F1FA] text-ink'}`}>
          {etiquetaDisponibilidad(producto.estado)}
        </span>
        {reposicion ? <span className="mt-2 block text-xs text-muted">{reposicion}</span> : null}
      </span>
    </Link>
  );
}

function unicos(valores: string[]) {
  return [...new Set(valores.map((valor) => valor.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

function coincide(producto: ProductoPublico, busqueda: string, categoria: string, talle: string, color: string) {
  const texto = `${producto.nombre} ${producto.categoria} ${producto.descripcion ?? ''}`.toLowerCase();
  if (busqueda && !texto.includes(busqueda.trim().toLowerCase())) return false;
  if (categoria && producto.categoria !== categoria) return false;
  if (talle && !producto.variantes.some((variante) => variante.talle === talle)) return false;
  if (color && !producto.variantes.some((variante) => variante.color === color)) return false;
  return true;
}
