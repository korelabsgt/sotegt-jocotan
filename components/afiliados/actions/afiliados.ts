"use server";

import { unstable_cache } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import supabaseAdmin from "@/utils/supabase/admin";
import { getUserDataAction } from "@/hooks/sesion/actions";
import { getConteosPorLiderMap } from "./usuarios";

const getCachedCatalogosAfiliados = unstable_cache(
  async () => {
    const [politicasRes, subPoliticasRes, sectoresRes] = await Promise.all([
      supabaseAdmin.from("sis_politicas").select("id, nombre"),
      supabaseAdmin.from("sis_politicas_sub").select("id, nombre"),
      supabaseAdmin.from("sectores").select("id, nombre"),
    ]);
    return {
      politicas: politicasRes.data || [],
      subPoliticas: subPoliticasRes.data || [],
      sectores: sectoresRes.data || [],
    };
  },
  ["afiliados-catalogos-v1"],
  { revalidate: 300, tags: ["afiliados-catalogos"] },
);

const getCachedConteoPadron = unstable_cache(
  async (): Promise<number> => {
    const { count, error } = await supabaseAdmin
      .from("padron_tse")
      .select("*", { count: "exact", head: true });

    if (error) {
      console.error("Error al obtener conteo del padrón:", error);
      return 0;
    }
    return count || 0;
  },
  ["padron-tse-count-v1"],
  { revalidate: 300, tags: ["padron-count"] },
);

export async function obtenerAfiliadosAction(liderId?: string) {
  const supabase = await createClient();

  let query = supabase.from("afiliados").select("*");

  if (liderId) {
    if (liderId === "SIN_LIDER") {
      query = query.is("lider_id", null);
    } else {
      query = query.eq("lider_id", liderId);
    }
  }

  const { data: afiliados, error } = await query.order("created_at", {
    ascending: true,
  });

  if (error) throw new Error(error.message);
  if (!afiliados) return [];

  const liderIds = [
    ...new Set(afiliados.map((a) => a.lider_id).filter((id) => id)),
  ];
  const lugarIds = [
    ...new Set(afiliados.map((a) => a.lugar_id).filter((id) => id)),
  ];

  // Ejecución en paralelo de las consultas de apoyo + catálogos cacheados
  const [perfilesRes, lugaresRes, catalogos] = await Promise.all([
    liderIds.length > 0
      ? supabase
          .from("info_perfil")
          .select("user_id, nombres, apellidos")
          .in("user_id", liderIds)
      : { data: [] },

    lugarIds.length > 0
      ? supabase.from("lugares").select("id, nombre, sector_id").in("id", lugarIds)
      : { data: [] },

    getCachedCatalogosAfiliados(),
  ]);

  const perfiles = perfilesRes.data || [];
  const lugares = lugaresRes.data || [];
  const { politicas, subPoliticas, sectores } = catalogos;

  const perfilMap = new Map(perfiles.map((p: any) => [p.user_id, p]));
  const lugarMap = new Map(lugares.map((l: any) => [l.id, l.nombre]));
  const lugarSectorMap = new Map(lugares.map((l: any) => [l.id, l.sector_id]));
  const sectorMap = new Map(sectores.map((s: any) => [s.id, s.nombre]));
  const politicaMap = new Map(politicas.map((p: any) => [p.id, p.nombre]));
  const subPoliticaMap = new Map(subPoliticas.map((sp: any) => [sp.id, sp.nombre]));

  return afiliados.map((afiliado: any) => {
    const perfilLider = afiliado.lider_id
      ? perfilMap.get(afiliado.lider_id)
      : null;

    const sectorId = afiliado.lugar_id ? lugarSectorMap.get(afiliado.lugar_id) : null;

    return {
      ...afiliado,
      lugar_nombre: afiliado.lugar_id
        ? lugarMap.get(afiliado.lugar_id) || null
        : null,
      sector_nombre: sectorId ? sectorMap.get(sectorId) || null : null,
      sector_id: sectorId || null,
      politica: afiliado.politica_id 
        ? politicaMap.get(afiliado.politica_id) 
        : afiliado.politica,
      sub_politica: afiliado.sub_politica_id
        ? subPoliticaMap.get(afiliado.sub_politica_id)
        : afiliado.sub_politica || null,
      lider_nombre: perfilLider
        ? `${perfilLider.nombres} ${perfilLider.apellidos}`
        : "Sin Líder",
      lider_email: "",
    };
  });
}

