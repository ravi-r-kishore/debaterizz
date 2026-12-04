// T-180: the one place CORS headers are made for Edge Functions. Fails closed: an origin that is not
// in ALLOWED_ORIGIN (comma list) gets no Access-Control-Allow-Origin header. Never a wildcard.
export function corsHeaders(requestOrigin: string | null, allowedOrigins: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  const allowed = (allowedOrigins ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '' && s !== '*');
  if (requestOrigin && allowed.includes(requestOrigin)) {
    headers['Access-Control-Allow-Origin'] = requestOrigin;
  }
  return headers;
}

// Per-request helpers: `preflight` answers OPTIONS, `reply` sends JSON with the right headers.
export function responders(req: Request, allowedOrigins: string | undefined) {
  const cors = corsHeaders(req.headers.get('Origin'), allowedOrigins);
  return {
    preflight: () => new Response(null, { status: 204, headers: cors }),
    reply: (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } }),
  };
}
