import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { leerCatalogo } from '@/lib/vidriera/leer';
import { etiquetaDisponibilidad, etiquetaPrecio, etiquetaReposicion } from '@/lib/vidriera/texto';
import { Consulta } from './consulta';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  const catalogo = await leerCatalogo(slug);
  const producto = catalogo?.productos.find((item) => item.id === id);
  return {
    title: producto && catalogo ? `${producto.nombre} · ${catalogo.nombre}` : 'Producto',
    robots: { index: false, follow: false },
  };
}

export default async function PaginaProducto({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const catalogo = await leerCatalogo(slug);
  const producto = catalogo?.productos.find((item) => item.id === id);
  if (!catalogo || !producto) notFound();
  const precio = catalogo.mostrarPrecio ? etiquetaPrecio(producto.precio) : null;
  const reposicion = etiquetaReposicion(producto.reposicion);
  const agotados = producto.variantes.filter((variante) => variante.estado === 'agotado');

  return (
    <main className="min-h-screen bg-white text-ink">
      <div className="mx-auto max-w-5xl px-4 py-4">
        <Link href={`/tienda/${slug}`} className="inline-flex min-h-11 items-center text-sm font-medium text-muted">
          Volver a {catalogo.nombre}
        </Link>
        <div className="mt-2 grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="grid gap-3">
            {producto.fotos.length > 0 ? (
              producto.fotos.map((foto, indice) => (
                <img key={foto} src={`/tienda/${slug}/foto/${foto}`} alt={indice === 0 ? producto.nombre : ''} className="w-full rounded-3xl object-cover" />
              ))
            ) : (
              <span className="grid aspect-square place-items-center rounded-3xl bg-[#F3F1FA] text-sm text-muted">Sin foto</span>
            )}
          </div>
          <div>
            <p className="text-sm text-muted">{producto.categoria}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{producto.nombre}</h1>
            {producto.descripcion ? <p className="mt-3 text-sm leading-6 text-muted">{producto.descripcion}</p> : null}
            {precio ? <p className="mt-4 text-2xl font-semibold">{precio}</p> : null}
            <p className="mt-3 text-sm font-medium">{etiquetaDisponibilidad(producto.estado)}</p>
            {reposicion ? <p className="mt-1 text-sm text-muted">{reposicion}</p> : null}
            {agotados.length > 0 && producto.estado !== 'agotado' ? (
              <p className="mt-2 text-sm text-muted">
                Sin stock: {agotados.map((variante) => [variante.talle, variante.color].filter(Boolean).join(' ') || 'variante').join(', ')}.
              </p>
            ) : null}
            <Consulta producto={producto} whatsapp={catalogo.whatsapp} />
          </div>
        </div>
      </div>
    </main>
  );
}
