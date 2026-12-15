'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { FotoAmpliable } from '@/components/visor-foto';

export interface PrendaPanel {
  id: string;
  codigo: number;
  nombre: string;
  categoria: string;
  color: string | null;
  talle: string | null;
  precio: string;
  foto: string | null;
  fotoFicha: string | null;
}

export interface PartePanel {
  nombre: string;
  cantidad: number;
  color: string;
}

function Miniatura({ foto, amplia, nombre }: { foto: string | null; amplia: string | null; nombre: string }) {
  if (foto) {
    return (
      <FotoAmpliable
        src={foto}
        amplia={amplia}
        alt={nombre}
        className="h-20 w-20 rounded-xl bg-[#F4F1FA] object-contain"
        marcoClassName="relative h-20 w-20 shrink-0"
      />
    );
  }
  return <span className="h-20 w-20 shrink-0 rounded-xl bg-[#ECE8F4]" role="img" aria-label={`Sin foto de ${nombre}`} />;
}

function Tarjeta({
  fondo,
  tinta,
  etiqueta,
  valor,
  aclaracion,
  icono,
}: {
  fondo: string;
  tinta: string;
  etiqueta: string;
  valor: string;
  aclaracion?: string;
  icono: ReactNode;
}) {
  return (
    <article className="flex items-center gap-3 rounded-2xl border border-[#E7E2F5] bg-white px-4 py-3 shadow-[0_8px_20px_rgba(50,39,95,0.04)]" title={aclaracion}>
      <span className="grid h-11 w-11 place-items-center rounded-full" style={{ background: fondo, color: tinta }} aria-hidden="true">
        {icono}
      </span>
      <span>
        <span className="block text-xs text-muted">{etiqueta}</span>
        <span className="block text-2xl font-semibold tracking-tight">{valor}</span>
        {aclaracion && <span className="block text-[11px] leading-4 text-muted">{aclaracion}</span>}
      </span>
    </article>
  );
}

