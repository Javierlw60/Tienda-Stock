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
  const [form, setForm] = useState({ nombre: '', apellido: '', email: '', password: '' });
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
    setOk(`Empleado ${form.nombre} ${form.apellido} creado`);
    setForm({ nombre: '', apellido: '', email: '', password: '' });
    cargar();
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Empleados</h1>
      <p className="mt-1 text-slate-600">
        Los empleados pueden cargar mercadería, ver stock, vender y gestionar devoluciones.
      </p>

      {/* Alta */}
      <form
        onSubmit={alta}
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-6"
      >
        <h2 className="text-lg font-semibold">Alta de empleado</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            required
            placeholder="Nombre"
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
          <input
            required
            placeholder="Apellido"
            value={form.apellido}
            onChange={(e) => setForm({ ...form, apellido: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder="Contraseña (mín. 8)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="rounded-xl border border-slate-300 px-4 py-3 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        {error && (
          <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {ok && (
          <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            ✅ {ok}
          </p>
        )}
        <button
          type="submit"
          disabled={cargando}
          className="mt-4 rounded-xl bg-slate-900 px-8 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
        >
          {cargando ? 'Creando…' : 'Dar de alta'}
        </button>
      </form>

      {/* Listado */}
      <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-6 py-4 font-medium">Nombre</th>
              <th className="px-6 py-4 font-medium">Email</th>
              <th className="px-6 py-4 font-medium">Rol</th>
              <th className="px-6 py-4 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody>
            {empleados.map((em) => (
              <tr key={em.id} className="border-b border-slate-100 last:border-0">
                <td className="px-6 py-4 font-medium">
                  {em.nombre} {em.apellido}
                </td>
                <td className="px-6 py-4 text-slate-600">{em.email}</td>
                <td className="px-6 py-4">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      em.rol === 'dueno'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {em.rol === 'dueno' ? 'Dueño' : 'Empleado'}
                  </span>
                </td>
                <td className="px-6 py-4">
                  {em.activo ? '✅ Activo' : '⛔ Inactivo'}
                </td>
              </tr>
            ))}
            {empleados.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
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
