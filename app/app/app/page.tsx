import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

const PENDIENTES = [
  { titulo: 'Ingreso de mercadería', detalle: 'La carga por foto llega en la Fase 2.' },
  { titulo: 'Stock', detalle: 'El inventario se abre cuando existan las prendas cargadas.' },
  { titulo: 'Ventas', detalle: 'El cobro todavía no está disponible.' },
  { titulo: 'Devoluciones', detalle: 'El reingreso de prendas queda para una fase posterior.' },
];

const TELAS: Record<string, string> = {
  negro: '#2A2738',
  azul: '#315C9A',
  verde: '#2F6B57',
  rojo: '#8E3A3A',
  blanco: '#F4F1EA',
};

function tela(color: string | null) {
  const clave = (color ?? '').trim().toLowerCase();
  return TELAS[clave] ?? '#D9D4EA';
}

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from('users').select('nombre, rol').eq('id', user?.id ?? '').maybeSingle();
  const consultaPrendas = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, color, talle')
    .eq('estado', 'en_stock')
    .order('codigo');
  const prendas = consultaPrendas.error ? null : (consultaPrendas.data ?? []);
  const consultaEquipo = await supabase.from('users').select('id', { count: 'exact', head: true }).eq('activo', true);
  const equipo = consultaEquipo.error ? null : consultaEquipo.count;
  const dueno = perfil?.rol === 'dueno';
  const codigos = prendas?.map((prenda) => prenda.codigo) ?? [];
  const rango = codigos.length > 0 ? `${Math.min(...codigos)}–${Math.max(...codigos)}` : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-ink">{perfil?.nombre ? `Hola, ${perfil.nombre}` : 'Panel'}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Dashboard</h1>
        </div>
        {dueno && (
          <Link href="/app/empleados" className="inline-flex min-h-11 items-center rounded-full bg-[#23283B] px-5 text-sm font-semibold text-white">
            Abrir empleados
          </Link>
        )}
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <article className="rounded-2xl bg-surface p-5 shadow-[0_8px_24px_rgba(36,28,84,0.06)]">
          <p className="text-sm font-medium text-muted">Prendas en stock</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">{prendas === null ? '—' : prendas.length}</p>
          <p className="mt-2 text-sm leading-6 text-muted">Piezas reales de esta tienda que siguen en stock.</p>
        </article>
        <article className="rounded-2xl bg-surface p-5 shadow-[0_8px_24px_rgba(36,28,84,0.06)]">
          <p className="text-sm font-medium text-muted">Personas con acceso</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">{equipo === null ? '—' : equipo}</p>
          <p className="mt-2 text-sm leading-6 text-muted">Cuentas activas de esta tienda.</p>
        </article>
        <article className="rounded-2xl bg-surface p-5 shadow-[0_8px_24px_rgba(36,28,84,0.06)] sm:col-span-2 xl:col-span-1">
          <p className="text-sm font-medium text-muted">Códigos en uso</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">{rango ?? '—'}</p>
          <p className="mt-2 text-sm leading-6 text-muted">Rango real de las prendas que están en stock.</p>
        </article>
      </section>

      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Prendas de la tienda</h2>
            <p className="mt-1 text-sm text-muted">El espacio de la foto queda listo para la Fase 2.</p>
          </div>
        </div>
        {prendas === null ? (
          <p className="mt-5 rounded-2xl bg-surface p-6 text-sm text-muted">No se pudo leer el stock de esta tienda.</p>
        ) : prendas.length === 0 ? (
          <div className="mt-5 rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
            <p className="text-lg font-semibold">Todavía no hay prendas en stock</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Cuando se cargue la primera pieza, va a aparecer acá con su foto, su código y su talle.</p>
          </div>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-3">
            {prendas.map((prenda) => (
              <li key={prenda.id} className="overflow-hidden rounded-3xl bg-surface shadow-[0_8px_24px_rgba(36,28,84,0.06)]">
                <div className="relative aspect-[4/5]" style={{ background: tela(prenda.color) }}>
                  <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-ink">
                    Foto en la Fase 2
                  </span>
                </div>
                <div className="p-4">
                  <p className="text-xs font-medium text-muted">#{prenda.codigo}</p>
                  <h3 className="mt-1 font-semibold">{prenda.nombre_generico}</h3>
                  <p className="mt-1 text-sm capitalize text-muted">
                    {[prenda.categoria, prenda.color, prenda.talle].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-semibold tracking-tight">Todavía no disponible</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {PENDIENTES.map((item) => (
            <li key={item.titulo} className="rounded-2xl border border-dashed border-[#D5D1E8] bg-surface/80 p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{item.titulo}</h3>
                <span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-medium text-brand-ink">Próximamente</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">{item.detalle}</p>
            </li>
          ))}
          {dueno && (
            <li className="rounded-2xl border border-dashed border-[#D5D1E8] bg-surface/80 p-5 sm:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">Reportes y configuración</h3>
                <span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-medium text-brand-ink">Próximamente</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">Los cierres, la fiscalidad y la configuración administrativa llegan más adelante.</p>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
