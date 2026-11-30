import Link from 'next/link';
import { Marca } from '@/components/marca';

const AHORA = [
  { titulo: 'Cuenta de la tienda', desc: 'El dueño se registra, confirma el correo y entra con su sesión.' },
  { titulo: 'Datos del local', desc: 'Titular, domicilio, condición fiscal y coeficiente quedan guardados.' },
  { titulo: 'Empleados', desc: 'El dueño invita, edita y activa o desactiva el acceso de su equipo.' },
];

const DESPUES = [
  { titulo: 'Ingreso por foto', desc: 'La carga de prendas y el código automático llegan en la siguiente fase.' },
  { titulo: 'Stock y ventas', desc: 'El inventario, el cobro y las devoluciones todavía no están disponibles.' },
  { titulo: 'Reportes', desc: 'Los cierres y las ganancias se van a sumar cuando existan las ventas.' },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-canvas text-ink">
      <header className="bg-ink text-canvas">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 py-8 md:px-8 md:py-10">
          <Marca clara />
          <div className="grid items-end gap-8 pb-6 md:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)] md:pb-12">
            <div>
              <h1 className="max-w-xl text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
                Tu tienda, controlada
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-7 text-[#D5E4DF]">
                Una aplicación para la ropa del local: quién entra, qué datos tiene el comercio y quién trabaja en el mostrador.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:flex-col">
              <Link href="/registro" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand px-5 text-base font-semibold text-white">
                Crear mi tienda
              </Link>
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-5 text-base font-semibold text-canvas">
                Ya tengo cuenta
              </Link>
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-14 md:grid-cols-2 md:px-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Disponible ahora</h2>
          <ul className="mt-6 space-y-5">
            {AHORA.map((item) => (
              <li key={item.titulo} className="border-t border-line pt-5">
                <h3 className="font-semibold">{item.titulo}</h3>
                <p className="mt-1 max-w-md text-sm leading-6 text-muted">{item.desc}</p>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Próximamente</h2>
          <ul className="mt-6 space-y-5">
            {DESPUES.map((item) => (
              <li key={item.titulo} className="border-t border-line pt-5">
                <h3 className="font-semibold">{item.titulo}</h3>
                <p className="mt-1 max-w-md text-sm leading-6 text-muted">{item.desc}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="border-t border-line px-5 py-8 text-sm text-muted md:px-8">
        <div className="mx-auto max-w-6xl">Tienda-Stock. Gestión para tiendas de ropa.</div>
      </footer>
    </main>
  );
}
