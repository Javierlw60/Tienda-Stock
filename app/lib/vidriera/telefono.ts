import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
  type PhoneNumber,
} from 'libphonenumber-js/max';

const PAISES = new Set<string>(getCountries());

export type TelefonoNormalizado =
  | { numero: string; pais: string; visible: string }
  | { error: string; paisDetectado?: string };

export type PresentacionWhatsapp = {
  visible: string;
  pais: string;
  elegido: boolean;
  aviso: string | null;
};

export function esPais(codigo: string): codigo is CountryCode {
  return PAISES.has(codigo);
}

export function nombrePais(codigo: string) {
  try {
    return new Intl.DisplayNames(['es-AR'], { type: 'region' }).of(codigo) ?? codigo;
  } catch {
    return codigo;
  }
}

export function prefijoPais(codigo: string) {
  if (!esPais(codigo)) return '';
  return `+${getCountryCallingCode(codigo)}`;
}

export function banderaPais(codigo: string) {
  if (!/^[A-Z]{2}$/.test(codigo)) return '';
  return String.fromCodePoint(...[...codigo].map((letra) => 127397 + letra.charCodeAt(0)));
}

export function catalogoPaises() {
  return getCountries()
    .map((codigo) => ({
      codigo,
      nombre: nombrePais(codigo),
      prefijo: prefijoPais(codigo),
      bandera: banderaPais(codigo),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function identificarPais(numero: string): CountryCode | null {
  if (!/^[0-9]{8,15}$/.test(numero)) return null;
  const parsed = parsePhoneNumberFromString(`+${numero}`);
  if (!parsed?.isValid() || !parsed.country) return null;
  return parsed.country;
}

export function formatoNacional(numero: string, pais: string) {
  if (!esPais(pais) || !/^[0-9]{8,15}$/.test(numero)) return null;
  const parsed = parsePhoneNumberFromString(`+${numero}`);
  if (!parsed?.isValid() || parsed.country !== pais) return null;
  return parsed.formatNational();
}

export function presentarWhatsapp(numero: string, paisGuardado: string | null): PresentacionWhatsapp {
  if (!numero && !paisGuardado) {
    return { visible: '', pais: 'AR', elegido: true, aviso: null };
  }
  if (!numero && paisGuardado && esPais(paisGuardado)) {
    return { visible: '', pais: paisGuardado, elegido: true, aviso: null };
  }
  if (numero && paisGuardado && esPais(paisGuardado)) {
    return {
      visible: formatoNacional(numero, paisGuardado) ?? numero,
      pais: paisGuardado,
      elegido: true,
      aviso: null,
    };
  }
  const detectado = identificarPais(numero);
  if (detectado) {
    return {
      visible: formatoNacional(numero, detectado) ?? numero,
      pais: detectado,
      elegido: true,
      aviso: null,
    };
  }
  return {
    visible: numero,
    pais: '',
    elegido: false,
    aviso: 'Confirmá el país de este número. Se conserva como está hasta que lo guardes.',
  };
}

function esInternacionalExplicito(entrada: string, pais: CountryCode) {
  const texto = entrada.trim();
  if (texto.startsWith('+') || texto.startsWith('00')) return true;
  const digitos = texto.replace(/\D/g, '');
  const codigo = String(getCountryCallingCode(pais));
  if (!digitos.startsWith(codigo) || digitos.length <= codigo.length + 4) return false;
  const candidato = parsePhoneNumberFromString(`+${digitos}`);
  return Boolean(candidato?.isValid() && candidato.country === pais);
}

function preferirCelularArgentino(entrada: string, parsed: PhoneNumber): PhoneNumber | { error: string } {
  if (parsed.getType() === 'MOBILE') return parsed;
  if (esInternacionalExplicito(entrada, 'AR') && !parsed.number.startsWith('+549')) {
    return { error: 'Para un celular de Argentina, el número internacional lleva el 9 después del 54.' };
  }
  const candidato = parsePhoneNumberFromString(`+549${parsed.nationalNumber}`);
  if (candidato?.isValid() && candidato.country === 'AR' && candidato.getType() === 'MOBILE') return candidato;
  return { error: 'Este número no corresponde a un celular de Argentina.' };
}

export function normalizarTelefono(entrada: string, paisIso: string): TelefonoNormalizado {
  const pais = paisIso.trim().toUpperCase();
  if (!esPais(pais)) return { error: 'Elegí un país.' };
  const crudo = entrada.trim();
  if (!crudo) return { numero: '', pais, visible: '' };
  if (/[^\d\s()+.-]/.test(crudo)) return { error: 'El WhatsApp solo puede tener números.' };

  let parsed: PhoneNumber | undefined;
  if (esInternacionalExplicito(crudo, pais)) {
    const digitos = crudo.replace(/\D/g, '').replace(/^00/, '');
    parsed = parsePhoneNumberFromString(`+${digitos}`);
  } else {
    parsed = parsePhoneNumberFromString(crudo, pais);
  }

  if (parsed?.isValid() && parsed.country && parsed.country !== pais) {
    return {
      error: `Este número es de ${nombrePais(parsed.country)} (${prefijoPais(parsed.country)}). Cambiá el país si corresponde.`,
      paisDetectado: parsed.country,
    };
  }
  if (!parsed?.isValid() || parsed.country !== pais) {
    return { error: `El número no es válido para ${nombrePais(pais)}.` };
  }

  const resuelto = pais === 'AR' ? preferirCelularArgentino(crudo, parsed) : parsed;
  if ('error' in resuelto) return resuelto;

  const tipo = resuelto.getType();
  if (tipo && tipo !== 'MOBILE' && tipo !== 'FIXED_LINE_OR_MOBILE') {
    return { error: `Este número no corresponde a un celular de ${nombrePais(pais)}.` };
  }

  return {
    numero: resuelto.number.slice(1),
    pais,
    visible: resuelto.formatNational(),
  };
}
