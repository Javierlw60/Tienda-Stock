import { OPCIONES_ORDEN, type OrdenLista } from '@/lib/listas/orden';

export function SelectorOrden({
  valor,
  onChange,
}: {
  valor: OrdenLista;
  onChange: (valor: OrdenLista) => void;
}) {
  return (
    <label className="min-w-[11rem]">
      <span className="sr-only">Ordenar</span>
      <select
        aria-label="Ordenar"
        value={valor}
        onChange={(evento) => onChange(evento.target.value as OrdenLista)}
        className="min-h-11 w-full rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm"
      >
        {OPCIONES_ORDEN.map((opcion) => (
          <option key={opcion.id} value={opcion.id}>{opcion.etiqueta}</option>
        ))}
      </select>
    </label>
  );
}
