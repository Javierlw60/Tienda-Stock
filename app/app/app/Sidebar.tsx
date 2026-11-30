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
    <aside className="bg-ink text-canvas md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col">
      <div className="flex items-start justify-between gap-3 px-4 py-4 md:px-5 md:py-6">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{nombreLocal}</p>
          <p className="truncate text-sm text-[#C5D5D0]">{usuario}</p>
        </div>
        <form action="/auth/salir" method="post" className="md:hidden">
          <button type="submit" className="min-h-11 rounded-xl px-3 text-sm font-medium text-canvas">
            Cerrar sesión
          </button>
        </form>
      </div>
      <nav aria-label="Secciones" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible md:px-3">
        {links.map((link) => {
          const activo = link.href === '/app' ? pathname === '/app' : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={activo ? 'page' : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-medium md:w-full ${
                activo ? 'bg-brand text-white' : 'text-[#E7F3EF] hover:bg-white/10'
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <form action="/auth/salir" method="post" className="hidden border-t border-white/10 p-3 md:block">
        <button type="submit" className="min-h-11 w-full rounded-xl px-3 text-left text-sm font-medium text-canvas hover:bg-white/10">
          Cerrar sesión
        </button>
      </form>
    </aside>
  );
}
