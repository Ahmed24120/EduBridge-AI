/**
 * Minimal types for the Deno globals we use, so `tsc` can check the functions
 * from Node (Deno is not needed on the team's machines). Supabase runs them on Deno.
 */
declare namespace Deno {
  const env: { get(name: string): string | undefined };
  function serve(handler: (request: Request) => Response | Promise<Response>): unknown;
}

/** Only used by shared.test.ts (run by Vitest on Node) to compare the models copy. */
declare module 'node:fs' {
  export function readFileSync(path: URL, encoding: 'utf8'): string;
}
