'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Marca } from '@/components/marca';
import { createClient } from '@/lib/supabase/client';

export default function RecuperarPage() {
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    const supabase = createClient();
    const { error: fallo } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
    setCargando(false);
    if (fallo) {
      setError('No se pudo enviar el correo. Probá de nuevo en unos minutos.');
      return;
    }
    setEnviado(true);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <Marca />
      <Link href="/login" className="mb-8 mt-8 inline-flex min-h-11 items-center text-sm font-medium text-brand-ink">
        Volver
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Recuperar contraseña</h1>
      <p className="mt-2 text-muted">Te enviamos un enlace para elegir una nueva.</p>
      {enviado ? (
        <p role="status" className="mt-8 rounded-2xl border border-line bg-ok-bg p-6 text-brand-ink">
          Si el correo está registrado, vas a recibir el enlace en unos instantes.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={cargando} className="min-h-12 w-full rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50">
            {cargando ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </form>
      )}
    </main>
  );
}
