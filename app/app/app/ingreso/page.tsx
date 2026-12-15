import { createClient } from '@/lib/supabase/server';
import { formaHabilitada } from '@/lib/forma/acceso';
import { FormularioIngreso, type ModeloIngreso } from './formulario';

export default async function Pagina() {
  const supabase = await createClient();
  const { data: modelos } = await supabase
    .from('modelos')
    .select('id, nombre, categoria, marca, descripcion, variantes(talle, color)')
    .order('nombre');
  const { data: coeficiente } = await supabase.rpc('coeficiente_visible');
  const lista = (modelos ?? []) as ModeloIngreso[];
  const categorias = [...new Set(lista.map((modelo) => modelo.categoria).filter(Boolean))];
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
        />
      </div>
    </section>
  );
}
