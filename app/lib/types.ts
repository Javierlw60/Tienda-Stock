// Tipos del dominio — Fase 1+
// Unidad de negocio: cada prenda física es una PIEZA única con código desde 1000.

export type CondFiscal = 'monotributo' | 'responsable_inscripto' | 'exento';
export type RolUsuario = 'dueno' | 'empleado';
export type EstadoPieza = 'en_stock' | 'vendido' | 'devuelto' | 'en_oferta' | 'merma';
export type Turno = 'manana' | 'tarde' | 'otro';
export type MedioPago =
  | 'efectivo'
  | 'debito'
  | 'credito'
  | 'transferencia'
  | 'billetera_virtual';
export type EstadoVenta = 'confirmada' | 'anulada';
export type MotivoDevolucion = 'defecto' | 'cambio' | 'error_carga' | 'otro';

export interface Tenant {
  id: string;
  nombre_local: string;
  logo_url: string | null;
  onboarding_completo: boolean;
  created_at: string;
}

export interface TenantPrivado {
  tenant_id: string;
  direccion: string | null;
  localidad: string | null;
  cuit: string | null;
  telefono: string | null;
  condicion_fiscal: CondFiscal;
}

export interface TenantConfig {
  tenant_id: string;
  coeficiente_global: number;
  recargo_debito: number;
  recargo_credito: number;
  recargo_transferencia: number;
  recargo_billetera_virtual: number;
  recargo_efectivo: number;
  dias_alerta_stock_lento: number;
  semanas_anticipacion_estacional: number;
  dia_alerta_fiscal: number;
  facturacion_arca_activa: boolean;
  horario_turno_manana: string | null;
  horario_turno_tarde: string | null;
}

export interface Usuario {
  id: string;
  tenant_id: string;
  email: string;
  nombre: string;
  apellido: string;
  rol: RolUsuario;
  activo: boolean;
  created_at: string;
}

export interface Pieza {
  id: string;
  tenant_id: string;
  codigo: number;
  categoria: string;
  nombre_generico: string;
  foto_url: string | null;
  talle: string | null;
  color: string | null;
  cantidad: number;
  precio_compra: number;
  coeficiente_particular: number | null;
  llave_activa: boolean;
  precio_venta: number;
  precio_oferta: number | null;
  estado: EstadoPieza;
  fecha_ingreso: string;
  fecha_salida: string | null;
  notas: string | null;
}

// Categorías genéricas sugeridas (editables por la tienda)
export const CATEGORIAS = [
  'remeras',
  'shorts',
  'pantalones',
  'tops',
  'sweaters',
  'camperas',
  'poleras',
  'calcitas',
  'biquinis',
  'vestidos',
  'accesorios',
  'otros',
] as const;
