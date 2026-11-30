'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Marca } from '@/components/marca';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    const codigo = new URLSearchParams(window.location.search).get('aviso');
    if (codigo === 'inactivo') setAviso('Tu acceso está desactivado. Pedile al dueño que lo habilite.');
    if (codigo === 'confirmacion') setAviso('El enlace de correo no es válido o ya venció.');
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      const confirmar = /confirm/i.test(error?.message ?? '');
      setError(confirmar ? 'Tenés que confirmar el correo antes de entrar.' : 'Email o contraseña incorrectos');
      setCargando(false);
      return;
    }
    const { data: perfil } = await supabase.from('users').select('activo').eq('id', data.user.id).maybeSingle();
    if (perfil?.activo === false) {
      await supabase.auth.signOut();
      setAviso('Tu acceso está desactivado. Pedile al dueño que lo habilite.');
      setCargando(false);
      router.replace('/login?aviso=inactivo');
      return;
    }
    router.push('/app');
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <Marca />
      <Link href="/" className="mb-8 mt-8 inline-flex min-h-11 items-center text-sm font-medium text-brand-ink">
        Volver al inicio
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">Iniciar sesión</h1>
      <p className="mt-2 text-muted">Entrá a la gestión de tu tienda.</p>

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
        <div>
          <label htmlFor="password" className="block text-sm font-medium">
            Contraseña
          </label>
          <input
            id="password"
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
          />
        </div>

        {aviso && (
          <p role="status" className="rounded-xl border border-[#E7D3A1] bg-warn-bg px-4 py-3 text-sm text-warn">
            {aviso}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={cargando}
          className="min-h-12 w-full rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50"
        >
          {cargando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <p className="text-center text-sm text-muted">
          <Link href="/recuperar" className="inline-flex min-h-11 items-center font-medium text-brand-ink">
            Olvidé mi contraseña
          </Link>
        </p>
        <p className="text-center text-sm text-muted">
          ¿No tenés cuenta?{' '}
          <Link href="/registro" className="font-medium text-brand-ink">
            Registrate
          </Link>
        </p>
      </form>
    </main>
  );
}
