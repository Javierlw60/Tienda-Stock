'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const LINKS = [
  { href: '/app', label: 'Dashboard', icono: 'panel' },
  { href: '/app/ingreso', label: 'Ingreso de mercadería', icono: 'ingreso' },
  { href: '/app/laboratorio', label: 'Laboratorio visual', icono: 'laboratorio' },
  { href: '/app/stock', label: 'Stock', icono: 'stock' },
  { href: '/app/ventas', label: 'Ventas', icono: 'ventas' },
  { href: '/app/devoluciones', label: 'Devoluciones', icono: 'vuelta' },
  { href: '/app/reportes', label: 'Reportes', icono: 'reportes' },
  { href: '/app/empleados', label: 'Empleados', icono: 'equipo' },
  { href: '/app/configuracion', label: 'Configuración', icono: 'ajuste' },
] as const;

const SOLO_DUENO = new Set(['/app/reportes', '/app/empleados', '/app/configuracion']);

function Trazo({ d }: { d: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Icono({ nombre }: { nombre: (typeof LINKS)[number]['icono'] }) {
  const caminos = {
    panel: 'M3 3h5v5H3V3Zm7 0h5v5h-5V3ZM3 10h5v5H3v-5Zm7 0h5v5h-5v-5Z',
    ingreso: 'M9 3v8M6 8l3 3 3-3M4 15h10',
    stock: 'M3 6.5 9 3l6 3.5v7L9 17l-6-3.5v-7ZM3 6.5 9 10l6-3.5M9 10v7',
    ventas: 'M3 4h2l1.2 7h7.2l1.2-4.5H6M8 14.5h.1M13 14.5h.1',
    vuelta: 'M6 6H3V3M3.5 6.5A6 6 0 1 1 4 12',
    reportes: 'M3 14V8M7.5 14V4M12 14V7M16 14H2',
    equipo: 'M6.5 6a2 2 0 1 0 0.1 0M12 6.5a1.6 1.6 0 1 0 0.1 0M3 14c.4-2 1.8-3 3.5-3s3.1 1 3.5 3M11 11.2c1.2.1 2.2.8 2.6 2.3',
    ajuste: 'M9 6.8a2.2 2.2 0 1 0 0.1 0M9 2.5v2M9 13.5v2M2.5 9h2M13.5 9h2',
    laboratorio: 'M9 5.2a3.3 3.3 0 1 0 .1 0M9 2.8v1.1M9 14.1v1.1M2.8 9h1.1M14.1 9h1.1',
  };
  return <Trazo d={caminos[nombre]} />;
}

export default function Sidebar({
  nombreLocal,
  saludo,
  detalle,
  rol,
  laboratorio = false,
}: {
  nombreLocal: string;
  saludo: string;
  detalle: string;
  rol: 'dueno' | 'empleado';
  laboratorio?: boolean;
}) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const links = LINKS.filter((link) => {
    if (link.href === '/app/laboratorio') return laboratorio && rol === 'dueno';
    return rol === 'dueno' || !SOLO_DUENO.has(link.href);
  });
  const inicial = saludo.trim().charAt(0).toUpperCase() || 'T';

  useEffect(() => {
    setAbierto(false);
  }, [pathname]);

  return (
    <aside className="flex flex-col bg-[#32275F] text-white lg:w-[232px] lg:shrink-0">
      <div className="flex items-center gap-2 px-3 py-3 lg:px-4 lg:pb-3 lg:pt-5">
        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-white/10 lg:hidden"
          aria-expanded={abierto}
          aria-controls="menu-tienda"
          onClick={() => setAbierto((valor) => !valor)}
        >
          <span className="sr-only">{abierto ? 'Cerrar menú' : 'Abrir menú'}</span>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 5h12M3 9h12M3 13h12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <span className="inline-flex min-w-0 flex-1 items-center gap-2 font-semibold tracking-tight">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="hidden lg:block">
            <path d="M11 3.2a1.6 1.6 0 0 1 1.5 1.6c0 .6-.3 1-.8 1.3M11.7 6.2v1.4M5.2 15.2 11 11.2l5.8 4M5.2 15.2h11.6" fill="none" stroke="#E7E2FF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="truncate">Tienda-Stock</span>
        </span>
        <form action="/auth/salir" method="post" className="lg:hidden">
          <button type="submit" className="min-h-11 rounded-full px-2 text-sm text-[#E7E2FF]">
            Cerrar sesión
          </button>
        </form>
      </div>

      <div className="mx-3 mb-3 hidden items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 lg:flex">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#E7E2FF] text-sm font-semibold text-[#32275F]">
          {inicial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{nombreLocal}</p>
          <p className="truncate text-xs text-[#D5CEF2]">{saludo} · {detalle}</p>
        </div>
      </div>

      <nav
        id="menu-tienda"
        aria-label="Secciones"
        className={`${abierto ? 'flex' : 'hidden'} flex-col gap-1 px-3 pb-3 lg:flex lg:flex-1`}
      >
        {links.map((link) => {
          const activo = link.href === '/app' ? pathname === '/app' : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={activo ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium ${
                activo ? 'bg-[#6D5BD0] text-white' : 'text-[#E7E2FF] hover:bg-white/10'
              }`}
            >
              <Icono nombre={link.icono} />
              {link.label}
            </Link>
          );
        })}
        <div className="mt-2 rounded-2xl bg-gradient-to-br from-[#6D5BD0] to-[#8A6FE0] p-4 lg:hidden">
          <p className="font-semibold">Vidriera digital</p>
          <p className="mt-1 text-xs leading-5 text-white/90">El catálogo público llega en la Fase 2B.</p>
          <p className="mt-3 inline-flex rounded-full bg-white/20 px-3 py-1 text-xs font-medium">Próximamente</p>
        </div>
      </nav>

      <div className="m-3 hidden rounded-2xl bg-gradient-to-br from-[#6D5BD0] to-[#8A6FE0] p-4 lg:block">
        <p className="font-semibold">Vidriera digital</p>
        <p className="mt-1 text-xs leading-5 text-white/90">El catálogo público llega en la Fase 2B.</p>
        <p className="mt-3 inline-flex rounded-full bg-white/20 px-3 py-1 text-xs font-medium">Próximamente</p>
      </div>

      <form action="/auth/salir" method="post" className="mt-auto hidden border-t border-white/10 p-3 lg:block">
        <button type="submit" className="min-h-11 w-full rounded-xl px-3 text-left text-sm text-[#E7E2FF] hover:bg-white/10">
          Cerrar sesión
        </button>
      </form>
    </aside>
  );
}
