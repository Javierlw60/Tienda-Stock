import { createClient } from '@/lib/supabase/server';
import { formaHabilitada } from '@/lib/forma/acceso';
import { asistenteHabilitado } from '@/lib/asistente/acceso';
import { FormularioIngreso, type ModeloIngreso } from './formulario';

function categoriasVisibles(lista: ModeloIngreso[]) {
  const grupos = new Map<string, Map<string, number>>();
  for (const modelo of lista) {
    const nombre = modelo.categoria.trim();
    if (!nombre) continue;
    const clave = nombre.toLocaleLowerCase('es');
    const grafias = grupos.get(clave) ?? new Map<string, number>();
    grafias.set(nombre, (grafias.get(nombre) ?? 0) + 1);
    grupos.set(clave, grafias);
  }
  return [...grupos.values()].map((grafias) => [...grafias.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0][0]);
}

export default async function Pagina() {
  const supabase = await createClient();
  const { data: modelos } = await supabase
    .from('modelos')
    .select('id, nombre, categoria, marca, descripcion, variantes(talle, color)')
    .order('nombre');
  const { data: coeficiente } = await supabase.rpc('coeficiente_visible');
  const lista = (modelos ?? []) as ModeloIngreso[];
  const categorias = categoriasVisibles(lista);
  const { data: sesion } = await supabase.auth.getUser();
  const { data: perfil } = sesion.user
    ? await supabase.from('users').select('tenant_id').eq('id', sesion.user.id).maybeSingle()
    : { data: null };

  return (
    <section>
      <h1 className="text-3xl font-semibold tracking-tight">Ingreso de mercadería</h1>
      <p className="mt-1 max-w-xl text-sm text-muted">Una foto, el modelo y el talle. Cada unidad recibe su código y queda en el inventario.</p>
      <div className="mt-5">
        <FormularioIngreso
          modelosIniciales={lista}
          categorias={categorias}
          coeficiente={typeof coeficiente === 'number' ? coeficiente : null}
          formaActiva={formaHabilitada(perfil?.tenant_id)}
          asistenteActivo={asistenteHabilitado(perfil?.tenant_id)}
        />
      </div>
    </section>
  );
}
