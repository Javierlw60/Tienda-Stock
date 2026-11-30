'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link href="/" className="mb-8 text-sm text-slate-500 hover:text-slate-800">
        ← Volver al inicio
      </Link>

      <h1 className="text-3xl font-bold">Iniciar sesión</h1>
      <p className="mt-2 text-slate-600">Entrá a la gestión de tu tienda.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-5">
        <div>
          <label className="block text-sm font-medium">Email</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Contraseña</label>
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {aviso && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{aviso}</p>
        )}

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
          {cargando ? 'Ingresando…' : 'Ingresar'}
        </button>

        <p className="text-center text-sm text-slate-500">
          <Link href="/recuperar" className="font-medium text-emerald-600 hover:underline">
            Olvidé mi contraseña
          </Link>
        </p>
        <p className="text-center text-sm text-slate-500">
          ¿No tenés cuenta?{' '}
          <Link href="/registro" className="font-medium text-emerald-600 hover:underline">
            Registrate
          </Link>
        </p>
      </form>
    </main>
  );
}
