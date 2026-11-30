export function Marca({ clara = false }: { clara?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${clara ? 'text-canvas' : 'text-ink'}`}>
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={clara ? '#3C3489' : '#1B1840'} />
        <path
          d="M16 8.4a1.8 1.8 0 0 1 1.8 1.8c0 .7-.4 1.2-.9 1.5M16.9 11.7v1.6M9 20.2l7-4.6 7 4.6M9 20.2h14"
          fill="none"
          stroke={clara ? '#F6F5FB' : '#E4E1F4'}
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Tienda-Stock
    </span>
  );
}
