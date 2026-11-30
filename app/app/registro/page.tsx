'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function RegistroPage() {
  const [form, setForm] = useState({
    nombreLocal: '',
    nombre: '',
    apellido: '',
    email: '',
    password: '',
    sitio: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [cargando, setCargando] = useState(false);

  const set = (campo: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [campo]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo registrar');
      setOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
      <Link href="/" className="mb-8 text-sm text-slate-500 hover:text-slate-800">
        ← Volver al inicio
      </Link>

      <h1 className="text-3xl font-bold">Creá tu tienda</h1>
      <p className="mt-2 text-slate-600">
        Un solo paso. Después completás los datos del local y empezás a cargar stock.
      </p>

      {ok ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-8">
          <h2 className="text-xl font-semibold text-emerald-800">
            Revisá tu correo
          </h2>
          <p className="mt-3 text-emerald-700">
            Te enviamos un enlace para confirmar la cuenta. La tienda se crea cuando lo abrís.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block font-medium text-emerald-800 underline"
          >
            Iniciar sesión
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <label className="block text-sm font-medium">Nombre del local</label>
            <input
              required
              value={form.nombreLocal}
              onChange={set('nombreLocal')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
              placeholder="Ej: Tienda Luna"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium">Nombre</label>
              <input
                required
                value={form.nombre}
                onChange={set('nombre')}
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Apellido</label>
              <input
                required
                value={form.apellido}
                onChange={set('apellido')}
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={set('email')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Contraseña</label>
            <input
              required
              type="password"
              minLength={8}
              value={form.password}
              onChange={set('password')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
            placeholder="Mínimo 8 caracteres"
          />
          </div>
          <input
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            name="sitio"
            value={form.sitio ?? ''}
            onChange={set('sitio')}
            className="hidden"
          />

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cargando}
            className="w-full rounded-xl bg-slate-900 py-4 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            {cargando ? 'Creando cuenta…' : 'Crear mi tienda'}
          </button>

          <p className="text-center text-sm text-slate-500">
            ¿Ya tenés cuenta?{' '}
            <Link href="/login" className="font-medium text-emerald-600 hover:underline">
              Iniciá sesión
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}
