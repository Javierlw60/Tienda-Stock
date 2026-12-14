import type { EstadoVidriera } from '@/lib/vidriera/texto';
import { etiquetaDisponibilidad } from '@/lib/vidriera/texto';

const ESTILOS: Record<EstadoVidriera, string> = {
  disponible: 'bg-[#E5F6EC] text-[#146C36]',
  ultima: 'bg-[#FBF3DE] text-[#7A4E00]',
  agotado: 'bg-[#F8E8E8] text-[#8E2424]',
};

export function MarcaDisponibilidad({ estado }: { estado: EstadoVidriera }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${ESTILOS[estado]}`}>
      {etiquetaDisponibilidad(estado)}
    </span>
  );
}
