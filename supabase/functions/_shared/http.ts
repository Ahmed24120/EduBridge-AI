/** Small HTTP helpers shared by the Edge Functions. */

export interface ApiError {
  code: string;
  message: string;
}

/** CORS headers. `allowedOrigins` comes from the ALLOWED_ORIGINS secret ("*" = any site). */
export function corsHeaders(request: Request, allowedOrigins: readonly string[]): Record<string, string> {
  const origin = request.headers.get('origin') ?? '';
  const allowAny = allowedOrigins.includes('*');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  if (allowAny) {
    headers['Access-Control-Allow-Origin'] = '*';
  } else if (allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return headers;
}

export function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function errorResponse(status: number, error: ApiError, headers: Record<string, string>): Response {
  return json({ error }, status, headers);
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Anonymous caller id for the rate limit: hash of (salt, day, IP).
 * The IP itself is never stored, and the hash changes every day.
 */
export async function clientHash(request: Request, salt: string, now: Date = new Date()): Promise<string> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const day = now.toISOString().slice(0, 10);
  return sha256Hex(`${salt}|${day}|${ip}`);
}

/** Reads a positive integer setting, or returns the default. */
export function intSetting(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** An unset or historical wildcard setting must never open public production CORS. */
export function deploymentOrigins(value: string): string[] {
  const origins = value.split(',').map(s=>s.trim()).filter(s=> {
    try {
      const url=new URL(s);
      return url.origin===s && (url.protocol==='https:' || (url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)));
    } catch {return false;}
  });
  return origins.length ? origins : ['https://edubridge-ai.pages.dev','http://localhost:4200','http://127.0.0.1:4200'];
}

/** Reject unknown browser origins before processing a body or consuming AI quota.
 * Non-browser clients remain subject to server quotas and payload validation. */
export function serveAllowed(request:Request, origins: readonly string[], handler:()=>Promise<Response>):Promise<Response>{
  const origin=request.headers.get('origin');
  if (origin!==null && !origins.includes(origin)) {
    return Promise.resolve(new Response(null,{status:403,headers:{Vary:'Origin'}}));
  }
  return handler();
}
