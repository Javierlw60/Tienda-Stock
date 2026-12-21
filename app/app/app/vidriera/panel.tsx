'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  cambiarDestacado,
  cambiarPublicacion,
  guardarReposicion,
  guardarVidriera,
  moverModelo,
  type VidrieraGuardada,
} from '@/lib/vidriera/acciones';
import { leerBorrador, limpiarBorrador, guardarVistaPrevia, type BorradorVidriera, CLAVE_BORRADOR, CLAVE_VUELTA } from '@/lib/vidriera/borrador';
import { etiquetaReposicion, slugValido } from '@/lib/vidriera/texto';
import { presentarWhatsapp } from '@/lib/vidriera/telefono';
import { TelefonoComercial } from './telefono';

let borradorDeEstaCarga: BorradorVidriera | null | undefined;
let recargoConsumido = false;

export type AjusteVidriera = {
  activa: boolean;
  nombre: string;
  slug: string;
  descripcion: string;
  contacto: string;
  whatsapp: string;
  pais: string | null;
  horarios: string;
  mostrarPrecio: boolean;
  mostrarCantidad: boolean;
  sinStock: 'mostrar' | 'ocultar';
  ocultarSinFoto: boolean;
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
  conFoto: boolean;
};

const campo = 'mt-1 min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2';

