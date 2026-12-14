import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { leerCatalogo } from '@/lib/vidriera/leer';
import { Vitrina } from './vitrina';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const catalogo = await leerCatalogo(slug);
  return {
    title: catalogo ? `${catalogo.nombre} · Tienda-Stock` : 'Vidriera',
    robots: { index: false, follow: false },
  };
}

export default async function PaginaVidriera({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalogo = await leerCatalogo(slug);
  if (!catalogo) notFound();
  return <Vitrina slug={slug} catalogo={catalogo} />;
}
