'use client';

import Link from 'next/link';
import { useState } from 'react';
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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link href="/login" className="mb-8 text-sm text-slate-500 hover:text-slate-800">
        ← Volver
      </Link>
      <h1 className="text-3xl font-bold">Recuperar contraseña</h1>
      <p className="mt-2 text-slate-600">Te enviamos un enlace para elegir una nueva.</p>
      {enviado ? (
        <p className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-800">
          Si el correo está registrado, vas a recibir el enlace en unos instantes.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={cargando}
            className="w-full rounded-xl bg-slate-900 py-4 font-semibold text-white disabled:opacity-50"
          >
            {cargando ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </form>
      )}
    </main>
  );
}
