'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Marca } from '@/components/marca';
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
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <Marca />
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">Nueva contraseña</h1>
      <p className="mt-2 text-muted">Elegí una contraseña de al menos 8 caracteres.</p>
      <form onSubmit={onSubmit} className="mt-8 space-y-5">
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
          />
        </div>
        {error && (
          <p role="alert" className="rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={cargando} className="min-h-12 w-full rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50">
          {cargando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </main>
  );
}
