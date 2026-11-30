'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Marca } from '@/components/marca';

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

  const campo = 'mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3';

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-5 py-10">
      <Marca />
      <Link href="/" className="mb-8 mt-8 inline-flex min-h-11 items-center text-sm font-medium text-brand-ink">
        Volver al inicio
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Creá tu tienda</h1>
      <p className="mt-2 text-muted">Confirmás el correo y después completás los datos del local.</p>

      {ok ? (
        <div className="mt-8 rounded-2xl border border-line bg-ok-bg p-6">
          <h2 className="text-xl font-semibold text-brand-ink">Revisá tu correo</h2>
          <p className="mt-3 leading-6 text-brand-ink">
            Te enviamos un enlace para confirmar la cuenta. La tienda se crea cuando lo abrís.
          </p>
          <Link href="/login" className="mt-6 inline-flex min-h-11 items-center font-medium text-brand-ink">
            Iniciar sesión
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="nombre-local" className="block text-sm font-medium">
              Nombre del local
            </label>
            <input id="nombre-local" required value={form.nombreLocal} onChange={set('nombreLocal')} className={campo} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="nombre" className="block text-sm font-medium">
                Nombre
              </label>
              <input id="nombre" required value={form.nombre} onChange={set('nombre')} className={campo} />
            </div>
            <div>
              <label htmlFor="apellido" className="block text-sm font-medium">
                Apellido
              </label>
              <input id="apellido" required value={form.apellido} onChange={set('apellido')} className={campo} />
            </div>
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium">
              Email
            </label>
            <input id="email" required type="email" autoComplete="email" value={form.email} onChange={set('email')} className={campo} />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium">
              Contraseña
            </label>
            <input
              id="password"
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={set('password')}
              className={campo}
            />
            <p className="mt-1 text-sm text-muted">Mínimo 8 caracteres.</p>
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
            <p role="alert" className="rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={cargando} className="min-h-12 w-full rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50">
            {cargando ? 'Creando cuenta…' : 'Crear mi tienda'}
          </button>
          <p className="text-center text-sm text-muted">
            ¿Ya tenés cuenta?{' '}
            <Link href="/login" className="font-medium text-brand-ink">
              Iniciá sesión
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}
