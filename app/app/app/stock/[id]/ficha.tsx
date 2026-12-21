'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FotoAmpliable } from '@/components/visor-foto';
import { fechaNumerica, pesos } from '@/lib/inventario/formato';
import { AYUDA_ROTACION, rotacion } from '@/lib/inventario/rotacion';

export interface VarianteFicha {
  id: string;
  talle: string;
  color: string;
  disponibles: number;
  codigos: number[];
}

export interface MovimientoFicha {
  id: string;
  tipo: string;
  motivo: string | null;
  cantidad: number;
  fecha: string;
}

const campo = 'min-h-11 w-full rounded-xl border border-[#E4DEF5] bg-white px-3 text-sm';
const pill = {
  normal: 'bg-[#E7F6EE] text-[#1F7A4D]',
  atencion: 'bg-[#FBF6EA] text-[#8A5A12]',
  prolongada: 'bg-[#FDF2F2] text-[#9F2D2D]',
};

export function FichaPrenda({
  piezaId,
  foto,
  nombre,
  categoria,
  marca,
  descripcion,
  talle,
  color,
  notas,
  codigo,
  precio,
  fecha,
  estado,
  umbral,
  hoy,
  dueno,
  costo,
  llave,
  coeficiente,
  oculto,
  destacado,
  reposicion,
  publicacion,
  variantes,
  movimientos,
}: {
  piezaId: string;
  foto: string | null;
  nombre: string;
  categoria: string;
  marca: string;
  descripcion: string;
  talle: string;
  color: string;
  notas: string;
  codigo: number;
  precio: number;
  fecha: string;
  estado: string;
  umbral: number;
  hoy: string;
  dueno: boolean;
  costo: number | null;
  llave: boolean;
  coeficiente: number | null;
  oculto: boolean;
  destacado: boolean;
  reposicion: string;
  publicacion: string;
  variantes: VarianteFicha[];
  movimientos: MovimientoFicha[];
}) {
  const router = useRouter();
  const giro = rotacion(fecha, umbral, hoy);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [destino, setDestino] = useState(estado === 'merma' ? 'en_stock' : 'merma');

  async function guardar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setGuardando(true);
    setError(null);
    const datos = new FormData(evento.currentTarget);
    const respuesta = await fetch('/api/inventario/editar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        piezaId,
        nombre: datos.get('nombre'),
        categoria: datos.get('categoria'),
        marca: datos.get('marca'),
        descripcion: datos.get('descripcion'),
        talle: datos.get('talle'),
        color: datos.get('color'),
        notas: datos.get('notas'),
        costo: dueno ? datos.get('costo') : null,
        llave: dueno ? datos.get('llave') === 'on' : false,
        coeficiente: dueno ? datos.get('coeficiente') : null,
        oculto: dueno ? datos.get('oculto') === 'on' : oculto,
        destacado: dueno ? datos.get('destacado') === 'on' : destacado,
        reposicion: dueno ? datos.get('reposicion') : reposicion,
        publicacion: dueno ? datos.get('publicacion') : publicacion,
      }),
    });
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string } | null;
    setGuardando(false);
    if (!respuesta.ok) {
      setError(cuerpo?.error ?? 'No se pudo guardar la ficha.');
      return;
    }
    setAviso('Ficha guardada.');
    router.refresh();
  }

  async function ajustar(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    const respuesta = await fetch('/api/inventario/ajuste', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ piezaId, estado: destino, motivo, clave: crypto.randomUUID() }),
    });
    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string } | null;
    if (!respuesta.ok) {
      setError(cuerpo?.error ?? 'No se pudo registrar el ajuste.');
      return;
    }
    setMotivo('');
    setAviso('Ajuste registrado.');
    router.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(16rem,24rem)_minmax(0,1fr)]">
      <div>
        <div className="relative h-64 overflow-hidden rounded-3xl bg-[#F3F0FA] sm:h-80">
          {foto ? (
            <FotoAmpliable src={foto} amplia={foto} alt={nombre} className="absolute inset-0 h-full w-full object-contain" marcoClassName="absolute inset-0" />
          ) : (
            <p className="absolute inset-0 grid place-items-center text-sm text-muted" role="img" aria-label={`Sin foto de ${nombre}`}>Sin foto</p>
          )}
        </div>
        <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-sm font-medium ${pill[giro.nivel]}`}>
          <span translate="no">{giro.texto} · {giro.dias} días</span>
        </p>
        <p className="mt-2 text-sm text-muted">{AYUDA_ROTACION}</p>
      </div>

      <div className="space-y-4">
        <div>
          <p className="text-sm text-muted">#{codigo} · Ingreso {fechaNumerica(fecha)}</p>
          <p className="mt-1 text-lg font-semibold">{pesos(precio)}</p>
          <p className="text-sm text-[#1F7A4D]">{estado === 'en_stock' ? 'Disponible' : estado === 'merma' ? 'Merma' : estado}</p>
        </div>

        <form onSubmit={guardar} className="space-y-3 rounded-3xl border border-[#E7E2F5] bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Nombre<input className={`${campo} mt-1 notranslate`} name="nombre" defaultValue={nombre} translate="no" /></label>
            <label className="text-sm">Categoría<input className={`${campo} mt-1 notranslate`} name="categoria" defaultValue={categoria} translate="no" /></label>
            <label className="text-sm">Marca<input className={`${campo} mt-1 notranslate`} name="marca" defaultValue={marca} translate="no" /></label>
            <label className="text-sm">Descripción<input className={`${campo} mt-1`} name="descripcion" defaultValue={descripcion} /></label>
            <label className="text-sm">Talle de esta unidad<input className={`${campo} mt-1`} name="talle" defaultValue={talle} /></label>
            <label className="text-sm">Color de esta unidad<input className={`${campo} mt-1`} name="color" defaultValue={color} /></label>
          </div>
          <label className="block text-sm">Notas<input className={`${campo} mt-1`} name="notas" defaultValue={notas} /></label>

          {dueno && (
            <div className="grid gap-3 border-t border-[#F0ECF7] pt-3 sm:grid-cols-2">
              <label className="text-sm">Costo<input className={`${campo} mt-1`} name="costo" defaultValue={costo ?? ''} inputMode="decimal" /></label>
              <label className="text-sm">Coeficiente particular<input className={`${campo} mt-1`} name="coeficiente" defaultValue={coeficiente ?? ''} inputMode="decimal" /></label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="llave" defaultChecked={llave} /> Usar coeficiente particular</label>
              <label className="text-sm">
                Preparación de vidriera
                <select className={`${campo} mt-1`} name="publicacion" defaultValue={publicacion}>
                  <option value="borrador">Borrador, sin publicar</option>
                  <option value="listo">Lista para la vidriera</option>
                  <option value="oculto">Oculta</option>
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="oculto" defaultChecked={oculto} /> Ocultar sin eliminar</label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="destacado" defaultChecked={destacado} /> Destacada para la vidriera</label>
              <label className="text-sm sm:col-span-2">Reposición prevista<input className={`${campo} mt-1`} type="date" name="reposicion" defaultValue={reposicion} /></label>
              <p className="text-xs text-muted sm:col-span-2">Se muestra en la vidriera cuando está lista y no está oculta. Cada fotografía usa su propia autorización. No se envían avisos.</p>
            </div>
          )}

          <button className="min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-medium text-white disabled:opacity-60" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar ficha'}
          </button>
        </form>

        <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
          <h2 className="font-semibold">Variantes del modelo</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {variantes.map((variante) => (
              <li key={variante.id} className="flex flex-wrap justify-between gap-2">
                <span className="capitalize">{[variante.color, variante.talle].filter(Boolean).join(' · ') || 'Sin talle ni color'}</span>
                <span className="text-muted">{variante.disponibles} en stock · {variante.codigos.map((item) => `#${item}`).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
          <h2 className="font-semibold">Movimientos</h2>
          {movimientos.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Todavía no hay movimientos de esta unidad.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {movimientos.map((movimiento) => (
                <li key={movimiento.id} className="flex flex-wrap justify-between gap-2">
                  <span>{movimiento.tipo === 'ingreso' ? 'Ingreso' : 'Ajuste'}{movimiento.motivo ? ` · ${movimiento.motivo}` : ''}</span>
                  <span className="text-muted">{fechaNumerica(movimiento.fecha)} · {movimiento.cantidad > 0 ? `+${movimiento.cantidad}` : movimiento.cantidad}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {estado === 'en_stock' || estado === 'merma' ? (
          <form onSubmit={ajustar} className="rounded-3xl border border-[#E7E2F5] bg-white p-4">
            <h2 className="font-semibold">Ajuste de stock</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto]">
              <select className={campo} value={destino} onChange={(evento) => setDestino(evento.target.value)} aria-label="Estado del ajuste">
                {estado !== 'merma' && <option value="merma">Pasar a merma</option>}
                {estado !== 'en_stock' && <option value="en_stock">Volver a stock</option>}
              </select>
              <input className={campo} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} placeholder="Motivo del ajuste" aria-label="Motivo del ajuste" />
              <button className="min-h-11 rounded-full border border-[#E4DEF5] px-4 text-sm">Registrar ajuste</button>
            </div>
          </form>
        ) : null}

        {error && <p className="text-sm text-danger">{error}</p>}
        {aviso && <p className="text-sm">{aviso}</p>}
        <Link href="/app/stock" className="inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">
          Volver al inventario
        </Link>
      </div>
    </div>
  );
}
