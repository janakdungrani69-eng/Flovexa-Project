import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function isAuthOrProtectedPath(pathname: string): boolean {
  if (pathname === "/admin/manifest.webmanifest" || pathname === "/admin/sw.js") {
    return false;
  }

  return (
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname === "/checkout" ||
    pathname.startsWith("/checkout/") ||
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/seller" ||
    pathname.startsWith("/seller/")
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Fast path: public browsing routes & APIs bypass Supabase Auth round-trip completely
  if (!isAuthOrProtectedPath(pathname)) {
    return NextResponse.next({ request });
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));

  // Fast path when visitor has no auth cookie at all (avoid remote Supabase call)
  if (!hasAuthCookie) {
    if (pathname === "/checkout" || pathname.startsWith("/checkout/")) {
      const nextDestination = `${pathname}${request.nextUrl.search}`;
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", nextDestination);
      return NextResponse.redirect(loginUrl);
    }

    if (pathname === "/account" || pathname.startsWith("/account/")) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", "/account");
      return NextResponse.redirect(loginUrl);
    }

    if ((pathname === "/admin" || pathname.startsWith("/admin/")) && pathname !== "/admin/login") {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }

    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 1. Authenticated users (Customer, Seller, Admin)
  if (user) {
    // If already logged in, redirect away from signup/login pages to storefront or intended destination
    if (pathname === "/signup" || pathname === "/login") {
      const next = request.nextUrl.searchParams.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/store";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return response;
  }

  // 2. Visitors with stale/expired auth cookie
  if (pathname === "/checkout" || pathname.startsWith("/checkout/")) {
    const nextDestination = `${pathname}${request.nextUrl.search}`;
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", nextDestination);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/account" || pathname.startsWith("/account/")) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", "/account");
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname !== "/admin/login") {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|txt|xml)$).*)",
  ],
};
