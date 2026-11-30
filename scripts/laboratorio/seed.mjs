import { createRequire } from 'node:module';
import path from 'node:path';
import { appDir, leerEntornoLab } from './entorno.mjs';

const require = createRequire(path.join(appDir, 'package.json'));
const { createClient } = require('@supabase/supabase-js');

const env = leerEntornoLab();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TIENDAS = [
  {
    nombreLocal: 'Tienda Alfa',
    direccion: 'Av. Ficticia 100',
    localidad: 'Laboratorio',
    cuit: '00-00000001-0',
    telefono: '1100000001',
    condicionFiscal: 'monotributo',
    coeficiente: 100,
    dueno: { email: 'elena.alfa@tienda-stock.test', nombre: 'Elena', apellido: 'Alfa' },
    empleados: [
      { email: 'nora.alfa@tienda-stock.test', nombre: 'Nora', apellido: 'Alfa' },
      { email: 'luis.alfa@tienda-stock.test', nombre: 'Luis', apellido: 'Alfa' },
    ],
    prendas: [
      { codigo: 1000, categoria: 'remera', nombre: 'Remera básica', color: 'negro', talle: 'M', compra: 8000 },
      { codigo: 1001, categoria: 'pantalon', nombre: 'Pantalón', color: 'azul', talle: '42', compra: 15000 },
      { codigo: 1002, categoria: 'campera', nombre: 'Campera', color: 'verde', talle: 'L', compra: 25000 },
    ],
  },
  {
    nombreLocal: 'Tienda Beta',
    direccion: 'Calle Inventada 200',
    localidad: 'Laboratorio',
    cuit: '00-00000002-0',
    telefono: '1100000002',
    condicionFiscal: 'responsable_inscripto',
    coeficiente: 120,
    dueno: { email: 'bruno.beta@tienda-stock.test', nombre: 'Bruno', apellido: 'Beta' },
    empleados: [
      { email: 'mara.beta@tienda-stock.test', nombre: 'Mara', apellido: 'Beta' },
      { email: 'teo.beta@tienda-stock.test', nombre: 'Teo', apellido: 'Beta' },
    ],
    prendas: [
      { codigo: 1000, categoria: 'vestido', nombre: 'Vestido', color: 'rojo', talle: 'S', compra: 12000 },
      { codigo: 1001, categoria: 'camisa', nombre: 'Camisa', color: 'blanco', talle: 'M', compra: 9000 },
      { codigo: 1002, categoria: 'pollera', nombre: 'Pollera', color: 'negro', talle: '38', compra: 11000 },
    ],
  },
];

function fallar(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

async function usuariosAuth() {
  const encontrados = new Map();
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fallar(`No se pudo listar las cuentas locales: ${error.message}`);
    for (const usuario of data.users) {
      if (usuario.email?.endsWith('@tienda-stock.test')) encontrados.set(usuario.email, usuario.id);
    }
    if (data.users.length < 200) break;
    page += 1;
  }
  return encontrados;
}

async function borrarDatosDePrueba() {
  const { data: perfiles, error: errorPerfiles } = await admin
    .from('users')
    .select('tenant_id')
    .like('email', '%@tienda-stock.test');
  if (errorPerfiles) fallar(`No se pudieron localizar los perfiles de prueba: ${errorPerfiles.message}`);

  const tenantIds = [...new Set((perfiles ?? []).map((perfil) => perfil.tenant_id))];
  if (tenantIds.length > 0) {
    const { error } = await admin.from('tenants').delete().in('id', tenantIds);
    if (error) fallar(`No se pudieron retirar las tiendas de prueba: ${error.message}`);
  }

  const { error: errorNombres } = await admin
    .from('tenants')
    .delete()
    .in('nombre_local', ['Tienda Alfa', 'Tienda Beta', 'Tienda Registro Lab']);
  if (errorNombres) fallar(`No se pudieron retirar las tiendas de prueba: ${errorNombres.message}`);

  const cuentas = await usuariosAuth();
  for (const id of cuentas.values()) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) fallar(`No se pudo retirar una cuenta de prueba: ${error.message}`);
  }
}

async function crearCuenta(persona) {
  const { data, error } = await admin.auth.admin.createUser({
    email: persona.email,
    password: env.LAB_PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) fallar(`No se pudo crear ${persona.email}: ${error?.message ?? 'sin usuario'}`);
  return data.user.id;
}

async function sembrar() {
  await borrarDatosDePrueba();

  for (const tienda of TIENDAS) {
    const duenoId = await crearCuenta(tienda.dueno);
    const { data: tenant, error: errorTenant } = await admin
      .from('tenants')
      .insert({ nombre_local: tienda.nombreLocal })
      .select('id')
      .single();
    if (errorTenant || !tenant) fallar(`No se pudo crear ${tienda.nombreLocal}: ${errorTenant?.message}`);

    const { error: errorAlta } = await admin
      .from('tenants')
      .update({ onboarding_completo: true })
      .eq('id', tenant.id);
    if (errorAlta) fallar(`No se pudo cerrar el alta de ${tienda.nombreLocal}: ${errorAlta.message}`);

    const { error: errorPrivado } = await admin
      .from('tenant_privado')
      .update({
        direccion: tienda.direccion,
        localidad: tienda.localidad,
        cuit: tienda.cuit,
        telefono: tienda.telefono,
        condicion_fiscal: tienda.condicionFiscal,
      })
      .eq('tenant_id', tenant.id);
    if (errorPrivado) fallar(`No se pudieron guardar los datos privados de ${tienda.nombreLocal}: ${errorPrivado.message}`);

    const { error: errorConfig } = await admin.from('tenant_config').insert({
      tenant_id: tenant.id,
      coeficiente_global: tienda.coeficiente,
    });
    if (errorConfig) fallar(`No se pudo crear la configuración de ${tienda.nombreLocal}: ${errorConfig.message}`);

    const { error: errorDueno } = await admin.from('users').insert({
      id: duenoId,
      tenant_id: tenant.id,
      email: tienda.dueno.email,
      nombre: tienda.dueno.nombre,
      apellido: tienda.dueno.apellido,
      rol: 'dueno',
    });
    if (errorDueno) fallar(`No se pudo vincular al dueño de ${tienda.nombreLocal}: ${errorDueno.message}`);

    for (const empleado of tienda.empleados) {
      const empleadoId = await crearCuenta(empleado);
      const { error } = await admin.from('users').insert({
        id: empleadoId,
        tenant_id: tenant.id,
        email: empleado.email,
        nombre: empleado.nombre,
        apellido: empleado.apellido,
        rol: 'empleado',
      });
      if (error) fallar(`No se pudo vincular a ${empleado.email}: ${error.message}`);
    }

    const { error: errorPrendas } = await admin.from('piezas').insert(
      tienda.prendas.map((prenda) => ({
        tenant_id: tenant.id,
        codigo: prenda.codigo,
        categoria: prenda.categoria,
        nombre_generico: prenda.nombre,
        color: prenda.color,
        talle: prenda.talle,
        precio_compra: prenda.compra,
        precio_venta: 0,
      }))
    );
    if (errorPrendas) fallar(`No se pudieron cargar las prendas de ${tienda.nombreLocal}: ${errorPrendas.message}`);
  }

  console.log('Semilla aplicada: 2 tiendas, 6 usuarios y 6 prendas ficticias.');
}

sembrar().catch((error) => {
  fallar(error instanceof Error ? error.message : 'La semilla falló.');
});
