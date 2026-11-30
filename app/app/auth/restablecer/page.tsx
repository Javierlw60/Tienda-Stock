'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function RestablecerPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    const supabase = createClient();
    const { error: fallo } = await supabase.auth.updateUser({ password });
    setCargando(false);
    if (fallo) {
      setError('No se pudo guardar la contraseña. Pedí un enlace nuevo.');
      return;
    }
    router.push('/app');
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-3xl font-bold">Nueva contraseña</h1>
      <p className="mt-2 text-slate-600">Elegí una contraseña de al menos 8 caracteres.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <input
          required
          type="password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
        />
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={cargando}
          className="w-full rounded-xl bg-slate-900 py-4 font-semibold text-white disabled:opacity-50"
        >
          {cargando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </main>
  );
}
