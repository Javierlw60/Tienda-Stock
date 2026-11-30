'use client';

import { useEffect, useState } from 'react';

interface Empleado {
  id: string;
  email: string;
  nombre: string;
  apellido: string;
  rol: 'dueno' | 'empleado';
  activo: boolean;
}

export default function EmpleadosPage() {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [form, setForm] = useState({ nombre: '', apellido: '', email: '' });
  const [editando, setEditando] = useState<string | null>(null);
  const [edicion, setEdicion] = useState({ nombre: '', apellido: '' });
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function cargar() {
    const res = await fetch('/api/employees');
    if (res.ok) {
      const data = await res.json();
      setEmpleados(data.empleados ?? []);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function alta(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    setCargando(true);
    const res = await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setCargando(false);
    if (!res.ok) {
      setError(data.error ?? 'No se pudo crear el empleado');
      return;
    }
    setOk(`Invitamos a ${form.nombre} ${form.apellido}. Va a recibir un correo para activar el acceso.`);
    setForm({ nombre: '', apellido: '', email: '' });
    cargar();
  }

  async function guardarEdicion(id: string) {
    setError(null);
    const res = await fetch('/api/employees', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...edicion }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'No se pudo editar');
      return;
    }
    setEditando(null);
    cargar();
  }

  async function cambiarActivo(empleado: Empleado) {
    setError(null);
    const res = await fetch('/api/employees', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: empleado.id, activo: !empleado.activo }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? 'No se pudo cambiar el estado');
      return;
    }
    cargar();
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Empleados</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Los empleados pueden cargar mercadería, ver stock, vender y gestionar devoluciones.
      </p>

      <form onSubmit={alta} className="mt-8 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold">Alta de empleado</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="empleado-nombre" className="block text-sm font-medium">Nombre</label>
            <input
              id="empleado-nombre"
              required
              placeholder="Nombre"
              autoComplete="given-name"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
            />
          </div>
          <div>
            <label htmlFor="empleado-apellido" className="block text-sm font-medium">Apellido</label>
            <input
              id="empleado-apellido"
              required
              placeholder="Apellido"
              autoComplete="family-name"
              value={form.apellido}
              onChange={(e) => setForm({ ...form, apellido: e.target.value })}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
            />
          </div>
          <div>
            <label htmlFor="empleado-email" className="block text-sm font-medium">Email</label>
            <input
              id="empleado-email"
              required
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 min-h-12 w-full rounded-xl border border-line bg-surface px-4 py-3"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-[#F0C9C9] bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        {ok && (
          <p role="status" className="mt-4 rounded-xl border border-line bg-ok-bg px-4 py-3 text-sm text-brand-ink">
            {ok}
          </p>
        )}
        <button
          type="submit"
          disabled={cargando}
          className="mt-4 min-h-12 rounded-xl bg-ink px-6 py-3 font-semibold text-white disabled:opacity-50"
        >
          {cargando ? 'Enviando…' : 'Invitar'}
        </button>
      </form>

      {/* Listado */}
      <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-6 py-4 font-medium">Nombre</th>
              <th className="px-6 py-4 font-medium">Email</th>
              <th className="px-6 py-4 font-medium">Rol</th>
              <th className="px-6 py-4 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {empleados.map((em) => (
              <tr key={em.id} className="border-b border-line last:border-0">
                <td className="px-6 py-4 font-medium">
                  {editando === em.id ? (
                    <span className="flex gap-2">
                      <input aria-label="Nombre" value={edicion.nombre} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} className="min-h-11 w-28 rounded-lg border border-line px-2" />
                      <input aria-label="Apellido" value={edicion.apellido} onChange={(e) => setEdicion({ ...edicion, apellido: e.target.value })} className="min-h-11 w-28 rounded-lg border border-line px-2" />
                      <button type="button" onClick={() => guardarEdicion(em.id)} className="min-h-11 px-2 font-medium text-brand-ink">Guardar</button>
                    </span>
                  ) : (
                    <span>
                      {em.nombre} {em.apellido}{' '}
                      {em.rol === 'empleado' && (
                        <button
                          type="button"
                          className="ml-2 inline-flex min-h-11 items-center text-sm text-brand-ink underline"
                          onClick={() => {
                            setEditando(em.id);
                            setEdicion({ nombre: em.nombre, apellido: em.apellido });
                          }}
                        >
                          Editar
                        </button>
                      )}
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 text-muted">{em.email}</td>
                <td className="px-6 py-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      em.rol === 'dueno'
                        ? 'bg-ok-bg text-brand-ink'
                        : 'bg-canvas text-ink'
                    }`}
                  >
                    {em.rol === 'dueno' ? 'Dueño' : 'Empleado'}
                  </span>
                </td>
                <td className="px-6 py-4">
                  {em.activo ? 'Activo' : 'Inactivo'}
                  {em.rol === 'empleado' && (
                    <button type="button" onClick={() => cambiarActivo(em)} className="ml-3 inline-flex min-h-11 items-center text-sm underline">
                      {em.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {empleados.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-muted">
                  Todavía no hay empleados cargados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
