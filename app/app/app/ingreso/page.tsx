import { createClient } from '@/lib/supabase/server';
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

  return (
    <section>
      <h1 className="text-3xl font-semibold tracking-tight">Ingreso de mercadería</h1>
      <p className="mt-1 max-w-xl text-sm text-muted">Una foto, el modelo y el talle. Cada unidad recibe su código y queda en el inventario.</p>
      <div className="mt-5">
        <FormularioIngreso modelosIniciales={lista} categorias={categorias} coeficiente={typeof coeficiente === 'number' ? coeficiente : null} />
      </div>
    </section>
  );
}
