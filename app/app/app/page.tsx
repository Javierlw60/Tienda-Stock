import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

const PENDIENTES = [
  { titulo: 'Ingreso de mercadería', detalle: 'La carga por foto llega en la Fase 2.' },
  { titulo: 'Stock', detalle: 'El inventario se abre cuando existan las prendas cargadas.' },
  { titulo: 'Ventas', detalle: 'El cobro todavía no está disponible.' },
  { titulo: 'Devoluciones', detalle: 'El reingreso de prendas queda para una fase posterior.' },
];

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from('users').select('rol').eq('id', user?.id ?? '').maybeSingle();
  const consultaPrendas = await supabase
    .from('piezas')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'en_stock');
  const prendas = consultaPrendas.error ? null : consultaPrendas.count;

  const dueno = perfil?.rol === 'dueno';

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <p className="mt-2 max-w-xl text-muted">Elegí una tarea disponible. Lo que sigue en construcción está marcado.</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-lg font-semibold">Prendas en stock</h2>
          <p className="mt-3 text-4xl font-semibold tracking-tight">{prendas === null ? '—' : prendas}</p>
          <p className="mt-2 text-sm text-muted">Cantidad real de piezas en stock de esta tienda.</p>
        </article>
        {dueno ? (
          <Link href="/app/empleados" className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-lg font-semibold">Empleados</h2>
            <p className="mt-3 text-sm leading-6 text-muted">Invitá a una persona, editá su nombre o desactivá su acceso.</p>
            <span className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brand-ink">Abrir empleados</span>
          </Link>
        ) : (
          <article className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-lg font-semibold">Tu acceso</h2>
            <p className="mt-3 text-sm leading-6 text-muted">Podés recorrer las secciones habilitadas para empleados.</p>
          </article>
        )}
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Todavía no disponible</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {PENDIENTES.map((item) => (
            <li key={item.titulo} className="rounded-2xl border border-dashed border-line bg-surface p-5">
              <h3 className="font-semibold">{item.titulo}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{item.detalle}</p>
            </li>
          ))}
          {dueno && (
            <li className="rounded-2xl border border-dashed border-line bg-surface p-5">
              <h3 className="font-semibold">Reportes y configuración</h3>
              <p className="mt-2 text-sm leading-6 text-muted">Los cierres, la fiscalidad y la configuración administrativa llegan más adelante.</p>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
