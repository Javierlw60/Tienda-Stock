'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { banderaPais, catalogoPaises, nombrePais, prefijoPais } from '@/lib/vidriera/telefono';

const PAISES = catalogoPaises();

function normalizarBusqueda(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function TelefonoComercial({
  paisInicial,
  numeroInicial,
  elegidoInicial,
  aviso,
  paisSugerido,
  onEditar,
}: {
  paisInicial: string;
  numeroInicial: string;
  elegidoInicial: boolean;
  aviso: string | null;
  paisSugerido: string | null;
  onEditar: () => void;
}) {
  const [pais, setPais] = useState(paisInicial);
  const [numero, setNumero] = useState(numeroInicial);
  const [elegido, setElegido] = useState(elegidoInicial);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const caja = useRef<HTMLDivElement>(null);
  const prefijo = elegido && pais ? prefijoPais(pais) : '';
  const filtrados = useMemo(() => {
    const texto = normalizarBusqueda(busqueda);
    if (!texto) return PAISES;
    const digitos = texto.replace(/\D/g, '');
    return PAISES.filter((item) => {
      const nombre = normalizarBusqueda(item.nombre);
      return nombre.includes(texto) || item.codigo.toLowerCase().includes(texto) || (digitos !== '' && item.prefijo.includes(digitos));
    });
  }, [busqueda]);

  useEffect(() => {
    if (!abierto) return;
    function cerrar(evento: MouseEvent) {
      if (!caja.current?.contains(evento.target as Node)) setAbierto(false);
    }
    function tecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAbierto(false);
    }
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  function elegir(codigo: string) {
    setPais(codigo);
    setElegido(true);
    setAbierto(false);
    setBusqueda('');
    onEditar();
  }

  return (
    <>
      <div className="text-sm" ref={caja}>
        <span className="block">País</span>
        <input type="hidden" name="pais" value={elegido ? pais : ''} />
        <input type="hidden" name="pais_elegido" value={elegido ? 'si' : 'no'} />
        <div className="relative">
          <button
            type="button"
            aria-expanded={abierto}
            aria-haspopup="listbox"
            aria-label="País"
            translate="no"
            onClick={() => setAbierto((actual) => !actual)}
            className="mt-1 flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-left"
          >
            {elegido && pais ? (
              <>
                <span aria-hidden="true">{banderaPais(pais)}</span>
                <span className="min-w-0 truncate">{nombrePais(pais)}</span>
                <span className="ml-auto shrink-0 text-muted">{prefijoPais(pais)}</span>
              </>
            ) : (
              <span className="text-muted">Elegí un país</span>
            )}
          </button>
          {abierto ? (
            <div className="absolute z-20 mt-1 w-full min-w-0 rounded-xl border border-line bg-white p-2 shadow-lg">
              <input
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Buscar país o prefijo"
                aria-label="Buscar país o prefijo"
                className="min-h-11 w-full rounded-xl border border-line bg-surface px-3"
                autoFocus
              />
              <ul role="listbox" className="mt-2 max-h-56 overflow-auto">
                {filtrados.length === 0 ? <li className="px-3 py-2 text-sm text-muted">No hay países con esa búsqueda.</li> : null}
                {filtrados.map((item) => (
                  <li key={item.codigo} role="option" aria-selected={item.codigo === pais}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left hover:bg-[#F3F1FA]"
                      onClick={() => elegir(item.codigo)}
                    >
                      <span aria-hidden="true">{item.bandera}</span>
                      <span className="min-w-0 truncate">{item.nombre}</span>
                      <span className="ml-auto shrink-0 text-muted">{item.prefijo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {aviso ? <p className="mt-1 text-xs leading-5 text-[#8A5A00]">{aviso}</p> : null}
        {paisSugerido ? (
          <button type="button" className="mt-1 text-xs font-semibold text-[#32275F] underline" onClick={() => elegir(paisSugerido)}>
            Usar {nombrePais(paisSugerido)}
          </button>
        ) : null}
      </div>
      <label className="text-sm">
        WhatsApp comercial
        <span className="mt-1 flex min-w-0">
          <span
            translate="no"
            className="inline-flex min-h-11 shrink-0 items-center rounded-l-xl border border-r-0 border-line bg-[#F3F1FA] px-3 text-sm font-medium"
          >
            {prefijo || '—'}
          </span>
          <input
            name="whatsapp"
            value={numero}
            onChange={(evento) => {
              setNumero(evento.target.value);
              onEditar();
            }}
            inputMode="tel"
            maxLength={40}
            translate="no"
            className="min-h-11 min-w-0 flex-1 rounded-r-xl border border-line bg-surface px-3 py-2 notranslate"
          />
        </span>
      </label>
    </>
  );
}
