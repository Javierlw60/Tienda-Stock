import { anotar, avanzar, guardarMascara, leerMascara, pilaVacia, retroceder, type PasoEdicion } from './editor-historial';

export type FondoEditor = 'original' | 'white' | 'transparent';

export type RecetaEditor = {
  fondo: FondoEditor;
  giro: number;
  centrado: boolean;
  margen: number;
  ancho: number;
  alto: number;
  mascara: Blob | null;
};

type Opciones = {
  archivo: File;
  segmentar: (aviso: (texto: string) => void) => Promise<{ mascara: Uint8Array | null; base: Blob | null }>;
  aplicar: (receta: RecetaEditor) => Promise<void>;
  cancelar: () => void;
};

function cerrarHuecos(alpha: Uint8Array, w: number, h: number) {
  const previo = alpha.slice();
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const indice = y * w + x;
      if (previo[indice] >= 128) continue;
      let firmes = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!dx && !dy) continue;
          if (previo[(y + dy) * w + (x + dx)] >= 200) firmes += 1;
        }
      }
      if (firmes >= 6) alpha[indice] = 255;
    }
  }
}

export function montarEditor(raiz: HTMLElement, opciones: Opciones) {
  const pantalla = raiz.querySelector<HTMLCanvasElement>('#pantalla')!;
  return montar(raiz, pantalla, opciones);
}

