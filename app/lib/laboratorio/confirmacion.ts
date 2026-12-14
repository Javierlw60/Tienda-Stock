/** Apariencia de un botón de confirmación. Solo la opción elegida se marca. */
export function presentarConfirmacion(
  opcion: string,
  elegido: string | null,
  listo: boolean,
  etiquetaIdle: string,
) {
  const seleccionado = elegido === opcion;
  return {
    deshabilitado: elegido !== null,
    seleccionado,
    texto: seleccionado ? (listo ? 'Confirmado' : 'Guardando…') : etiquetaIdle,
  };
}
