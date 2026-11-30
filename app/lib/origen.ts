export function origenSolicitud(request: Request) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '127.0.0.1:3000')
    .split(',')[0]
    .trim();
  if (host === 'localhost:3000' || host === '127.0.0.1:3000') return 'http://127.0.0.1:3000';
  return `http://${host}`;
}
