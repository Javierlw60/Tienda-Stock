import Link from 'next/link';

const SECCIONES = [
  {
    href: '/app/ingreso',
    titulo: 'Ingreso de mercadería',
    desc: 'Sacá la foto, elegí la categoría y listo. El código se asigna solo desde el #1000.',
    cta: 'Cargar prenda',
  },
  {
    href: '/app/stock',
    titulo: 'Stock existente',
    desc: 'Todas las piezas de la tienda con precios, estado y semáforo de rotación.',
    cta: 'Ver stock',
  },
  {
    href: '/app/ventas',
    titulo: 'Ventas',
    desc: 'Foto del artículo → precio automático → cobro. El stock se descuenta solo.',
    cta: 'Nueva venta',
  },
  {
    href: '/app/reportes',
    titulo: 'Reportes',
    desc: 'Cierres de turno, ventas por vendedor, ganancias y gráficos.',
    cta: 'Ver reportes',
  },
];

export default function Dashboard() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <p className="mt-1 text-slate-600">
        Bienvenido. Elegí por dónde empezar.
      </p>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {SECCIONES.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
          >
            <h2 className="text-lg font-semibold group-hover:text-emerald-700">
              {s.titulo}
            </h2>
            <p className="mt-2 text-sm text-slate-600">{s.desc}</p>
            <span className="mt-4 inline-block text-sm font-medium text-emerald-600">
              {s.cta} →
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Estado del sistema</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          <li>✅ Registro, login y empleados — activo</li>
          <li>🔧 Ingreso por foto, stock y ventas — en construcción (Fases 2–3)</li>
          <li>🔧 Reportes, alertas y fiscalidad — próximamente (Fases 5–7)</li>
          <li>🔒 Facturación ARCA — desactivada (se activa desde Configuración)</li>
        </ul>
      </div>
    </div>
  );
}