export function PanelVidriera({ ajuste, modelos }: { ajuste: AjusteVidriera; modelos: ModeloVidriera[] }) {
  const [slug, setSlug] = useState(ajuste.slug);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState<'todos' | 'publicados' | 'ocultos'>('todos');
  const [categoria, setCategoria] = useState('');
  const [foto, setFoto] = useState<'todas' | 'con' | 'sin'>('todas');
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [previaLogo, setPreviaLogo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [origen, setOrigen] = useState('');
  const [borrador, setBorrador] = useState<BorradorVidriera | null>(null);
  const [persistido, setPersistido] = useState<VidrieraGuardada | null>(null);
  const [sucio, setSucio] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const envio = useRef(false);
  const [aviso, setAvisoEstado] = useState<{ tipo: 'ok' | 'error'; texto: string; paisDetectado?: string } | null>(null);
  useEffect(() => setOrigen(window.location.origin), []);
  useLayoutEffect(() => {
    const navegacion = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const recargoEstaPagina = !recargoConsumido && navegacion?.type === 'reload' && navegacion.name.includes('/app/vidriera');
    recargoConsumido = true;
    if (recargoEstaPagina) {
      limpiarBorrador();
      sessionStorage.removeItem(CLAVE_VUELTA);
      borradorDeEstaCarga = null;
      return () => {
        const token = borradorDeEstaCarga;
        setTimeout(() => {
          if (borradorDeEstaCarga === token) borradorDeEstaCarga = undefined;
        }, 0);
      };
    }
    if (borradorDeEstaCarga === undefined && sessionStorage.getItem(CLAVE_VUELTA) === '1') {
      borradorDeEstaCarga = leerBorrador();
      sessionStorage.removeItem(CLAVE_VUELTA);
      sessionStorage.removeItem(CLAVE_BORRADOR);
    } else if (borradorDeEstaCarga === undefined) {
      borradorDeEstaCarga = null;
    }
    if (borradorDeEstaCarga) {
      setBorrador(borradorDeEstaCarga);
      if (borradorDeEstaCarga.slug) setSlug(borradorDeEstaCarga.slug);
    }
    return () => {
      const token = borradorDeEstaCarga;
      setTimeout(() => {
        if (borradorDeEstaCarga === token) borradorDeEstaCarga = undefined;
      }, 0);
    };
  }, []);
  useEffect(() => () => {
    if (previaLogo) URL.revokeObjectURL(previaLogo);
  }, [previaLogo]);
  const enlace = slugValido(slug) && origen ? `${origen}/tienda/${slug}` : '';
  const categorias = [...new Set(modelos.map((modelo) => modelo.categoria))].sort((a, b) => a.localeCompare(b, 'es'));
  const visibles = modelos.filter((modelo) => {
    const texto = `${modelo.nombre} ${modelo.categoria}`.toLowerCase();
    if (busqueda && !texto.includes(busqueda.trim().toLowerCase())) return false;
    if (categoria && modelo.categoria !== categoria) return false;
    if (estado === 'publicados' && !modelo.publicado) return false;
    if (estado === 'ocultos' && modelo.publicado) return false;
    if (foto === 'con' && !modelo.conFoto) return false;
    if (foto === 'sin' && modelo.conFoto) return false;
    return true;
  });
  const todosVisibles = visibles.length > 0 && visibles.every((modelo) => elegidos.includes(modelo.id));

  const base = persistido ?? ajuste;
  const valores = borrador ?? base;
  const telefono = borrador
    ? {
        visible: borrador.whatsapp,
        pais: borrador.pais,
        elegido: borrador.paisElegido,
        aviso: borrador.paisElegido ? null : 'Confirmá el país de este número. Se conserva como está hasta que lo guardes.',
      }
    : presentarWhatsapp(base.whatsapp, base.pais);
  const claveVista = useRef(base.clave);
  if (!sucio) claveVista.current = borrador ? 'borrador' : base.clave;

  async function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (envio.current) return;
    envio.current = true;
    setGuardando(true);
    setAvisoEstado(null);
    try {
      const resultado = await guardarVidriera(new FormData(evento.currentTarget));
      if (resultado.error || !resultado.guardado) {
        setAvisoEstado({
          tipo: 'error',
          texto: resultado.error ?? 'No se pudo guardar la vidriera. Los datos del formulario se conservan.',
          paisDetectado: resultado.paisDetectado,
        });
        return;
      }
      limpiarBorrador();
      borradorDeEstaCarga = null;
      setBorrador(null);
      setPersistido(resultado.guardado);
      setSlug(resultado.guardado.slug);
      setSucio(false);
      setPreviaLogo(null);
      setAvisoEstado({ tipo: 'ok', texto: 'Cambios guardados correctamente.' });
    } catch {
      setAvisoEstado({ tipo: 'error', texto: 'No se pudo guardar la vidriera. Los datos del formulario se conservan.' });
    } finally {
      envio.current = false;
      setGuardando(false);
    }
  }

  async function copiar() {
    if (!enlace) return;
    await navigator.clipboard.writeText(enlace);
    setCopiado(true);
  }

  function alternar(id: string) {
    setElegidos((actual) => (actual.includes(id) ? actual.filter((item) => item !== id) : [...actual, id]));
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vidriera digital</h1>
        <p className="mt-1 text-sm text-muted">Elegí qué productos del inventario ven tus clientes. Un producto nuevo no se publica solo.</p>
      </div>

      <form key={claveVista.current} onSubmit={guardar} onInput={() => setSucio(true)} className="rounded-3xl bg-surface p-4 shadow-sm sm:p-6">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="activa" value="si" defaultChecked={valores.activa} className="h-5 w-5" />
          Vidriera activa
        </label>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            Nombre comercial
            <input name="nombre" required defaultValue={valores.nombre} maxLength={80} translate="no" className={`${campo} notranslate`} />
          </label>
          <label className="text-sm">
            Enlace público
            <input name="slug" required value={slug} onChange={(evento) => setSlug(evento.target.value.toLowerCase())} maxLength={40} className={campo} />
          </label>
          <label className="text-sm sm:col-span-2">
            Descripción
            <textarea name="descripcion" defaultValue={valores.descripcion} maxLength={500} rows={3} className={campo} />
          </label>
          <div className="grid gap-4 sm:col-span-2 lg:grid-cols-3">
            <label className="text-sm">
              Contacto
              <input name="contacto" defaultValue={valores.contacto} maxLength={160} translate="no" className={`${campo} notranslate`} />
            </label>
            <TelefonoComercial
              paisInicial={telefono.pais}
              numeroInicial={telefono.visible}
              elegidoInicial={telefono.elegido}
              aviso={telefono.aviso}
              paisSugerido={aviso?.paisDetectado ?? null}
              onEditar={() => setSucio(true)}
            />
          </div>
          <label className="text-sm sm:col-span-2">
            Horarios
            <input name="horarios" defaultValue={valores.horarios} maxLength={200} className={campo} />
          </label>
          <div className="text-sm sm:col-span-2">
            <label>
              Logotipo
              <input
                name="logo"
                type="file"
                accept="image/*"
                className={`${campo} py-2`}
                onChange={(evento) => {
                  const archivo = evento.target.files?.[0];
                  setPreviaLogo((anterior) => {
                    if (anterior) URL.revokeObjectURL(anterior);
                    return archivo ? URL.createObjectURL(archivo) : null;
                  });
                }}
              />
            </label>
            {previaLogo || (ajuste.logo && slugValido(ajuste.slug)) ? (
              <img
                src={previaLogo ?? `/tienda/${ajuste.slug}/logo`}
                alt="Vista previa del logotipo"
                className="mt-3 h-20 w-20 rounded-2xl bg-[#F3F1FA] object-contain"
              />
            ) : null}
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Check nombre="mostrar_precio" etiqueta="Mostrar precios" activo={valores.mostrarPrecio} />
          <Check nombre="mostrar_cantidad" etiqueta="Mostrar cantidades" activo={valores.mostrarCantidad} />
          <Check nombre="ocultar_sin_foto" etiqueta="Ocultar productos sin foto" activo={valores.ocultarSinFoto} />
          <label className="text-sm">
            Sin stock
            <select name="sin_stock" defaultValue={valores.sinStock} className={campo}>
              <option value="mostrar">Mostrar como agotado</option>
              <option value="ocultar">Ocultar el producto</option>
            </select>
          </label>
        </div>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button type="submit" disabled={guardando} aria-busy={guardando} className="min-h-11 rounded-xl bg-ink px-5 font-semibold text-white disabled:opacity-60">
            {guardando ? 'Guardando…' : 'Guardar vidriera'}
          </button>
          {slugValido(slug) ? (
            <Link
              href={`/tienda/${slug}`}
              onClick={(evento) => {
                const formulario = evento.currentTarget.closest('form');
                if (formulario) guardarVistaPrevia(formulario);
                borradorDeEstaCarga = undefined;
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-5 text-sm font-semibold"
            >
              Vista previa
            </Link>
          ) : null}
          <button type="button" onClick={copiar} disabled={!enlace} className="min-h-11 rounded-xl border border-line px-5 text-sm font-semibold disabled:opacity-40">
            {copiado ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        </div>
        <p role="status" aria-live="polite" className={`mt-3 text-sm ${aviso?.tipo === 'error' ? 'text-[#9F2D2D]' : 'text-[#1F7A4D]'}`}>
          {aviso?.texto ?? ''}
        </p>
        {enlace ? <p className="mt-3 break-all text-sm text-muted">{enlace}</p> : null}
        <p className="mt-4 text-xs leading-5 text-muted">
          El botón abre el chat del cliente. Un formato válido no confirma que el número tenga WhatsApp.
        </p>
      </form>

      <section className="rounded-3xl bg-surface p-4 shadow-sm sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar producto" className={campo} aria-label="Buscar producto" />
          <select value={categoria} onChange={(evento) => setCategoria(evento.target.value)} className={campo} aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {categorias.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={estado} onChange={(evento) => setEstado(evento.target.value as typeof estado)} className={campo} aria-label="Estado de publicación">
            <option value="todos">Publicados y ocultos</option>
            <option value="publicados">Publicados</option>
            <option value="ocultos">Ocultos</option>
          </select>
          <select value={foto} onChange={(evento) => setFoto(evento.target.value as typeof foto)} className={campo} aria-label="Fotografía">
            <option value="todas">Con foto y sin foto</option>
            <option value="con">Con fotografía</option>
            <option value="sin">Sin fotografía</option>
          </select>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={todosVisibles}
              onChange={() => setElegidos(todosVisibles ? [] : visibles.map((modelo) => modelo.id))}
            />
            Elegir visibles
          </label>
          {elegidos.length > 0 ? (
            <>
              <form action={cambiarPublicacion}>
                <input type="hidden" name="publicado" value="si" />
                {elegidos.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
                <button type="submit" className="min-h-11 rounded-xl bg-ink px-4 text-sm font-semibold text-white">Publicar {elegidos.length}</button>
              </form>
              <form action={cambiarPublicacion}>
                <input type="hidden" name="publicado" value="no" />
                {elegidos.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
                <button type="submit" className="min-h-11 rounded-xl border border-line px-4 text-sm font-semibold">Ocultar {elegidos.length}</button>
              </form>
              <button type="button" onClick={() => setElegidos([])} className="min-h-11 px-2 text-sm text-muted">Limpiar</button>
            </>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {visibles.length === 0 ? <p className="py-6 text-sm text-muted">No hay productos para ese filtro.</p> : null}
          {visibles.map((modelo) => (
            <article key={modelo.id} className="grid grid-cols-[auto_4.5rem_minmax(0,1fr)] gap-3 rounded-2xl border border-line p-3 lg:grid-cols-[auto_4.5rem_minmax(0,1fr)_auto]">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={elegidos.includes(modelo.id)} onChange={() => alternar(modelo.id)} aria-label={`Elegir ${modelo.nombre}`} />
              {modelo.foto ? (
                <img src={modelo.foto} alt="" className="h-[4.5rem] w-[4.5rem] rounded-xl bg-[#F3F1FA] object-contain" />
              ) : (
                <span className="grid h-[4.5rem] w-[4.5rem] place-items-center rounded-xl bg-[#F3F1FA] text-xs text-muted">Sin foto</span>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold" translate="no">{modelo.nombre}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${modelo.publicado ? 'bg-[#E5F6EC] text-[#146C36]' : 'bg-[#F3F1FA] text-muted'}`}>
                    {modelo.publicado ? 'Publicado' : 'Oculto'}
                  </span>
                  {modelo.destacado ? <span className="rounded-full bg-[#E7E2FF] px-2 py-0.5 text-xs font-medium text-[#32275F]">Destacado</span> : null}
                </div>
                <p className="text-sm text-muted"><span translate="no">{modelo.categoria}</span>{modelo.variantes ? <span translate="no">{` · ${modelo.variantes}`}</span> : ''}</p>
                <p className="mt-1 text-sm">{modelo.disponibles === 1 ? 'Última unidad en stock' : `${modelo.disponibles} en stock`}</p>
                {modelo.reposicion ? <p className="mt-1 text-sm text-muted">{etiquetaReposicion(modelo.reposicion)}</p> : null}
                <form action={guardarReposicion} className="mt-2 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="id" value={modelo.id} />
                  <label className="text-xs text-muted">
                    Reposición
                    <input type="date" name="reposicion" defaultValue={modelo.reposicion ?? ''} className="ml-2 min-h-11 rounded-xl border border-line px-3" />
                  </label>
                  <button type="submit" className="min-h-11 rounded-xl border border-line px-3 text-sm">Guardar fecha</button>
                </form>
              </div>
              <div className="col-span-3 flex flex-wrap gap-2 lg:col-span-1 lg:w-56 lg:content-start">
                <Accion accion={cambiarPublicacion} campos={{ id: modelo.id, publicado: modelo.publicado ? 'no' : 'si' }}>
                  {modelo.publicado ? 'Ocultar' : 'Publicar'}
                </Accion>
                <Accion accion={cambiarDestacado} campos={{ id: modelo.id, destacado: modelo.destacado ? 'no' : 'si' }}>
                  {modelo.destacado ? 'Quitar destacado' : 'Destacar'}
                </Accion>
                <div className="flex gap-2">
                  <Accion accion={moverModelo} campos={{ id: modelo.id, direccion: 'subir' }} compacta>Subir</Accion>
                  <Accion accion={moverModelo} campos={{ id: modelo.id, direccion: 'bajar' }} compacta>Bajar</Accion>
                </div>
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
    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 text-sm">
      <input type="checkbox" name={nombre} value="si" defaultChecked={activo} className="h-5 w-5" />
      {etiqueta}
    </label>
  );
}

function Accion({ accion, campos, children, compacta = false }: { accion: (formulario: FormData) => Promise<void>; campos: Record<string, string>; children: ReactNode; compacta?: boolean }) {
  return (
    <form action={accion} className={compacta ? '' : 'min-w-28 flex-1'}>
      {Object.entries(campos).map(([nombre, valor]) => (
        <input key={nombre} type="hidden" name={nombre} value={valor} />
      ))}
      <button type="submit" className="min-h-11 rounded-xl border border-line px-3 text-sm font-medium">{children}</button>
    </form>
  );
}
