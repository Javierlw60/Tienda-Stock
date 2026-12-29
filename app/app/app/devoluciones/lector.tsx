'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LectorCodigo } from '@/components/lector-codigo';
import { createClient } from '@/lib/supabase/client';

export function LectorDevolucion() {
  const router = useRouter();
  const [aviso, setAviso] = useState<string | null>(null);

  async function buscar(codigo: string) {
    setAviso(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc('buscar_ventas_devolucion', { p_texto: codigo.trim(), p_desde: null, p_hasta: null });
    if (error || !Array.isArray(data) || data.length === 0) {
      setAviso('No hay una venta de esta tienda con ese código.');
      return;
    }
    const venta = data[0] as { id: string };
    router.push(`/app/devoluciones/venta/${venta.id}?codigo=${encodeURIComponent(codigo.trim())}`);
  }

  return (
    <div className="mt-4">
      <LectorCodigo onCodigo={buscar} placeholder="Escanear o escribir el código de la prenda" />
      {aviso && <p className="mt-2 text-sm text-[#8E2424]">{aviso}</p>}
    </div>
  );
}
