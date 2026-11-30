import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_OPEN } from "@/lib/demo";

// Runs before every page: keeps the session fresh and sends signed-out
// visitors to the login page. Real access control lives in the database rules.
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // A sign-in coming back from Google. If it lands anywhere other than the
  // callback (Supabase falls back to the site's home address), send it there.
  if (path !== "/auth/callback" && request.nextUrl.searchParams.has("code") && !request.nextUrl.searchParams.has("open")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }
  if (path === "/auth/callback") return NextResponse.next({ request });
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  const { data } = await supabase.auth.getUser();
  if (!data.user && DEMO_OPEN && !request.nextUrl.pathname.startsWith("/login")) {
    // Demo mode: give the visitor an anonymous session instead of the login page.
    const { data: anon } = await supabase.auth.signInAnonymously();
    if (anon.user) return response;
  }
  if (!data.user && !request.nextUrl.pathname.startsWith("/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
