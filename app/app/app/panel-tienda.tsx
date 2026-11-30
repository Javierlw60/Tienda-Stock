'use client';

import { useMemo, useState } from 'react';

export interface PrendaPanel {
  id: string;
  codigo: number;
  nombre: string;
  categoria: string;
  color: string | null;
  talle: string | null;
  precio: string;
  tono: string;
}

export interface PartePanel {
  nombre: string;
  cantidad: number;
  color: string;
}

function Miniatura({ categoria, tono }: { categoria: string; tono: string }) {
  const tipo = categoria.toLowerCase();
  const pantalon = tipo.includes('pantal') || tipo.includes('poller');
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#F4F1FB]" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 22 22">
        {pantalon ? (
          <path d="M7 3h8l1 16h-4l-1-8-1 8H6L7 3z" fill={tono} />
        ) : (
          <path d="M7 4 8.5 2.5h5L15 4l3 2-2 .8L15 19H7L6 6.8 4 6l3-2z" fill={tono} />
        )}
      </svg>
    </span>
  );
}

function Tarjeta({
  fondo,
  marca,
  etiqueta,
  valor,
}: {
  fondo: string;
  marca: string;
  etiqueta: string;
  valor: string;
}) {
  return (
    <article className="flex items-center gap-3 rounded-2xl border border-[#E7E2F5] bg-white px-4 py-3 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
      <span className="grid h-11 w-11 place-items-center rounded-full" style={{ background: fondo }} aria-hidden="true">
        <span className="h-4 w-4 rounded-md" style={{ background: marca }} />
      </span>
      <span>
        <span className="block text-xs text-muted">{etiqueta}</span>
        <span className="block text-2xl font-semibold tracking-tight">{valor}</span>
      </span>
    </article>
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

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#EDE7FF] via-[#F7F4FF] to-[#E7EEFF] px-6 py-6">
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
        <Tarjeta fondo="#F1E9FF" marca="#7A5BD0" etiqueta="Prendas en stock" valor={enStock === null ? '—' : String(enStock)} />
        <Tarjeta fondo="#E7F0FF" marca="#4C78D0" etiqueta="Personas con acceso" valor={equipo === null ? '—' : String(equipo)} />
        <Tarjeta fondo="#FFF4D8" marca="#E0A23A" etiqueta="Categorías" valor={categorias === null ? '—' : String(categorias)} />
        <Tarjeta fondo="#FDE8F0" marca="#D45B8A" etiqueta="Códigos en uso" valor={rango ?? '—'} />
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
          <h2 className="font-semibold">Ventas</h2>
          <div className="mt-5 rounded-2xl bg-[#F7F4FC] px-4 py-8 text-center">
            <p className="font-medium">Sin ventas registradas</p>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-muted">Todavía no hay cobros. Este espacio se completa cuando existan las ventas.</p>
          </div>
        </article>

        <article className="rounded-2xl border border-[#E7E2F5] bg-white p-5 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
          <h2 className="font-semibold">Últimas prendas</h2>
          {visibles.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{prendas.length === 0 ? 'No hay prendas en stock.' : 'Ninguna prenda coincide con esa búsqueda.'}</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#F0ECF7]">
              {visibles.slice(0, 4).map((prenda) => (
                <li key={prenda.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Miniatura categoria={prenda.categoria} tono={prenda.tono} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{prenda.nombre}</span>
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
        <div className="px-5 py-4">
          <h2 className="font-semibold">Prendas en stock</h2>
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
              {visibles.map((prenda, indice) => (
                <tr key={prenda.id} className={indice % 2 === 1 ? 'bg-[#F7F4FC]' : 'bg-white'}>
                  <td className="px-5 py-2.5">
                    <span className="inline-flex items-center gap-3">
                      <Miniatura categoria={prenda.categoria} tono={prenda.tono} />
                      <span className="font-medium">{prenda.nombre}</span>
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
