export function ModuloPendiente({
  titulo,
  detalle,
}: {
  titulo: string;
  detalle: string;
}) {
  return (
    <section>
      <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
      <div className="mt-8 rounded-3xl border border-dashed border-[#D5D1E8] bg-surface px-6 py-16 text-center shadow-[0_8px_24px_rgba(36,28,84,0.04)]">
        <p className="text-lg font-semibold">Módulo en construcción</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{detalle}</p>
      </div>
    </section>
  );
}
