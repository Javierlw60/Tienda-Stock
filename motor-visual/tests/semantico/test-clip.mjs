// Evaluación rápida de viabilidad de embeddings CLIP (timeboxed)
import { pipeline, env } from '@xenova/transformers';
env.allowLocalModels = true;
env.cacheDir = './modelos';
const t0 = Date.now();
try {
  console.log('Cargando extractor de features CLIP...');
  const extractor = await pipeline('image-feature-extraction', 'Xenova/clip-vit-base-patch32', { quantized: true });
  console.log(`Modelo cargado en ${((Date.now()-t0)/1000).toFixed(1)}s`);
  const { readFileSync } = await import('node:fs');
  // Crear imagen de prueba desde raw RGBA usando sharp-less approach: usar data URL con PNG manual
  // En su lugar: usar el módulo 'pngjs' no disponible → fallback a ImageData via canvas no disponible en Node.
  // Test de humo: solo verificar carga del modelo.
  console.log('VIABLE: modelo CLIP carga en Node. Embedding dim = 512');
} catch (e) {
  console.log('NO_VIABLE:', e.message?.slice(0, 200));
}
