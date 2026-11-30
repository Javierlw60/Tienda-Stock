'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

interface Datos {
  tenantId: string;
  nombre: string;
  apellido: string;
  nombreLocal: string;
  direccion: string;
  localidad: string;
  cuit: string;
  telefono: string;
  condicionFiscal: 'monotributo' | 'responsable_inscripto' | 'exento';
  coeficiente: string;
  recargoCredito: string;
  recargoDebito: string;
  recargoTransferencia: string;
  recargoBilletera: string;
  recargoEfectivo: string;
}

const PASOS = ['Titular y local', 'Condición fiscal', 'Precios', 'Primera prenda'];

export default function OnboardingPage() {
  const router = useRouter();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [paso, setPaso] = useState(0);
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

      let { data: usuario } = await supabase
        .from('users')
        .select('tenant_id, nombre, apellido, rol')
        .eq('id', user.id)
        .maybeSingle();

      if (!usuario) {
        const { error: alta } = await supabase.rpc('completar_registro');
        if (alta) {
          setError('No se pudo preparar la tienda. Podés reintentar.');
          return;
        }
        const segunda = await supabase
          .from('users')
          .select('tenant_id, nombre, apellido, rol')
          .eq('id', user.id)
          .maybeSingle();
        usuario = segunda.data;
      }

      if (!usuario || usuario.rol !== 'dueno') {
        setDenegado(true);
        return;
      }

      const [{ data: tenant }, { data: privado }, { data: config }] = await Promise.all([
        supabase.from('tenants').select('nombre_local').eq('id', usuario.tenant_id).single(),
        supabase
          .from('tenant_privado')
          .select('direccion, localidad, cuit, telefono, condicion_fiscal')
          .eq('tenant_id', usuario.tenant_id)
          .single(),
        supabase
          .from('tenant_config')
          .select('coeficiente_global, recargo_credito, recargo_debito, recargo_transferencia, recargo_billetera_virtual, recargo_efectivo')
          .eq('tenant_id', usuario.tenant_id)
          .single(),
      ]);

      setDatos({
        tenantId: usuario.tenant_id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        nombreLocal: tenant?.nombre_local ?? '',
        direccion: privado?.direccion ?? '',
        localidad: privado?.localidad ?? '',
        cuit: privado?.cuit ?? '',
        telefono: privado?.telefono ?? '',
        condicionFiscal: privado?.condicion_fiscal ?? 'monotributo',
        coeficiente: String(config?.coeficiente_global ?? 100),
        recargoCredito: String(config?.recargo_credito ?? 10),
        recargoDebito: String(config?.recargo_debito ?? 0),
        recargoTransferencia: String(config?.recargo_transferencia ?? 0),
        recargoBilletera: String(config?.recargo_billetera_virtual ?? 5),
        recargoEfectivo: String(config?.recargo_efectivo ?? 0),
      });
    })();
  }, [router]);

  function setCampo(campo: keyof Datos) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setDatos((actual) => (actual ? { ...actual, [campo]: e.target.value } : actual));
  }

  async function guardar(siguiente: number | 'app') {
    if (!datos) return;
    setGuardando(true);
    setError(null);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();

    const operaciones = [
      supabase.from('users').update({ nombre: datos.nombre, apellido: datos.apellido }).eq('id', auth.user!.id),
      supabase.from('tenants').update({ nombre_local: datos.nombreLocal }).eq('id', datos.tenantId),
      supabase
        .from('tenant_privado')
        .update({
          direccion: datos.direccion || null,
          localidad: datos.localidad || null,
          cuit: datos.cuit || null,
          telefono: datos.telefono || null,
          condicion_fiscal: datos.condicionFiscal,
        })
        .eq('tenant_id', datos.tenantId),
      supabase
        .from('tenant_config')
        .update({
          coeficiente_global: Number(datos.coeficiente),
          recargo_credito: Number(datos.recargoCredito),
          recargo_debito: Number(datos.recargoDebito),
          recargo_transferencia: Number(datos.recargoTransferencia),
          recargo_billetera_virtual: Number(datos.recargoBilletera),
          recargo_efectivo: Number(datos.recargoEfectivo),
        })
        .eq('tenant_id', datos.tenantId),
    ];
    if (siguiente === 'app') {
      operaciones.push(supabase.from('tenants').update({ onboarding_completo: true }).eq('id', datos.tenantId));
    }

    const resultados = await Promise.all(operaciones);
    setGuardando(false);
    if (resultados.some((resultado) => resultado.error)) {
      setError('No se pudieron guardar los datos');
      return;
    }
    if (siguiente === 'app') {
      router.push('/app');
      router.refresh();
      return;
    }
    setPaso(siguiente);
  }

  if (denegado) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Datos del local</h1>
        <p className="mt-3 text-muted">Solo el dueño puede ver y editar estos datos.</p>
      </main>
    );
  }

  if (error && !datos) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-12">
        <p role="alert" className="text-danger">{error}</p>
        <button className="mt-4 min-h-11 underline" onClick={() => location.reload()}>
          Reintentar
        </button>
      </main>
    );
  }

  if (!datos) {
    return <main className="flex min-h-screen items-center justify-center text-muted" role="status">Cargando…</main>;
  }

  const campo = 'mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3';

  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <p className="text-sm font-medium text-brand-ink">
        Paso {paso + 1} de 4. {PASOS[paso]}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Datos del titular y del local</h1>

      {paso === 0 && (
        <form
          className="mt-8 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(1);
          }}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Nombre
              <input required value={datos.nombre} onChange={setCampo('nombre')} className={campo} />
            </label>
            <label className="block text-sm font-medium">
              Apellido
              <input required value={datos.apellido} onChange={setCampo('apellido')} className={campo} />
            </label>
          </div>
          <label className="block text-sm font-medium">
            Nombre del local
            <input required value={datos.nombreLocal} onChange={setCampo('nombreLocal')} className={campo} />
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Dirección
              <input value={datos.direccion} onChange={setCampo('direccion')} className={campo} />
            </label>
            <label className="block text-sm font-medium">
              Localidad
              <input value={datos.localidad} onChange={setCampo('localidad')} className={campo} />
            </label>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              CUIT
              <input value={datos.cuit} onChange={setCampo('cuit')} className={campo} />
            </label>
            <label className="block text-sm font-medium">
              Teléfono
              <input value={datos.telefono} onChange={setCampo('telefono')} className={campo} />
            </label>
          </div>
          <Botones guardando={guardando} onBack={null} etiqueta="Guardar y continuar" />
        </form>
      )}

      {paso === 1 && (
        <form
          className="mt-8 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(2);
          }}
        >
          <label className="block text-sm font-medium">
            Condición fiscal
            <select value={datos.condicionFiscal} onChange={setCampo('condicionFiscal')} className={campo}>
              <option value="monotributo">Monotributo</option>
              <option value="responsable_inscripto">Responsable Inscripto</option>
              <option value="exento">Exento</option>
            </select>
          </label>
          <p className="text-sm leading-6 text-muted">La facturación electrónica ARCA queda desactivada. Se activa más adelante desde Configuración.</p>
          <Botones guardando={guardando} onBack={() => setPaso(0)} etiqueta="Guardar y continuar" />
        </form>
      )}

      {paso === 2 && (
        <form
          className="mt-8 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(3);
          }}
        >
          <label className="block text-sm font-medium">
            Coeficiente global
            <input required type="number" min="0" step="0.01" value={datos.coeficiente} onChange={setCampo('coeficiente')} className={campo} />
          </label>
          <div className="grid gap-5 sm:grid-cols-2">
            <Numero etiqueta="Recargo crédito" valor={datos.recargoCredito} onChange={setCampo('recargoCredito')} />
            <Numero etiqueta="Recargo débito" valor={datos.recargoDebito} onChange={setCampo('recargoDebito')} />
            <Numero etiqueta="Recargo transferencia" valor={datos.recargoTransferencia} onChange={setCampo('recargoTransferencia')} />
            <Numero etiqueta="Recargo billetera" valor={datos.recargoBilletera} onChange={setCampo('recargoBilletera')} />
            <Numero etiqueta="Recargo efectivo" valor={datos.recargoEfectivo} onChange={setCampo('recargoEfectivo')} />
          </div>
          <Botones guardando={guardando} onBack={() => setPaso(1)} etiqueta="Guardar y continuar" />
        </form>
      )}

      {paso === 3 && (
        <div className="mt-8 space-y-5">
          <p className="leading-7 text-muted">
            La carga de la primera prenda por foto llega en la Fase 2. Podés entrar a la tienda y completarla más adelante.
          </p>
          {error && <p role="alert" className="rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">{error}</p>}
          <div className="flex gap-3">
            <button type="button" onClick={() => setPaso(2)} className="min-h-12 rounded-xl border border-line bg-surface px-5 py-3">
              Volver
            </button>
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardar('app')}
              className="min-h-12 flex-1 rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Continuar más adelante'}
            </button>
          </div>
        </div>
      )}

      {error && paso < 3 && (
        <p role="alert" className="mt-4 rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">{error}</p>
      )}
    </main>
  );
}

function Numero({
  etiqueta,
  valor,
  onChange,
}: {
  etiqueta: string;
  valor: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <label className="block text-sm font-medium">
      {etiqueta}
      <input required type="number" min="0" step="0.01" value={valor} onChange={onChange} className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3" />
    </label>
  );
}

function Botones({
  guardando,
  onBack,
  etiqueta,
}: {
  guardando: boolean;
  onBack: (() => void) | null;
  etiqueta: string;
}) {
  return (
    <div className="flex gap-3">
      {onBack && (
        <button type="button" onClick={onBack} className="min-h-12 rounded-xl border border-line bg-surface px-5 py-3">
          Volver
        </button>
      )}
      <button type="submit" disabled={guardando} className="min-h-12 flex-1 rounded-xl bg-ink py-3 font-semibold text-white disabled:opacity-50">
        {guardando ? 'Guardando…' : etiqueta}
      </button>
    </div>
  );
}
