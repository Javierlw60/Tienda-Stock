import Link from 'next/link';

const FEATURES = [
  {
    titulo: 'Ingreso por foto',
    desc: 'Sacás la foto, elegís la categoría y la app asigna el código desde el #1000. Sin etiquetas, sin planillas.',
  },
  {
    titulo: 'Ventas ágiles',
    desc: 'Foto del artículo → precio automático → cobro con recargos por medio de pago. Stock descontado al instante.',
  },
  {
    titulo: 'Reportes y balances',
    desc: 'Cierres de turno, ventas por vendedor, ganancias reales y gráficos. Todo consultable, siempre actualizado.',
  },
  {
    titulo: 'Alertas inteligentes',
    desc: 'Te avisa qué está mucho tiempo en tienda, qué conviene reponer y qué temporada se viene.',
  },
  {
    titulo: 'Fiscalidad al día',
    desc: 'Libros de IVA, Ingresos Brutos y más. Alerta mensual con la ecuación fiscal para decidir mejor.',
  },
  {
    titulo: 'Tu tienda, tu mundo',
    desc: 'Cada negocio tiene sus datos, sus empleados y su stock, aislados y seguros en la nube.',
  },
];

export default function Home() {
  return (
    <main>
      <header className="relative overflow-hidden bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-20 md:flex-row md:items-center md:py-28">
          <div className="flex-1">
            <p className="mb-4 inline-block rounded-full border border-white/20 px-4 py-1 text-xs uppercase tracking-widest text-white/70">
              Gestión profesional para indumentaria
            </p>
            <h1 className="text-4xl font-bold leading-tight md:text-6xl">
              Tu tienda, controlada
              <br />
              <span className="text-emerald-400">desde una foto.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/80">
              Stock, ventas, reportes, alertas y facturación en una sola app.
              Instalable en computadora, tablet y celular. Cada tienda vive en su
              propio mundo.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link href="/registro" className="rounded-xl bg-emerald-500 px-8 py-4 text-lg font-semibold text-slate-900 transition hover:bg-emerald-400">
                Registrate gratis
              </Link>
              <Link href="/login" className="rounded-xl border border-white/30 px-8 py-4 text-lg font-semibold text-white transition hover:bg-white/10">
                Ya tengo cuenta
              </Link>
            </div>
          </div>
          <div className="flex-1">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="rounded-xl bg-white/10 p-6">
                  <p className="text-3xl font-bold text-emerald-400">#1000+</p>
                  <p className="mt-1 text-sm text-white/70">Códigos automáticos</p>
                </div>
                <div className="rounded-xl bg-white/10 p-6">
                  <p className="text-3xl font-bold text-emerald-400">100%</p>
                  <p className="mt-1 text-sm text-white/70">Responsive y offline</p>
                </div>
                <div className="rounded-xl bg-white/10 p-6">
                  <p className="text-3xl font-bold text-emerald-400">24/7</p>
                  <p className="mt-1 text-sm text-white/70">Sincronizado en la nube</p>
                </div>
                <div className="rounded-xl bg-white/10 p-6">
                  <p className="text-3xl font-bold text-emerald-400">A·B·C</p>
                  <p className="mt-1 text-sm text-white/70">Facturación ARCA</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold md:text-4xl">
          Todo lo que tu negocio necesita
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-600">
          Pensado para dueños y empleados: rápido, claro y sin planillas.
        </p>
        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.titulo} className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm transition hover:shadow-md">
              <h3 className="text-xl font-semibold">{f.titulo}</h3>
              <p className="mt-3 text-slate-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-slate-900 py-16 text-white">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2 className="text-3xl font-bold md:text-4xl">
            Empezá hoy. Tu primera prenda en 30 segundos.
          </h2>
          <Link href="/registro" className="mt-8 inline-block rounded-xl bg-emerald-500 px-10 py-4 text-lg font-semibold text-slate-900 transition hover:bg-emerald-400">
            Crear mi tienda
          </Link>
        </div>
      </section>

      <footer className="py-10 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} StockApp — Gestión para tiendas de indumentaria.
      </footer>
    </main>
  );
}