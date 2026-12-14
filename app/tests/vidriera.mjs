import assert from 'node:assert/strict';
import {
  enlaceWhatsapp,
  etiquetaDisponibilidad,
  etiquetaPrecio,
  etiquetaReposicion,
  slugValido,
  sugerirSlug,
  textoConsulta,
  whatsappValido,
} from '../lib/vidriera/texto.ts';

assert.equal(slugValido('boutique-alfa'), true);
assert.equal(slugValido('A'), false);
assert.equal(slugValido('con espacio'), false);
assert.equal(sugerirSlug('Boutique Alfa'), 'boutique-alfa');
assert.equal(whatsappValido('5491112345678'), true);
assert.equal(whatsappValido('11 1234'), false);
assert.equal(textoConsulta('Remera lisa', 'M', 'Negro'), 'Hola, consulto por Remera lisa, talle M, color Negro.');
assert.equal(textoConsulta('Remera lisa'), 'Hola, consulto por Remera lisa.');
assert.equal(enlaceWhatsapp('', 'Hola'), null);
assert.match(enlaceWhatsapp('5491112345678', 'Hola, consulto por Remera lisa.'), /^https:\/\/wa\.me\/5491112345678\?text=/);
assert.equal(etiquetaDisponibilidad('ultima'), 'Última unidad');
assert.equal(etiquetaReposicion('2026-12-20'), 'Reposición prevista: 20/12/2026');
assert.equal(etiquetaPrecio(null), null);
assert.match(etiquetaPrecio(15000), /15\.000/);

console.log('vidriera: textos ok');
