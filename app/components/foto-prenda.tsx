'use client';

import { useEffect, useState } from 'react';

export function FotoPrenda({ src }: { src: string | null }) {
  const [falla, setFalla] = useState(false);

  useEffect(() => {
    setFalla(false);
  }, [src]);

  if (!src || falla) {
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#F4F1FA] text-[10px] text-muted">
        Sin foto
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      onError={() => setFalla(true)}
      className="h-10 w-10 shrink-0 rounded-lg bg-[#F4F1FA] object-contain"
    />
  );
}
