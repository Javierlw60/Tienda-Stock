export function ModuloPendiente({
  titulo,
  detalle,
}: {
  titulo: string;
  detalle: string;
}) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
        <p className="text-lg font-medium">Módulo en construcción</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{detalle}</p>
      </div>
    </section>
  );
}
