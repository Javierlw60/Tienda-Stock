'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/app', label: 'Dashboard', icon: '◧' },
  { href: '/app/ingreso', label: 'Ingreso de mercadería', icon: '📸' },
  { href: '/app/stock', label: 'Stock', icon: '▦' },
  { href: '/app/ventas', label: 'Ventas', icon: '💲' },
  { href: '/app/devoluciones', label: 'Devoluciones', icon: '↩' },
  { href: '/app/reportes', label: 'Reportes', icon: '📊' },
  { href: '/app/empleados', label: 'Empleados', icon: '👥' },
  { href: '/app/configuracion', label: 'Configuración', icon: '⚙' },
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
    <aside className="flex w-full flex-col border-r border-slate-200 bg-white md:min-h-screen md:w-64">
      <div className="border-b border-slate-200 px-6 py-5">
        <p className="truncate text-lg font-bold">{nombreLocal}</p>
        <p className="truncate text-sm text-slate-500">{usuario}</p>
      </div>
      <nav className="flex flex-row overflow-x-auto md:flex-1 md:flex-col md:overflow-visible">
        {links.map((l) => {
          const activo =
            l.href === '/app' ? pathname === '/app' : pathname.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`flex items-center gap-3 whitespace-nowrap px-6 py-3 text-sm font-medium transition ${
                activo
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span aria-hidden>{l.icon}</span>
              {l.label}
            </Link>
          );
        })}
      </nav>
      <form action="/auth/salir" method="post" className="border-t border-slate-200 p-4">
        <button type="submit" className="w-full rounded-xl px-4 py-3 text-left text-sm font-medium text-slate-600 hover:bg-slate-50">
          Cerrar sesión
        </button>
      </form>
    </aside>
  );
}
