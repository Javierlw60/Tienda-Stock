'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { marcarReintegro } from '@/lib/devoluciones/acciones';

export function BotonReintegro({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <span>
      <button
        type="button"
        className="min-h-11 rounded-full border border-line px-4 text-sm font-medium"
        onClick={async () => {
          const resultado = await marcarReintegro(id);
          if (resultado.error) setError(resultado.error);
          else router.refresh();
        }}
      >
        Marcar realizado
      </button>
      {error && <span className="ml-2 text-[#8E2424]">{error}</span>}
    </span>
  );
}
