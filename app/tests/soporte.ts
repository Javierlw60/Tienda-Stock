import { expect, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const LAB_URL = 'http://127.0.0.1:55441';
export const PASSWORD = process.env.LAB_PASSWORD ?? '';

const DESTINOS_PROHIBIDOS = ['supabase.co', 'supabase.in', ':54321', ':54322', ':55431', ':55432'];

export function clienteAnon(): SupabaseClient {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== LAB_URL) {
    throw new Error('La prueba se detiene: la URL efectiva no es el laboratorio local.');
  }
  return createClient(LAB_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function clienteAdmin(): SupabaseClient {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== LAB_URL) {
    throw new Error('La prueba se detiene: la URL efectiva no es el laboratorio local.');
  }
  return createClient(LAB_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function bloquearDestinosAjenos(page: Page) {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (DESTINOS_PROHIBIDOS.some((marca) => url.includes(marca))) {
      throw new Error('Solicitud bloqueada: el destino no es el laboratorio de Tienda-Stock.');
    }
    return route.continue();
  });
}

export async function enlaceDeCorreo(email: string) {
  const limite = Date.now() + 20_000;
  while (Date.now() < limite) {
    const lista = await fetch('http://127.0.0.1:55444/api/v1/messages');
    const json = await lista.json();
    const mensajes = (json.messages ?? []) as { ID: string; Created?: string; To?: { Address?: string }[] }[];
    const propio = mensajes
      .filter((mensaje) => (mensaje.To ?? []).some((destino) => destino.Address?.toLowerCase() === email.toLowerCase()))
      .sort((a, b) => Date.parse(b.Created ?? '') - Date.parse(a.Created ?? ''))[0];
    if (propio) {
      const detalle = await fetch(`http://127.0.0.1:55444/api/v1/message/${propio.ID}`);
      const cuerpo = await detalle.json();
      const html = String(cuerpo.HTML ?? cuerpo.Text ?? '');
      const coincidencia = html.match(/http:\/\/127\.0\.0\.1:3000\/auth\/confirmar\?[^"'\s<]+/);
      if (coincidencia) return coincidencia[0].replace(/&amp;/g, '&');
    }
    await new Promise((resolver) => setTimeout(resolver, 500));
  }
  throw new Error('No llegó el correo del laboratorio');
}

export async function ingresar(page: Page, email: string) {
  await bloquearDestinosAjenos(page);
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}
