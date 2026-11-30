'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

interface Perfil {
  tenantId: string;
  nombre: string;
  apellido: string;
  nombreLocal: string;
  direccion: string;
  localidad: string;
  cuit: string;
  telefono: string;
  condicionFiscal: 'monotributo' | 'responsable_inscripto' | 'exento';
}

export default function OnboardingPage() {
  const router = useRouter();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [denegado, setDenegado] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return router.push('/login');

      const { data: usuario } = await supabase
        .from('users')
        .select('tenant_id, nombre, apellido, rol')
        .eq('id', user.id)
        .single();
      if (!usuario || usuario.rol !== 'dueno') {
        setDenegado(true);
        return;
      }
      const { data: tenant } = await supabase
        .from('tenants')
        .select('nombre_local')
        .eq('id', usuario.tenant_id)
        .single();
      const { data: privado } = await supabase
        .from('tenant_privado')
        .select('direccion, localidad, cuit, telefono, condicion_fiscal')
        .eq('tenant_id', usuario.tenant_id)
        .single();

      setPerfil({
        tenantId: usuario.tenant_id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        nombreLocal: tenant?.nombre_local ?? '',
        direccion: privado?.direccion ?? '',
        localidad: privado?.localidad ?? '',
        cuit: privado?.cuit ?? '',
        telefono: privado?.telefono ?? '',
        condicionFiscal: (privado?.condicion_fiscal as Perfil['condicionFiscal']) ?? 'monotributo',
      });
    })();
  }, [router]);

  const set = (campo: keyof Perfil) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setPerfil((p) => (p ? { ...p, [campo]: e.target.value } : p));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!perfil) return;
    setGuardando(true);
    setError(null);
    const supabase = createClient();

    const { error: errTenant } = await supabase
      .from('tenants')
      .update({ nombre_local: perfil.nombreLocal })
      .eq('id', perfil.tenantId);
    const { error: errPrivado } = await supabase
      .from('tenant_privado')
      .update({
        direccion: perfil.direccion || null,
        localidad: perfil.localidad || null,
        cuit: perfil.cuit || null,
        telefono: perfil.telefono || null,
        condicion_fiscal: perfil.condicionFiscal,
      })
      .eq('tenant_id', perfil.tenantId);

    const { error: errUser } = await supabase
      .from('users')
      .update({ nombre: perfil.nombre, apellido: perfil.apellido })
      .eq('id', (await supabase.auth.getUser()).data.user!.id);

    if (errTenant || errPrivado || errUser) {
      setError('No se pudieron guardar los datos');
      setGuardando(false);
      return;
    }
    router.push('/app');
    router.refresh();
  }

  if (denegado) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="text-3xl font-bold">Datos del local</h1>
        <p className="mt-3 text-slate-600">Solo el dueño puede ver y editar estos datos.</p>
      </main>
    );
  }

  if (!perfil) {
    return (
      <main className="flex min-h-screen items-center justify-center text-slate-500">
        Cargando…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <p className="text-sm font-medium uppercase tracking-widest text-emerald-600">
        Paso final
      </p>
      <h1 className="mt-2 text-3xl font-bold">Datos del titular y del local</h1>
      <p className="mt-2 text-slate-600">
        Esta información aparece en tu perfil fiscal y en los comprobantes.
      </p>

      <form onSubmit={guardar} className="mt-8 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium">Nombre</label>
            <input required value={perfil.nombre} onChange={set('nombre')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium">Apellido</label>
            <input required value={perfil.apellido} onChange={set('apellido')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium">Nombre del local</label>
          <input required value={perfil.nombreLocal} onChange={set('nombreLocal')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium">Dirección</label>
            <input value={perfil.direccion} onChange={set('direccion')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium">Localidad</label>
            <input value={perfil.localidad} onChange={set('localidad')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium">CUIT</label>
            <input value={perfil.cuit} onChange={set('cuit')} placeholder="XX-XXXXXXXX-X" className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium">Teléfono</label>
            <input value={perfil.telefono} onChange={set('telefono')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium">Condición fiscal</label>
          <select value={perfil.condicionFiscal} onChange={set('condicionFiscal')} className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none">
            <option value="monotributo">Monotributo</option>
            <option value="responsable_inscripto">Responsable Inscripto</option>
            <option value="exento">Exento</option>
          </select>
          <p className="mt-1 text-xs text-slate-500">
            La facturación electrónica ARCA queda desactivada hasta que la actives
            desde Configuración.
          </p>
        </div>

        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={guardando}
          className="w-full rounded-xl bg-slate-900 py-4 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
        >
          {guardando ? 'Guardando…' : 'Guardar e ir a mi tienda'}
        </button>
      </form>
    </main>
  );
}
