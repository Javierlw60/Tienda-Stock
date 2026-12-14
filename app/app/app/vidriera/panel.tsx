'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  cambiarDestacado,
  cambiarPublicacion,
  guardarReposicion,
  guardarVidriera,
  moverModelo,
} from '@/lib/vidriera/acciones';
import { slugValido } from '@/lib/vidriera/texto';

export type AjusteVidriera = {
  activa: boolean;
  nombre: string;
  slug: string;
  descripcion: string;
  contacto: string;
  whatsapp: string;
  horarios: string;
  mostrarPrecio: boolean;
  mostrarCantidad: boolean;
  sinStock: 'mostrar' | 'ocultar';
  logo: boolean;
  clave: string;
};

export type ModeloVidriera = {
  id: string;
  nombre: string;
  categoria: string;
  publicado: boolean;
  destacado: boolean;
  orden: number;
  reposicion: string | null;
  disponibles: number;
  variantes: string;
  foto: string | null;
};

const campo = 'mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3';

export function PanelVidriera({ ajuste, modelos }: { ajuste: AjusteVidriera; modelos: ModeloVidriera[] }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [slug, setSlug] = useState(ajuste.slug);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<'todos' | 'publicados' | 'ocultos'>('todos');
  const [copiado, setCopiado] = useState(false);
  const [origen, setOrigen] = useState('');
  useEffect(() => setOrigen(window.location.origin), []);
  const enlace = slugValido(slug) && origen ? `${origen}/tienda/${slug}` : '';
  const visibles = modelos.filter((modelo) => {
    const texto = `${modelo.nombre} ${modelo.categoria}`.toLowerCase();
    if (busqueda && !texto.includes(busqueda.trim().toLowerCase())) return false;
    if (filtro === 'publicados') return modelo.publicado;
    if (filtro === 'ocultos') return !modelo.publicado;
    return true;
  });

  async function guardar(formulario: FormData) {
    const resultado = await guardarVidriera(formulario);
    setAviso(resultado.error ?? resultado.ok ?? null);
  }

  async function copiar() {
    if (!enlace) return;
    await navigator.clipboard.writeText(enlace);
    setCopiado(true);
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vidriera digital</h1>
        <p className="mt-1 text-sm text-muted">Elegí qué productos del inventario ven tus clientes. No hace falta cargarlos de nuevo.</p>
      </div>

      <form key={ajuste.clave} action={guardar} className="rounded-3xl bg-surface p-4 shadow-sm sm:p-6">
        {aviso ? <p className="mb-4 rounded-xl bg-[#F3F1FA] px-4 py-3 text-sm">{aviso}</p> : null}
        <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="activa" value="si" defaultChecked={ajuste.activa} className="h-5 w-5" />
          Vidriera activa
        </label>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            Nombre comercial
            <input name="nombre" required defaultValue={ajuste.nombre} maxLength={80} className={campo} />
          </label>
          <label className="text-sm">
            Enlace público
            <input name="slug" required value={slug} onChange={(evento) => setSlug(evento.target.value.toLowerCase())} maxLength={40} className={campo} />
          </label>
          <label className="text-sm sm:col-span-2">
            Descripción
            <textarea name="descripcion" defaultValue={ajuste.descripcion} maxLength={500} rows={3} className={campo} />
          </label>
          <label className="text-sm">
            Contacto
            <input name="contacto" defaultValue={ajuste.contacto} maxLength={160} className={campo} />
          </label>
          <label className="text-sm">
            WhatsApp comercial
            <input name="whatsapp" defaultValue={ajuste.whatsapp} inputMode="numeric" placeholder="54911..." className={campo} />
          </label>
          <label className="text-sm sm:col-span-2">
            Horarios
            <input name="horarios" defaultValue={ajuste.horarios} maxLength={200} className={campo} />
          </label>
          <label className="text-sm sm:col-span-2">
            Logotipo
            <input name="logo" type="file" accept="image/*" className={`${campo} py-2`} />
            {ajuste.logo && slugValido(ajuste.slug) ? <img src={`/tienda/${ajuste.slug}/logo`} alt="Logotipo actual" className="mt-3 h-16 w-16 rounded-2xl object-cover" /> : null}
          </label>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Check nombre="mostrar_precio" etiqueta="Mostrar precios" activo={ajuste.mostrarPrecio} />
          <Check nombre="mostrar_cantidad" etiqueta="Mostrar cantidades" activo={ajuste.mostrarCantidad} />
          <label className="text-sm">
            Sin stock
            <select name="sin_stock" defaultValue={ajuste.sinStock} className={campo}>
              <option value="mostrar">Mostrar como agotado</option>
              <option value="ocultar">Ocultar el producto</option>
            </select>
          </label>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button type="submit" className="min-h-12 rounded-xl bg-ink px-5 font-semibold text-white">Guardar vidriera</button>
          {slugValido(slug) ? (
            <a href={`/tienda/${slug}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line px-5 text-sm font-semibold">
              Vista previa
            </a>
          ) : null}
          <button type="button" onClick={copiar} disabled={!enlace} className="min-h-12 rounded-xl border border-line px-5 text-sm font-semibold disabled:opacity-40">
            {copiado ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        </div>
        {enlace ? <p className="mt-3 break-all text-sm text-muted">{enlace}</p> : null}
        <p className="mt-4 text-xs leading-5 text-muted">
          El botón de WhatsApp abre el chat del cliente con el producto elegido. La API de WhatsApp Business, los avisos automáticos, las plantillas de Meta y las alertas de reposición quedan para una etapa posterior.
        </p>
      </form>

      <section className="rounded-3xl bg-surface p-4 shadow-sm sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <input value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar producto" className={campo} />
          <select value={filtro} onChange={(evento) => setFiltro(evento.target.value as typeof filtro)} className={campo}>
            <option value="todos">Publicados y ocultos</option>
            <option value="publicados">Publicados</option>
            <option value="ocultos">Ocultos</option>
          </select>
        </div>
        <div className="mt-4 flex flex-col gap-3">
          {visibles.length === 0 ? <p className="py-6 text-sm text-muted">No hay productos para ese filtro.</p> : null}
          {visibles.map((modelo) => (
            <article key={modelo.id} className="flex flex-col gap-3 rounded-2xl border border-line p-3 sm:flex-row">
              {modelo.foto ? (
                <img src={modelo.foto} alt="" className="h-20 w-20 rounded-xl object-cover" />
              ) : (
                <span className="grid h-20 w-20 place-items-center rounded-xl bg-[#F3F1FA] text-xs text-muted">Sin foto</span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{modelo.nombre}</h2>
                <p className="text-sm text-muted">{modelo.categoria}{modelo.variantes ? ` · ${modelo.variantes}` : ''}</p>
                <p className="mt-1 text-sm">{modelo.disponibles === 1 ? 'Última unidad en stock' : `${modelo.disponibles} en stock`}</p>
                <form action={guardarReposicion} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={modelo.id} />
                  <label className="text-xs text-muted">
                    Reposición
                    <input type="date" name="reposicion" defaultValue={modelo.reposicion ?? ''} className="ml-2 min-h-11 rounded-xl border border-line px-3" />
                  </label>
                  <button type="submit" className="min-h-11 rounded-xl border border-line px-3 text-sm">Guardar fecha</button>
                </form>
              </div>
              <div className="flex flex-wrap gap-2 sm:w-44 sm:flex-col">
                <Accion accion={cambiarPublicacion} campos={{ id: modelo.id, publicado: modelo.publicado ? 'no' : 'si' }}>
                  {modelo.publicado ? 'Ocultar' : 'Publicar'}
                </Accion>
                <Accion accion={cambiarDestacado} campos={{ id: modelo.id, destacado: modelo.destacado ? 'no' : 'si' }}>
                  {modelo.destacado ? 'Quitar destacado' : 'Destacar'}
                </Accion>
                <Accion accion={moverModelo} campos={{ id: modelo.id, direccion: 'subir' }}>Subir</Accion>
                <Accion accion={moverModelo} campos={{ id: modelo.id, direccion: 'bajar' }}>Bajar</Accion>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function Check({ nombre, etiqueta, activo }: { nombre: string; etiqueta: string; activo: boolean }) {
  return (
    <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 text-sm">
      <input type="checkbox" name={nombre} value="si" defaultChecked={activo} className="h-5 w-5" />
      {etiqueta}
    </label>
  );
}

function Accion({ accion, campos, children }: { accion: (formulario: FormData) => Promise<void>; campos: Record<string, string>; children: ReactNode }) {
  return (
    <form action={accion}>
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      <button type="submit" className="min-h-11 w-full rounded-xl border border-line px-3 text-sm font-medium">{children}</button>
    </form>
  );
}
