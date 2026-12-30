/* Respuestas JSON y CORS para las Edge Functions. */

export function origenesPermitidos(): string[] {
  const cfg = Deno.env.get("ALLOWED_ORIGINS") || "https://cbeybas19-ai.github.io";
  return cfg.split(",").map((s) => s.trim()).filter(Boolean);
}

export function cabecerasCors(req: Request): Record<string, string> {
  const origen = req.headers.get("origin") || "";
  const lista = origenesPermitidos();
  const permitido = origen && lista.includes(origen) ? origen : "";
  return {
    "Vary": "Origin",
    "Access-Control-Allow-Origin": permitido,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
  };
}

export function respuestaJson(datos: unknown, estado: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...cors,
    },
  });
}
