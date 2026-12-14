import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { leerCatalogo } from '@/lib/vidriera/leer';
import { etiquetaPrecio, etiquetaReposicion } from '@/lib/vidriera/texto';
import { Ficha } from './ficha';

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
  const agotados = producto.variantes
    .filter((variante) => variante.estado === 'agotado')
    .map((variante) => [variante.talle, variante.color].filter(Boolean).join(' ') || 'variante');

  return (
    <Ficha
      slug={slug}
      tienda={catalogo.nombre}
      producto={producto}
      precio={catalogo.mostrarPrecio ? etiquetaPrecio(producto.precio) : null}
      reposicion={producto.estado === 'agotado' ? etiquetaReposicion(producto.reposicion) : null}
      agotados={agotados.length > 0 && producto.estado !== 'agotado' ? agotados.join(', ') : null}
      whatsapp={catalogo.whatsapp}
    />
  );
}
