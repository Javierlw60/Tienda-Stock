'use client';

import { useEffect, useRef, useState } from 'react';

export type SugerenciaVista = {
  id: string;
  variante: string | null;
  nombre: string;
  categoria: string;
  subcategoria: string;
  categoriaLocal: string | null;
};

type Estado = 'inactivo' | 'identificando' | 'listo' | 'ocupado' | 'ausente' | 'invalida' | 'agotado';

async function copiaReducida(archivo: File) {
  const bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  const lado = Math.max(bitmap.width, bitmap.height);
  const escala = lado > 1400 ? 1400 / lado : 1;
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(bitmap.width * escala));
  lienzo.height = Math.max(1, Math.round(bitmap.height * escala));
  const contexto = lienzo.getContext('2d');
  if (!contexto) {
    bitmap.close();
    throw new Error('lienzo');
  }
  contexto.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/jpeg', 0.9));
  if (!blob) throw new Error('copia');
  return blob;
}

export function AsistenteIngreso({
  foto,
  activo,
  nombre,
  categoria,
  onAceptar,
}: {
  foto: File | null;
  activo: boolean;
  nombre: string;
  categoria: string;
  onAceptar: (sugerencia: SugerenciaVista) => void;
}) {
  const [estado, setEstado] = useState<Estado>('inactivo');
  const [sugerencias, setSugerencias] = useState<SugerenciaVista[]>([]);
  const [omitido, setOmitido] = useState(false);
  const generacion = useRef(0);

  async function reconocer(archivo: File, turno: number) {
    setEstado('identificando');
    setSugerencias([]);
    setOmitido(false);
    const fotoId = crypto.randomUUID();
    const inicio = performance.now();
    const corte = new AbortController();
    const plazo = window.setTimeout(() => corte.abort(), 1500);
    try {
      const copia = await copiaReducida(archivo);
      if (generacion.current !== turno) return;
      const respuesta = await fetch('/api/asistente/sugerir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Foto-Id': fotoId },
        body: copia,
        signal: corte.signal,
        cache: 'no-store',
      });
      const cuerpo = (await respuesta.json().catch(() => null)) as {
        estado?: string;
        fotoId?: string;
        sugerencias?: SugerenciaVista[];
      } | null;
      if (generacion.current !== turno) return;
      if (performance.now() - inicio > 1500 || corte.signal.aborted) {
        setEstado('agotado');
        return;
      }
      if (!cuerpo || cuerpo.fotoId !== fotoId) {
        setEstado('ausente');
        return;
      }
      if (cuerpo.estado === 'ok') {
        setSugerencias((cuerpo.sugerencias ?? []).slice(0, 3));
        setEstado('listo');
        return;
      }
      if (cuerpo.estado === 'ocupado') setEstado('ocupado');
      else if (cuerpo.estado === 'foto_invalida') setEstado('invalida');
      else if (cuerpo.estado === 'tiempo_agotado') setEstado('agotado');
      else setEstado('ausente');
    } catch {
      if (generacion.current !== turno) return;
      setEstado(corte.signal.aborted || performance.now() - inicio > 1500 ? 'agotado' : 'ausente');
    } finally {
      window.clearTimeout(plazo);
    }
  }

  useEffect(() => {
    if (!activo) return;
    void fetch('/api/asistente/estado', { cache: 'no-store' }).catch(() => undefined);
  }, [activo]);

  useEffect(() => {
    generacion.current += 1;
    const turno = generacion.current;
    setSugerencias([]);
    setOmitido(false);
    if (!activo || !foto) {
      setEstado('inactivo');
      return;
    }
    void reconocer(foto, turno);
    return () => {
      generacion.current += 1;
    };
  }, [foto, activo]);

  if (!activo || !foto || estado === 'inactivo') return null;

  const textos: Record<Estado, string> = {
    inactivo: '',
    identificando: 'Identificando la prenda…',
    listo: 'Sugerencias disponibles. Podés aceptarlas, cambiarlas o seguir a mano.',
    ocupado: 'El asistente está ocupado. El ingreso manual sigue disponible.',
    ausente: 'El asistente no está disponible. El ingreso manual sigue disponible.',
    invalida: 'No se pudo leer esa foto para sugerir un nombre. El ingreso manual sigue disponible.',
    agotado: 'Se agotó el tiempo de la sugerencia. El ingreso manual sigue disponible.',
  };

  return (
    <section className="mt-3 rounded-2xl bg-[#F6F3FC] px-3 py-3" aria-live="polite">
      <p className="text-sm font-medium text-[#32275F]">Asistente experimental</p>
      <p className="mt-1 text-sm text-muted">{textos[estado]}</p>
      {estado === 'listo' && !omitido && (
        <div className="mt-2 grid gap-2">
          {sugerencias.map((item) => (
            <div key={`${item.id}-${item.variante ?? 'base'}`} className="rounded-xl bg-white px-3 py-2">
              <p className="text-sm font-medium">{item.nombre}</p>
              <p className="text-sm text-muted">
                {item.categoria} · {item.subcategoria}
                {item.categoriaLocal ? ` · En este comercio: ${item.categoriaLocal}` : ' · Sin categoría igual en este comercio'}
              </p>
              <button
                type="button"
                className="mt-2 inline-flex min-h-11 items-center rounded-full bg-[#32275F] px-4 text-sm font-medium text-white"
                onClick={() => onAceptar(item)}
              >
                Usar esta sugerencia
              </button>
            </div>
          ))}
          <button type="button" className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E4DEF5] bg-white px-4 text-sm" onClick={() => setOmitido(true)}>
            Omitir sugerencias
          </button>
        </div>
      )}
      {(estado === 'ocupado' || estado === 'ausente' || estado === 'agotado') && (
        <button
          type="button"
          className="mt-2 inline-flex min-h-11 items-center rounded-full border border-[#E4DEF5] bg-white px-4 text-sm"
          onClick={() => {
            if (!foto) return;
            generacion.current += 1;
            void reconocer(foto, generacion.current);
          }}
        >
          Reintentar
        </button>
      )}
      {(nombre.trim() || categoria.trim()) && estado === 'listo' && !omitido && (
        <p className="mt-2 text-sm text-muted">Lo que ya escribiste no se reemplaza.</p>
      )}
    </section>
  );
}
