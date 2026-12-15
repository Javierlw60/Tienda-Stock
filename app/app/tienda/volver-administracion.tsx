'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { esVistaAdministrativa } from '@/lib/vidriera/borrador';

export function VolverAdministracion({ compacto = false }: { compacto?: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(esVistaAdministrativa());
  }, []);
  if (!visible) return null;
  const enlace = (
    <Link href="/app/vidriera" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#32275F]">
      ← Volver a administración
    </Link>
  );
  if (compacto) return enlace;
  return (
    <div className="border-b border-line bg-[#F7F6FB]">
      <div className="mx-auto flex max-w-5xl px-4">{enlace}</div>
    </div>
  );
}