function Trazo({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PanelTienda({
  saludo,
  detalle,
  enStock,
  equipo,
  categorias,
  rango,
  partes,
  aviso,
  prendas,
  aclaracionRango,
  ventasHoy,
}: {
  saludo: string;
  detalle: string;
  enStock: number | null;
  equipo: number | null;
  categorias: number | null;
  rango: string | null;
  partes: PartePanel[];
  aviso: string | null;
  prendas: PrendaPanel[];
  aclaracionRango?: string;
  ventasHoy?: { operaciones: number; total: string } | null;
}) {
  const [consulta, setConsulta] = useState('');
  const texto = consulta.trim().toLowerCase();
  const visibles = useMemo(
    () =>
      prendas.filter((prenda) => !texto || prenda.nombre.toLowerCase().includes(texto) || String(prenda.codigo).includes(texto)),
    [prendas, texto]
  );
  const total = partes.reduce((suma, parte) => suma + parte.cantidad, 0);
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  let recorrido = 0;
  const inicial = saludo.trim().charAt(0).toUpperCase() || 'T';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[16rem] flex-1">
          <span className="sr-only">Buscar prenda</span>
          <input
            value={consulta}
            onChange={(evento) => setConsulta(evento.target.value)}
            placeholder="Buscar prenda por nombre o código"
            className="min-h-11 w-full rounded-full border border-[#E4DEF5] bg-white px-4 text-sm"
          />
        </label>
        <div className="inline-flex items-center gap-2 rounded-full bg-white px-2 py-1.5 shadow-[0_6px_16px_rgba(50,39,95,0.06)]">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#E7E2FF] text-sm font-semibold text-[#32275F]">{inicial}</span>
          <span className="pr-2">
            <span className="block text-sm font-semibold leading-4">{saludo}</span>
            <span className="block text-xs text-muted">{detalle}</span>
          </span>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#EDE7FF] via-[#F7F4FF] to-[#E7EEFF] px-5 py-4">
        <div className="relative z-10 max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">Hola, {saludo}</h1>
          <p className="mt-1 text-sm text-[#5C5678]">Acá está el resumen de tu tienda.</p>
        </div>
        <svg className="pointer-events-none absolute right-4 top-3 hidden h-24 w-56 text-[#C9BDEF] sm:block" viewBox="0 0 220 90" aria-hidden="true">
          <path d="M12 28h196" fill="none" stroke="currentColor" strokeWidth="3" />
          {[30, 78, 126, 174].map((x) => (
            <path key={x} d={`M${x} 28c6 0 8 6 4 10l-8 16h16l-8-16c-4-4-2-10 4-10`} fill="none" stroke="currentColor" strokeWidth="2" />
          ))}
        </svg>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta fondo="#F1E9FF" tinta="#7A5BD0" etiqueta="Prendas en stock" valor={enStock === null ? '—' : String(enStock)} icono={<Trazo d="M6 8.5h8M7 8.5V7a3 3 0 0 1 6 0v1.5M5.5 8.5h9l-.6 8.2a1 1 0 0 1-1 .8H7.1a1 1 0 0 1-1-.8L5.5 8.5Z" />} />
        <Tarjeta fondo="#E7F0FF" tinta="#4C78D0" etiqueta="Personas con acceso" valor={equipo === null ? '—' : String(equipo)} icono={<Trazo d="M10 10.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM5.2 15.2c.6-1.8 2.4-2.8 4.8-2.8s4.2 1 4.8 2.8" />} />
        <Tarjeta fondo="#FFF4D8" tinta="#E0A23A" etiqueta="Categorías" valor={categorias === null ? '—' : String(categorias)} icono={<Trazo d="M4.5 5.5h4v4h-4v-4ZM11.5 5.5h4v4h-4v-4ZM4.5 12.5h4v4h-4v-4ZM11.5 12.5h4v4h-4v-4Z" />} />
        <Tarjeta fondo="#FDE8F0" tinta="#D45B8A" etiqueta="Rango de códigos" valor={rango ?? '—'} aclaracion={aclaracionRango} icono={<Trazo d="M7 6.5 4.5 10 7 13.5M13 6.5 15.5 10 13 13.5" />} />
      </section>

      {aviso && <p className="rounded-2xl bg-[#F7F4FC] px-4 py-3 text-sm text-[#5C5678]">{aviso}</p>}

      <section className="grid gap-3 xl:grid-cols-3">
        <article className="rounded-2xl border border-[#E7E2F5] bg-white p-5 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
          <h2 className="font-semibold">Stock por categoría</h2>
          {total === 0 ? (
            <p className="mt-6 text-sm text-muted">Todavía no hay prendas en stock para repartir.</p>
          ) : (
            <div className="mt-4 flex items-center gap-4">
              <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
                <circle cx="64" cy="64" r={radio} fill="none" stroke="#F1EDF8" strokeWidth="14" />
                {partes.map((parte) => {
                  const largo = (parte.cantidad / total) * circunferencia;
                  const segmento = (
                    <circle
                      key={parte.nombre}
                      cx="64"
                      cy="64"
                      r={radio}
                      fill="none"
                      stroke={parte.color}
                      strokeWidth="14"
                      strokeDasharray={`${largo} ${circunferencia - largo}`}
                      strokeDashoffset={-recorrido}
                      transform="rotate(-90 64 64)"
                    />
                  );
                  recorrido += largo;
                  return segmento;
                })}
                <text x="64" y="60" textAnchor="middle" fill="#32275F" fontSize="16" fontWeight="700">{total}</text>
                <text x="64" y="76" textAnchor="middle" fill="#6E6888" fontSize="10">prendas</text>
              </svg>
              <ul className="space-y-2 text-sm">
                {partes.map((parte) => (
                  <li key={parte.nombre} className="flex items-center gap-2 capitalize">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: parte.color }} />
                    <span>{parte.nombre}</span>
                    <span className="text-muted">{parte.cantidad}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-[#E7E2F5] bg-white p-5 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
          <h2 className="font-semibold">Ventas de hoy</h2>
          {ventasHoy && ventasHoy.operaciones > 0 ? (
            <div className="mt-5 rounded-2xl bg-[#F7F4FC] px-4 py-6">
              <p className="text-sm text-muted">Hoy</p>
              <p className="mt-1 text-2xl font-semibold text-[#32275F]">{ventasHoy.total}</p>
              <p className="mt-1 text-sm">{ventasHoy.operaciones === 1 ? '1 venta confirmada' : `${ventasHoy.operaciones} ventas confirmadas`}</p>
              <Link href="/app/ventas" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[#32275F] hover:underline">Ir a la caja</Link>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl bg-[#F7F4FC] px-4 py-8 text-center">
              <p className="font-medium">Sin ventas hoy</p>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-muted">Las ventas de otros días siguen en la caja.</p>
              <Link href="/app/ventas" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[#32275F] hover:underline">Ir a la caja</Link>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-[#E7E2F5] bg-white p-5 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
          <h2 className="font-semibold">Últimas prendas</h2>
          {visibles.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{prendas.length === 0 ? 'No hay prendas en stock.' : 'Ninguna prenda coincide con esa búsqueda.'}</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#F0ECF7]">
              {[...visibles].sort((a, b) => b.codigo - a.codigo).slice(0, 4).map((prenda) => (
                <li key={prenda.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Miniatura foto={prenda.foto} amplia={prenda.fotoFicha} nombre={prenda.nombre} />
                    <span className="min-w-0">
                      <Link href={`/app/stock/${prenda.id}`} className="block truncate text-sm font-medium hover:underline">{prenda.nombre}</Link>
                      <span className="block text-xs text-muted">#{prenda.codigo}</span>
                    </span>
                  </span>
                  <span className="rounded-full bg-[#E7F6EF] px-2.5 py-1 text-xs font-medium text-[#0E6B45]">En stock</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E7E2F5] bg-white shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <h2 className="font-semibold">Prendas en stock</h2>
          <Link href="/app/stock" className="text-sm font-medium text-[#32275F] hover:underline">Ver todo el inventario</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-[#3A2F78] text-white">
              <tr>
                <th className="px-5 py-3 font-medium">Prenda</th>
                <th className="px-5 py-3 font-medium">Código</th>
                <th className="px-5 py-3 font-medium">Tipo</th>
                <th className="px-5 py-3 font-medium">Detalle</th>
                <th className="px-5 py-3 font-medium">Precio</th>
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted">
                    {prendas.length === 0 ? 'Todavía no hay prendas en stock.' : 'Ninguna prenda coincide con esa búsqueda.'}
                  </td>
                </tr>
              )}
              {[...visibles].sort((a, b) => b.codigo - a.codigo).slice(0, 6).map((prenda, indice) => (
                <tr key={prenda.id} className={indice % 2 === 1 ? 'bg-[#F7F4FC]' : 'bg-white'}>
                  <td className="px-5 py-2.5">
                    <span className="inline-flex items-center gap-3">
                      <Miniatura foto={prenda.foto} amplia={prenda.fotoFicha} nombre={prenda.nombre} />
                      <Link href={`/app/stock/${prenda.id}`} className="font-medium hover:underline">{prenda.nombre}</Link>
                    </span>
                  </td>
                  <td className="px-5 py-2.5 text-muted">#{prenda.codigo}</td>
                  <td className="px-5 py-2.5 capitalize">{prenda.categoria}</td>
                  <td className="px-5 py-2.5 capitalize text-muted">{[prenda.color, prenda.talle].filter(Boolean).join(' · ')}</td>
                  <td className="px-5 py-2.5">{prenda.precio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
