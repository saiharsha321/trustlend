export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const hostHeader = request.headers.get("host")?.trim();
    const requestUrl = new URL(request.url);
    const expectedHost = forwardedHost || hostHeader || requestUrl.host;
    return parsedOrigin.host === expectedHost;
  } catch {
    return false;
  }
}

export function isUniqueViolation(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if ("code" in current && current.code === "23505") return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}
