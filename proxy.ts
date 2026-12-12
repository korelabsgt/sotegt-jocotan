import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { supabase, response } = createClient(request);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtectedRoute = pathname.startsWith("/protected");
  const isAdminRoute = pathname.startsWith("/protected/admin");

  if (!user && isProtectedRoute) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (user && isAdminRoute) {
    const { data: profile } = await supabase
      .from("info_perfil")
      .select(
        `
        roles ( nombre )
      `,
      )
      .eq("user_id", user.id)
      .single();

    const rolNombre = (profile as any)?.roles?.nombre ?? "";
    const rolEnMayusculas = rolNombre.toUpperCase();

    if (
      pathname.startsWith("/protected/admin/configs") &&
      !rolEnMayusculas.includes("SUPER")
    ) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }

    if (
      !rolEnMayusculas.includes("ADMIN") &&
      !rolEnMayusculas.includes("SUPER")
    ) {
      return NextResponse.redirect(new URL("/unauthorized", request.url));
    }
  }

  if (user && pathname === "/") {
    return NextResponse.redirect(new URL("/protected", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
