import { NextResponse, type NextRequest } from "next/server";

const protectedPortals = ["/borrower", "/lender", "/admin", "/auditor"];

export function proxy(request: NextRequest) {
  const protectedPath = protectedPortals.some((path) =>
    request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`),
  );
  if (protectedPath && !request.cookies.has("trustlend_session")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/borrower/:path*", "/lender/:path*", "/admin/:path*", "/auditor/:path*"],
};
