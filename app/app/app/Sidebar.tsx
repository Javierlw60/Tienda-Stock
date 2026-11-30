'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/app', label: 'Dashboard' },
  { href: '/app/ingreso', label: 'Ingreso de mercadería' },
  { href: '/app/stock', label: 'Stock' },
  { href: '/app/ventas', label: 'Ventas' },
  { href: '/app/devoluciones', label: 'Devoluciones' },
  { href: '/app/reportes', label: 'Reportes' },
  { href: '/app/empleados', label: 'Empleados' },
  { href: '/app/configuracion', label: 'Configuración' },
];

const SOLO_DUENO = new Set(['/app/reportes', '/app/empleados', '/app/configuracion']);

export default function Sidebar({
  nombreLocal,
  usuario,
  rol,
}: {
  nombreLocal: string;
  usuario: string;
  rol: 'dueno' | 'empleado';
}) {
  const pathname = usePathname();
  const links = LINKS.filter((link) => rol === 'dueno' || !SOLO_DUENO.has(link.href));

  return (
    <aside className="flex flex-col border-b border-line bg-surface md:w-64 md:shrink-0 md:border-b-0 md:border-r">
      <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-6 md:px-6">
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold tracking-tight">{nombreLocal}</p>
          <p className="mt-1 truncate text-sm text-muted">{usuario}</p>
        </div>
        <form action="/auth/salir" method="post" className="md:hidden">
          <button type="submit" className="min-h-11 rounded-full px-3 text-sm font-medium text-brand-ink">
            Cerrar sesión
          </button>
        </form>
      </div>
      <nav aria-label="Secciones" className="flex gap-2 overflow-x-auto px-4 pb-4 md:flex-1 md:flex-col md:overflow-visible md:px-4">
        {links.map((link) => {
          const activo = link.href === '/app' ? pathname === '/app' : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={activo ? 'page' : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-3.5 text-sm font-medium md:w-full ${
                activo ? 'bg-[#23283B] text-white shadow-sm' : 'text-ink hover:bg-canvas'
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <form action="/auth/salir" method="post" className="mt-auto hidden p-4 md:block">
        <button type="submit" className="min-h-11 w-full rounded-xl px-3.5 text-left text-sm font-medium text-muted hover:bg-canvas hover:text-ink">
          Cerrar sesión
        </button>
      </form>
    </aside>
  );
}
