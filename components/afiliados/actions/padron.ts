"use server";

import { createClient } from "@/utils/supabase/server";
import { obtenerConteoPadronAction } from "./afiliados";

export async function obtenerPadronAction(
  page: number = 1,
  pageSize: number = 50,
  searchTerm: string = ""
) {
  const supabase = await createClient();
  const trimmed = searchTerm.trim();

  let query = supabase
    .from("padron_tse")
    .select(
      "dpi, nombre_completo, genero",
      trimmed ? { count: "exact" } : undefined,
    );

  if (trimmed) {
    query = query.or(`nombre_completo.ilike.%${trimmed}%,dpi.ilike.%${trimmed}%`);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  query = query.range(from, to).order("nombre_completo", { ascending: true });

  const [{ data, error, count }, totalSinFiltro] = await Promise.all([
    query,
    trimmed ? Promise.resolve(0) : obtenerConteoPadronAction(),
  ]);

  if (error) {
    console.error("Error fetching padron:", error);
    throw new Error(error.message);
  }

  return {
    data: data || [],
    totalCount: trimmed ? count || 0 : totalSinFiltro,
  };
}