export type CelulaResumen = {
  liderId: string;
  lider: {
    id: string;
    nombres: string;
    apellidos: string;
    rol: string;
    email: string;
  } | null;
  totalMiembros: number;
};

export async function obtenerCelulasPaginadasAction({
  page = 1,
  pageSize = 10,
  searchTerm = "",
}: {
  page?: number;
  pageSize?: number;
  searchTerm?: string;
}): Promise<{
  items: CelulaResumen[];
  totalCelulas: number;
  page: number;
  pageSize: number;
}> {
  const session = await getUserDataAction();
  if (!session?.rol) {
    return { items: [], totalCelulas: 0, page: 1, pageSize };
  }

  const supabase = await createClient();
  const esAdminOSuper = ["ADMIN", "SUPER", "ADMINISTRADOR"].includes(
    session.rol.toUpperCase(),
  );
  const term = searchTerm.trim();

  const [perfilesRes, conteoMap, sinLiderCountRes, afiliadosMatchRes] =
    await Promise.all([
      supabase
        .from("info_perfil")
        .select("user_id, nombres, apellidos, roles ( nombre )")
        .order("nombres", { ascending: true }),
      getConteosPorLiderMap(supabase),
      esAdminOSuper
        ? supabase
            .from("afiliados")
            .select("id", { count: "exact", head: true })
            .is("lider_id", null)
        : Promise.resolve({ count: 0 }),
      term
        ? (() => {
            let q = supabase
              .from("afiliados")
              .select("lider_id")
              .or(
                `nombres.ilike.%${term}%,apellidos.ilike.%${term}%,dpi.ilike.%${term}%`,
              );
            if (!esAdminOSuper) {
              q = q.eq("lider_id", session.id);
            }
            return q;
          })()
        : Promise.resolve({ data: null }),
    ]);

  if (perfilesRes.error) throw new Error(perfilesRes.error.message);

  const perfiles = perfilesRes.data || [];
  const termLower = term.toLowerCase();

  let matchedLiderIdsFromAfiliados: Set<string> | null = null;
  if (term && afiliadosMatchRes.data) {
    matchedLiderIdsFromAfiliados = new Set(
      (afiliadosMatchRes.data as Array<{ lider_id: string | null }>).map(
        (r) => r.lider_id || "SIN_LIDER",
      ),
    );
  }

  const celulas: CelulaResumen[] = [];

  for (const p of perfiles as any[]) {
    const liderId = p.user_id as string;
    if (!esAdminOSuper && liderId !== session.id) continue;

    const totalMiembros = conteoMap.get(liderId)?.total || 0;
    if (totalMiembros === 0) continue;

    const fullName = `${p.nombres || ""} ${p.apellidos || ""}`.toLowerCase();
    if (
      term &&
      !fullName.includes(termLower) &&
      !matchedLiderIdsFromAfiliados?.has(liderId)
    ) {
      continue;
    }

    celulas.push({
      liderId,
      lider: {
        id: liderId,
        nombres: p.nombres || "",
        apellidos: p.apellidos || "",
        rol: p.roles?.nombre || "",
        email: "",
      },
      totalMiembros,
    });
  }

  celulas.sort((a, b) => b.totalMiembros - a.totalMiembros);

  const sinLiderTotal = sinLiderCountRes.count || 0;
  if (
    esAdminOSuper &&
    sinLiderTotal > 0 &&
    (!term || matchedLiderIdsFromAfiliados?.has("SIN_LIDER"))
  ) {
    celulas.push({
      liderId: "SIN_LIDER",
      lider: null,
      totalMiembros: sinLiderTotal,
    });
  }

  const totalCelulas = celulas.length;
  const safeSize = Math.max(pageSize, 1);
  const safePage = Math.max(
    1,
    Math.min(page, Math.max(1, Math.ceil(totalCelulas / safeSize))),
  );
  const start = (safePage - 1) * safeSize;

  return {
    items: celulas.slice(start, start + safeSize),
    totalCelulas,
    page: safePage,
    pageSize: safeSize,
  };
}

export async function obtenerConteoPadronAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 0;

  return getCachedConteoPadron();
}

export async function obtenerReligionesUnicasAction() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("afiliados")
    .select("religion");

  if (error) {
    console.error("Error al obtener religiones:", error);
    return [];
  }
  const uniq = Array.from(new Set(data.map((d: any) => d.religion).filter(Boolean)));
  return uniq.filter(r => r !== "Católico" && r !== "Evangélico");
}