function montar(raiz: HTMLElement, pantalla: HTMLCanvasElement, opciones: Opciones) {
  const contexto = pantalla.getContext('2d')!;
  const porId = <T extends HTMLElement>(id: string) => raiz.querySelector<T>(`#${id}`)!;
  let origen: HTMLCanvasElement | null = null;
  let mascara: HTMLCanvasElement | null = null;
  let recorte: HTMLCanvasElement | null = null;
  let borde: HTMLCanvasElement | null = null;
  let automatica: Uint8Array | null = null;
  let ancho = 1;
  let alto = 1;
  let herramienta: 'move' | 'paint' | 'erase' = 'move';
  let fondo: FondoEditor = 'white';
  let vista: 'result' | 'source' | 'compare' = 'result';
  let giro = 0;
  let zoom = 1;
  let desplazamiento: [number, number] = [0, 0];
  let division = 0.5;
  let contorno = false;
  let centrado = false;
  let caja: { x: number; y: number; span: number } | null = null;
  const pila = pilaVacia();
  let confirmado: PasoEdicion | null = null;
  let gestoMargen: PasoEdicion | null = null;
  let ocupado = false;
  let sucio = false;
  let arrastre: { id: number; tipo: string; punto: { x: number; y: number }; imagen: DOMPoint; desplazamiento: [number, number] } | null = null;
  let marco: { izquierda: number; arriba: number; ancho: number; alto: number; escala: number } | null = null;
  let matriz: DOMMatrix | null = null;
  let pedido = 0;
  let cerrado = false;
  const damero = document.createElement('canvas');
  damero.width = 24;
  damero.height = 24;
  const dameroCtx = damero.getContext('2d')!;
  dameroCtx.fillStyle = '#fff';
  dameroCtx.fillRect(0, 0, 24, 24);
  dameroCtx.fillStyle = '#e0dfe9';
  dameroCtx.fillRect(0, 0, 12, 12);
  dameroCtx.fillRect(12, 12, 12, 12);

  const avisar = (texto: string) => {
    const toast = porId('toast');
    toast.textContent = texto;
    toast.hidden = false;
    window.setTimeout(() => {
      if (toast.textContent === texto) toast.hidden = true;
    }, 4200);
  };

  function marcar() {
    raiz.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((boton) => boton.classList.toggle('forma-activa', boton.dataset.t === herramienta));
    raiz.querySelectorAll<HTMLButtonElement>('[data-bg]').forEach((boton) => boton.classList.toggle('forma-activa', boton.dataset.bg === fondo));
    raiz.querySelectorAll<HTMLButtonElement>('[data-v]').forEach((boton) => boton.classList.toggle('forma-activa', boton.dataset.v === vista));
    porId('contorno').classList.toggle('forma-activa', contorno);
    porId('centrar').classList.toggle('forma-activa', centrado);
    raiz.querySelectorAll<HTMLButtonElement>('[data-historial="deshacer"]').forEach((boton) => {
      boton.disabled = !pila.pasado.length || ocupado;
    });
    raiz.querySelectorAll<HTMLButtonElement>('[data-historial="rehacer"]').forEach((boton) => {
      boton.disabled = !pila.futuro.length || ocupado;
    });
    (porId('restablecer') as HTMLButtonElement).disabled = !automatica || !!confirmado?.automatica || ocupado;
    (porId('aplicar') as HTMLButtonElement).disabled = ocupado || !origen;
    (porId('centrar') as HTMLButtonElement).disabled = fondo === 'original' || !caja;
    (porId<HTMLInputElement>('margen')).disabled = fondo === 'original' || !caja;
    porId('pincelValor').textContent = `${porId<HTMLInputElement>('pincel').value} px`;
    porId('pincelFila').hidden = herramienta === 'move' || vista !== 'result';
    porId('margenValor').textContent = `${porId<HTMLInputElement>('margen').value} %`;
    raiz.querySelectorAll<HTMLButtonElement>('[data-t], #centrar, #contorno').forEach((boton) => {
      const activo = boton.dataset.t ? boton.dataset.t === herramienta : boton.id === 'centrar' ? centrado : contorno;
      boton.setAttribute('aria-pressed', activo ? 'true' : 'false');
    });
    porId('porcentaje').textContent = `${Math.round(zoom * 100)}%`;
    porId('lados').hidden = vista !== 'compare';
    porId('ocupado').hidden = !ocupado;
    pantalla.style.cursor = vista === 'compare' ? 'ew-resize' : herramienta === 'move' ? 'grab' : 'crosshair';
  }

  function refrescar() {
    if (!origen || !mascara || !recorte) return;
    const ctx = recorte.getContext('2d')!;
    ctx.clearRect(0, 0, ancho, alto);
    ctx.drawImage(origen, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mascara, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  function analizar() {
    if (!mascara || !borde) return;
    const pixeles = mascara.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, ancho, alto).data;
    const destino = borde.getContext('2d')!.createImageData(ancho, alto);
    const alfa = destino.data;
    let izquierda = ancho;
    let arriba = alto;
    let derecha = -1;
    let abajo = -1;
    const paso = Math.max(1, Math.round(Math.max(ancho, alto) / 360));
    const salto = paso * 4;
    let tocaBorde = false;
    for (let y = 0, i = 3; y < alto; y += 1) {
      for (let x = 0; x < ancho; x += 1, i += 4) {
        if (pixeles[i] < 128) continue;
        if (x < izquierda) izquierda = x;
        if (y < arriba) arriba = y;
        if (x > derecha) derecha = x;
        if (y > abajo) abajo = y;
        if (x < 2 || y < 2 || y >= alto - 2 || x >= ancho - 2) tocaBorde = true;
        if (x < paso || x >= ancho - paso || y < paso || y >= alto - paso || pixeles[i - salto] < 128 || pixeles[i + salto] < 128 || pixeles[i - salto * ancho] < 128 || pixeles[i + salto * ancho] < 128) {
          alfa[i - 3] = 0;
          alfa[i - 2] = 239;
          alfa[i - 1] = 191;
          alfa[i] = 255;
        }
      }
    }
    borde.getContext('2d')!.putImageData(destino, 0, 0);
    caja = derecha < 0 ? null : { x: (izquierda + derecha + 1) / 2, y: (abajo + arriba + 1) / 2, span: Math.max(derecha - izquierda + 1, abajo - arriba + 1) };
    if (!caja) centrado = false;
    const advertencia = porId('advertencia');
    advertencia.hidden = !!caja && !tocaBorde;
    advertencia.textContent = caja ? 'La selección toca el borde.' : 'Selección vacía.';
    refrescar();
    marcar();
    dibujar();
  }

  function usarAlfa(valores: Uint8Array) {
    if (!mascara) return;
    const ctx = mascara.getContext('2d')!;
    const imagen = ctx.createImageData(ancho, alto);
    for (let i = 0; i < valores.length; i += 1) imagen.data[i * 4 + 3] = valores[i];
    ctx.putImageData(imagen, 0, 0);
  }

  function margenNumero() {
    return Number(porId<HTMLInputElement>('margen').value);
  }

  function leerAlpha() {
    const pixeles = mascara!.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, ancho, alto).data;
    const alpha = new Uint8Array(ancho * alto);
    for (let i = 0; i < alpha.length; i += 1) alpha[i] = pixeles[i * 4 + 3];
    return alpha;
  }

  function pasoDe(alpha: Uint8Array, esAutomatica: boolean): PasoEdicion {
    return { mascara: guardarMascara(alpha), giro, centrado, margen: margenNumero(), fondo, automatica: esAutomatica };
  }

  function anotarPaso(anterior: PasoEdicion) {
    anotar(pila, anterior);
    sucio = true;
  }

  function aplicarPaso(paso: PasoEdicion) {
    confirmado = paso;
    usarAlfa(leerMascara(paso.mascara));
    giro = paso.giro;
    centrado = paso.centrado;
    fondo = paso.fondo;
    porId<HTMLInputElement>('margen').value = String(paso.margen);
    gestoMargen = null;
    vista = 'result';
    sucio = true;
    analizar();
  }

  function moverHistorial(adelante: boolean) {
    if (ocupado || !confirmado || cerrado) return false;
    const destino = adelante ? avanzar(pila, confirmado) : retroceder(pila, confirmado);
    if (!destino) return false;
    aplicarPaso(destino);
    return true;
  }

  function encuadre() {
    const centrada = centrado && caja && fondo !== 'original';
    const margen = Number(porId<HTMLInputElement>('margen').value);
    const span = centrada && caja ? Math.ceil(caja.span / (1 - (2 * margen) / 100)) : 0;
    const baseAncho = span || ancho;
    const baseAlto = span || alto;
    return {
      w: giro % 2 ? baseAlto : baseAncho,
      h: giro % 2 ? baseAncho : baseAlto,
      x: centrada && caja ? caja.x : ancho / 2,
      y: centrada && caja ? caja.y : alto / 2,
    };
  }

  function dibujar() {
    pedido = 0;
    if (!origen || !recorte) return;
    const w = pantalla.clientWidth;
    const h = pantalla.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (pantalla.width !== Math.round(w * dpr) || pantalla.height !== Math.round(h * dpr)) {
      pantalla.width = Math.round(w * dpr);
      pantalla.height = Math.round(h * dpr);
    }
    contexto.setTransform(dpr, 0, 0, dpr, 0, 0);
    contexto.clearRect(0, 0, w, h);
    const plano = encuadre();
    const margenVista = window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches ? 6 : 16;
    const escalaBase = Math.min((w - margenVista * 2) / plano.w, (h - margenVista * 2) / plano.h);
    const escala = escalaBase * zoom;
    const fw = plano.w * escala;
    const fh = plano.h * escala;
    if (zoom <= 1) desplazamiento = [0, 0];
    else {
      const topeX = Math.max(0, (fw - (w - margenVista * 2)) / 2);
      const topeY = Math.max(0, (fh - (h - margenVista * 2)) / 2);
      desplazamiento = [Math.max(-topeX, Math.min(topeX, desplazamiento[0])), Math.max(-topeY, Math.min(topeY, desplazamiento[1]))];
    }
    const x = w / 2 + desplazamiento[0];
    const y = h / 2 + desplazamiento[1];
    const izquierda = x - fw / 2;
    const arriba = y - fh / 2;
    marco = { izquierda, arriba, ancho: fw, alto: fh, escala };
    porId('porcentaje').textContent = `${Math.round(zoom * 100)}%`;
    contexto.save();
    contexto.shadowColor = '#28204027';
    contexto.shadowBlur = 24;
    contexto.shadowOffsetY = 5;
    contexto.fillStyle = '#fff';
    contexto.fillRect(izquierda, arriba, fw, fh);
    contexto.restore();
    contexto.save();
    contexto.beginPath();
    contexto.rect(izquierda, arriba, fw, fh);
    contexto.clip();
    if (fondo === 'transparent' && vista !== 'source') {
      contexto.fillStyle = contexto.createPattern(damero, 'repeat')!;
      contexto.fillRect(izquierda, arriba, fw, fh);
    }
    contexto.translate(x, y);
    contexto.scale(escala, escala);
    contexto.rotate((giro * Math.PI) / 2);
    contexto.translate(-plano.x, -plano.y);
    const transformacion = contexto.getTransform();
    matriz = new DOMMatrix([transformacion.a / dpr, transformacion.b / dpr, transformacion.c / dpr, transformacion.d / dpr, transformacion.e / dpr, transformacion.f / dpr]);
    const original = fondo === 'original' || vista === 'source';
    if (!original && herramienta === 'paint' && vista === 'result') {
      contexto.globalAlpha = 0.25;
      contexto.drawImage(origen, 0, 0);
      contexto.globalAlpha = 1;
    }
    contexto.drawImage(original ? origen : recorte, 0, 0);
    if (contorno && vista !== 'source' && borde) contexto.drawImage(borde, 0, 0);
    contexto.restore();
    if (vista === 'compare') {
      const corte = izquierda + fw * division;
      contexto.save();
      contexto.beginPath();
      contexto.rect(izquierda, arriba, fw * division, fh);
      contexto.clip();
      contexto.fillStyle = '#fff';
      contexto.fillRect(izquierda, arriba, fw, fh);
      contexto.translate(x, y);
      contexto.scale(escala, escala);
      contexto.rotate((giro * Math.PI) / 2);
      contexto.translate(-plano.x, -plano.y);
      contexto.drawImage(origen, 0, 0);
      contexto.restore();
      contexto.fillStyle = '#32275f';
      contexto.fillRect(corte - 1, arriba, 2, fh);
    }
  }

  function pedirDibujo() {
    if (!pedido) pedido = requestAnimationFrame(dibujar);
  }

  function punto(evento: PointerEvent) {
    const cajaPantalla = pantalla.getBoundingClientRect();
    return { x: evento.clientX - cajaPantalla.left, y: evento.clientY - cajaPantalla.top };
  }

  function pincel(puntos: { x: number; y: number }[]) {
    if (!mascara || puntos.length === 0) return;
    const ctx = mascara.getContext('2d')!;
    ctx.save();
    ctx.globalCompositeOperation = herramienta === 'paint' ? 'source-over' : 'destination-out';
    ctx.lineWidth = Number(porId<HTMLInputElement>('pincel').value);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(puntos[0].x, puntos[0].y);
    if (puntos.length === 1) ctx.lineTo(puntos[0].x + 0.01, puntos[0].y);
    else for (const puntoTrazo of puntos.slice(1)) ctx.lineTo(puntoTrazo.x, puntoTrazo.y);
    ctx.stroke();
    ctx.restore();
    refrescar();
    pedirDibujo();
  }

  function imagenDe(evento: PointerEvent) {
    const puntero = punto(evento);
    return { puntero, imagen: matriz!.inverse().transformPoint(new DOMPoint(puntero.x, puntero.y)) };
  }

  function fijarConfirmado(alpha: Uint8Array, esAutomatica: boolean) {
    confirmado = pasoDe(alpha, esAutomatica);
  }

  async function copiarBase(base: Blob) {
    if (!origen) return;
    const url = URL.createObjectURL(base);
    try {
      const imagen = await new Promise<HTMLImageElement>((ok, error) => {
        const elemento = new Image();
        elemento.onload = () => ok(elemento);
        elemento.onerror = () => error(new Error('No se pudo preparar la fotografía'));
        elemento.src = url;
      });
      if (!origen || imagen.naturalWidth !== ancho || imagen.naturalHeight !== alto) return;
      const ctx = origen.getContext('2d')!;
      ctx.clearRect(0, 0, ancho, alto);
      ctx.drawImage(imagen, 0, 0);
    } catch {
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function abrir() {
    ocupado = true;
    porId('ocupado').textContent = 'Abriendo fotografía…';
    marcar();
    const url = URL.createObjectURL(opciones.archivo);
    try {
      const imagen = await new Promise<HTMLImageElement>((ok, error) => {
        const elemento = new Image();
        elemento.onload = () => ok(elemento);
        elemento.onerror = () => error(new Error('No se pudo abrir la fotografía'));
        elemento.src = url;
      });
      const factor = Math.min(1, 3200 / Math.max(imagen.naturalWidth, imagen.naturalHeight), Math.sqrt(7_000_000 / (imagen.naturalWidth * imagen.naturalHeight)));
      ancho = Math.max(1, Math.round(imagen.naturalWidth * factor));
      alto = Math.max(1, Math.round(imagen.naturalHeight * factor));
      origen = document.createElement('canvas');
      origen.width = ancho;
      origen.height = alto;
      origen.getContext('2d')!.drawImage(imagen, 0, 0, ancho, alto);
      mascara = document.createElement('canvas');
      mascara.width = ancho;
      mascara.height = alto;
      recorte = document.createElement('canvas');
      recorte.width = ancho;
      recorte.height = alto;
      borde = document.createElement('canvas');
      borde.width = ancho;
      borde.height = alto;
      mascara.getContext('2d')!.fillRect(0, 0, ancho, alto);
      porId('medida').textContent = `${ancho} × ${alto}`;
      ocupado = false;
      analizar();
      if (factor < 1) avisar(`Se edita una copia de ${ancho} × ${alto} px. El original se conserva.`);
      ocupado = true;
      porId('ocupado').textContent = 'Eliminando fondo…';
      marcar();
      const resultado = await opciones.segmentar(avisar);
      if (cerrado) return;
      if (resultado.base) await copiarBase(resultado.base);
      const cruda = resultado.mascara;
      if (cruda && cruda.length === 1024 * 1024) {
        const pequena = document.createElement('canvas');
        pequena.width = 1024;
        pequena.height = 1024;
        const datos = pequena.getContext('2d')!.createImageData(1024, 1024);
        for (let i = 0; i < cruda.length; i += 1) {
          datos.data[i * 4] = cruda[i];
          datos.data[i * 4 + 3] = 255;
        }
        pequena.getContext('2d')!.putImageData(datos, 0, 0);
        const ampliada = document.createElement('canvas');
        ampliada.width = ancho;
        ampliada.height = alto;
        const ctx = ampliada.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(pequena, 0, 0, ancho, alto);
        const pixeles = ctx.getImageData(0, 0, ancho, alto).data;
        automatica = new Uint8Array(ancho * alto);
        for (let i = 0; i < automatica.length; i += 1) automatica[i] = pixeles[i * 4];
        cerrarHuecos(automatica, ancho, alto);
        ocupado = false;
        usarAlfa(automatica);
        fijarConfirmado(automatica, true);
        pila.pasado = [];
        pila.futuro = [];
        sucio = false;
        analizar();
        avisar('Fondo eliminado. Revisá los bordes antes de aplicar.');
      } else {
        ocupado = false;
        fijarConfirmado(leerAlpha(), false);
        avisar('No se pudo quitar el fondo. Podés corregir a mano, usar el fondo original o cancelar.');
        marcar();
      }
    } catch (error) {
      if (cerrado) return;
      ocupado = false;
      avisar(error instanceof Error ? error.message : 'No se pudo abrir la fotografía');
      marcar();
    } finally {
      URL.revokeObjectURL(url);
      if (!cerrado) {
        ocupado = false;
        marcar();
      }
    }
  }

  function alBajar(evento: PointerEvent) {
    if (!origen || ocupado || arrastre || !matriz || evento.button !== 0) return;
    evento.preventDefault();
    try {
      pantalla.setPointerCapture(evento.pointerId);
    } catch {
      /* El navegador puede rechazar la captura en un evento no confiable. */
    }
    const { puntero, imagen } = imagenDe(evento);
    const tipo = vista === 'compare' ? 'compare' : vista === 'source' || herramienta === 'move' ? 'move' : herramienta;
    arrastre = { id: evento.pointerId, tipo, punto: puntero, imagen, desplazamiento: [...desplazamiento] };
    if (tipo === 'paint' || tipo === 'erase') {
      if (!confirmado) return;
      anotarPaso(confirmado);
      confirmado = { ...confirmado };
      pincel([imagen]);
    }
  }

  function alMover(evento: PointerEvent) {
    if (!origen || !matriz || ocupado) return;
    const { puntero, imagen } = imagenDe(evento);
    const cursor = porId<HTMLElement>('cursor');
    if (herramienta !== 'move' && vista === 'result' && marco) {
      const medida = Math.max(8, Number(porId<HTMLInputElement>('pincel').value) * marco.escala);
      cursor.style.display = 'block';
      cursor.style.left = `${puntero.x}px`;
      cursor.style.top = `${puntero.y}px`;
      cursor.style.width = `${medida}px`;
      cursor.style.height = `${medida}px`;
    } else cursor.style.display = 'none';
    if (!arrastre || evento.pointerId !== arrastre.id || !marco) return;
    if (arrastre.tipo === 'paint' || arrastre.tipo === 'erase') evento.preventDefault();
    if (arrastre.tipo === 'move') {
      if (zoom <= 1) return;
      desplazamiento = [arrastre.desplazamiento[0] + puntero.x - arrastre.punto.x, arrastre.desplazamiento[1] + puntero.y - arrastre.punto.y];
    }
    else if (arrastre.tipo === 'compare') division = Math.max(0, Math.min(1, (puntero.x - marco.izquierda) / marco.ancho));
    else {
      const eventos = evento.getCoalescedEvents?.() ?? [evento];
      const puntos = [arrastre.imagen];
      for (const muestra of eventos) puntos.push(imagenDe(muestra).imagen);
      pincel(puntos);
      arrastre.imagen = puntos[puntos.length - 1];
    }
    pedirDibujo();
  }

  function alSoltar(evento: PointerEvent) {
    if (!arrastre || arrastre.id !== evento.pointerId) return;
    const tipo = arrastre.tipo;
    arrastre = null;
    if ((tipo === 'paint' || tipo === 'erase') && confirmado) {
      confirmado = pasoDe(leerAlpha(), false);
      analizar();
    }
  }

  function ampliar(factor: number) {
    zoom = Math.min(10, Math.max(0.5, zoom * factor));
    if (zoom <= 1) desplazamiento = [0, 0];
    pedirDibujo();
    marcar();
  }

  pantalla.addEventListener('pointerdown', alBajar);
  pantalla.addEventListener('pointermove', alMover);
  pantalla.addEventListener('pointerup', alSoltar);
  pantalla.addEventListener('pointercancel', alSoltar);
  pantalla.addEventListener('lostpointercapture', alSoltar);
  pantalla.addEventListener('wheel', (evento) => {
    if (evento.ctrlKey || evento.metaKey) return;
    evento.preventDefault();
    ampliar(evento.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });

  let vistaAnterior = { w: 0, h: 0 };
  const observar = new ResizeObserver(() => {
    const w = pantalla.clientWidth;
    const h = pantalla.clientHeight;
    const cambioDeOrientacion = vistaAnterior.w > 0 && vistaAnterior.h > 0 && (w > h) !== (vistaAnterior.w > vistaAnterior.h);
    vistaAnterior = { w, h };
    if (cambioDeOrientacion) {
      zoom = 1;
      desplazamiento = [0, 0];
    }
    pedirDibujo();
  });
  observar.observe(pantalla);

  porId('acercar').onclick = () => ampliar(1.35);
  porId('alejar').onclick = () => ampliar(1 / 1.35);
  porId('porcentaje').onclick = () => {
    zoom = 1;
    desplazamiento = [0, 0];
    pedirDibujo();
    marcar();
  };
  porId('contorno').onclick = () => {
    contorno = !contorno;
    if (vista === 'source') vista = 'result';
    marcar();
    pedirDibujo();
  };
  porId<HTMLInputElement>('pincel').oninput = () => marcar();
  const margen = porId<HTMLInputElement>('margen');
  const abrirMargen = () => {
    if (!gestoMargen && confirmado) gestoMargen = confirmado;
  };
  const cerrarMargen = () => {
    if (!gestoMargen) return;
    const inicio = gestoMargen;
    gestoMargen = null;
    const margenActual = margenNumero();
    if (inicio.margen === margenActual && inicio.centrado === centrado) return;
    anotarPaso(inicio);
    confirmado = { ...inicio, margen: margenActual, centrado };
  };
  margen.addEventListener('pointerdown', abrirMargen);
  margen.addEventListener('pointerup', cerrarMargen);
  margen.addEventListener('pointercancel', cerrarMargen);
  margen.addEventListener('change', cerrarMargen);
  margen.oninput = () => {
    abrirMargen();
    centrado = true;
    herramienta = 'move';
    vista = 'result';
    zoom = 1;
    desplazamiento = [0, 0];
    marcar();
    pedirDibujo();
  };
  porId('centrar').onclick = () => {
    if (!confirmado || ocupado) return;
    const siguiente = !centrado;
    anotarPaso(confirmado);
    centrado = siguiente;
    confirmado = { ...confirmado, centrado: siguiente };
    herramienta = 'move';
    vista = 'result';
    pedirDibujo();
    marcar();
  };
  const girar = (sentido: number) => {
    if (!confirmado || ocupado) return;
    anotarPaso(confirmado);
    giro = (giro + sentido + 4) % 4;
    confirmado = { ...confirmado, giro };
    pedirDibujo();
    marcar();
  };
  porId('izquierda').onclick = () => girar(-1);
  porId('derecha').onclick = () => girar(1);
  const sostener = (selector: string, adelante: boolean) => {
    raiz.querySelectorAll<HTMLButtonElement>(selector).forEach((boton) => {
      let espera = 0;
      let repeticion = 0;
      const parar = () => {
        window.clearTimeout(espera);
        window.clearInterval(repeticion);
        espera = 0;
        repeticion = 0;
      };
      boton.addEventListener('pointerdown', (evento) => {
        if (evento.button !== 0 || boton.disabled) return;
        evento.preventDefault();
        try {
          boton.setPointerCapture(evento.pointerId);
        } catch {
          /* El navegador puede rechazar la captura en un evento no confiable. */
        }
        if (!moverHistorial(adelante)) return;
        espera = window.setTimeout(() => {
          repeticion = window.setInterval(() => {
            if (!moverHistorial(adelante)) parar();
          }, 170);
        }, 420);
      });
      boton.addEventListener('pointerup', parar);
      boton.addEventListener('pointercancel', parar);
      boton.addEventListener('lostpointercapture', parar);
      boton.addEventListener('keydown', (evento) => {
        if (evento.repeat || (evento.key !== 'Enter' && evento.key !== ' ')) return;
        evento.preventDefault();
        moverHistorial(adelante);
      });
    });
  };
  sostener('[data-historial="deshacer"]', false);
  sostener('[data-historial="rehacer"]', true);
  porId('restablecer').onclick = () => {
    if (!automatica || !confirmado || confirmado.automatica || ocupado) return;
    anotarPaso(confirmado);
    usarAlfa(automatica);
    confirmado = { ...confirmado, mascara: guardarMascara(automatica), automatica: true };
    analizar();
  };
  raiz.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((boton) => {
    boton.onclick = () => {
      herramienta = boton.dataset.t as typeof herramienta;
      vista = 'result';
      if (herramienta !== 'move' && fondo === 'original') fondo = 'white';
      marcar();
      pedirDibujo();
    };
  });
  raiz.querySelectorAll<HTMLButtonElement>('[data-bg]').forEach((boton) => {
    boton.onclick = () => {
      const elegido = boton.dataset.bg as FondoEditor;
      if (elegido === fondo) return;
      if (confirmado) anotarPaso(confirmado);
      fondo = elegido;
      vista = 'result';
      if (fondo === 'original') {
        centrado = false;
        herramienta = 'move';
      }
      if (confirmado) confirmado = { ...confirmado, fondo, centrado };
      marcar();
      pedirDibujo();
    };
  });
  raiz.querySelectorAll<HTMLButtonElement>('[data-v]').forEach((boton) => {
    boton.onclick = () => {
      vista = boton.dataset.v as typeof vista;
      herramienta = 'move';
      division = 0.5;
      marcar();
      pedirDibujo();
    };
  });
  porId('cancelar').onclick = () => {
    if (ocupado) return;
    if (sucio && !window.confirm('¿Cancelar la edición? La fotografía original sigue en el formulario.')) return;
    opciones.cancelar();
  };
  porId('aplicar').onclick = async () => {
    if (!origen || !mascara || ocupado) return;
    if (!caja && fondo !== 'original') {
      avisar('Recuperá al menos una zona antes de aplicar.');
      return;
    }
    ocupado = true;
    porId('ocupado').textContent = 'Aplicando cambios…';
    marcar();
    try {
      const blob = fondo === 'original' ? null : await new Promise<Blob | null>((ok) => mascara!.toBlob(ok, 'image/png'));
      await opciones.aplicar({ fondo, giro, centrado, margen: Number(porId<HTMLInputElement>('margen').value), ancho, alto, mascara: blob });
      sucio = false;
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'No se pudo aplicar la edición');
    } finally {
      ocupado = false;
      if (!cerrado) marcar();
    }
  };

  const antesDeSalir = (evento: BeforeUnloadEvent) => {
    if (sucio) evento.preventDefault();
  };
  window.addEventListener('beforeunload', antesDeSalir);
  void abrir();

  return {
    cerrar() {
      cerrado = true;
      observar.disconnect();
      window.removeEventListener('beforeunload', antesDeSalir);
    },
  };
}
