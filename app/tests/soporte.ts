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

export async function ingresar(page: Page, email: string) {
  await bloquearDestinosAjenos(page);
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}
