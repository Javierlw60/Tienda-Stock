function hostLocal(host: string) {
  return host === 'localhost'
    || host.startsWith('localhost:')
    || host === '127.0.0.1'
    || host.startsWith('127.0.0.1:')
    || host === '[::1]'
    || host.startsWith('[::1]:');
}

export function origenSolicitud(request: Request) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '127.0.0.1:3000')
    .split(',')[0]
    .trim();
  if (hostLocal(host)) {
    const puerto = host.startsWith('[::1]')
      ? (host.slice(5) || ':3000').slice(1)
      : (host.includes(':') ? host.slice(host.lastIndexOf(':') + 1) : '3000');
    return `http://127.0.0.1:${puerto || '3000'}`;
  }
  const proto = (request.headers.get('x-forwarded-proto') || 'http').split(',')[0].trim();
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}
