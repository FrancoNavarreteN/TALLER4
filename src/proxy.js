import { NextResponse } from "next/server";

// Solo mejora la navegación. La autorización real está en requireUser(), en cada ruta de la API.
export function proxy(request) {
  const isGuestAllowed = request.nextUrl.pathname === "/" && request.cookies.has("guest");
  if (request.cookies.has("session") || isGuestAllowed) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/", "/metas"] };
