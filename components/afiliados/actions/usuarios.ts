"use server";

import { unstable_cache } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import supabaseAdmin from "@/utils/supabase/admin";
import { getUserDataAction } from "@/hooks/sesion/actions";

const getCachedUserEmailsRecord = unstable_cache(
  async (): Promise<Record<string, string>> => {
    try {
      const { data } = await supabaseAdmin.auth.admin.listUsers({
        perPage: 1000,
      });
      const users = data?.users || [];
      const record: Record<string, string> = {};
      for (const u of users) {
        if (u.id && u.email) {
          record[u.id] = u.email.replace(/@.*$/, "");
        }
      }
      return record;
    } catch {
      return {};
    }
  },
  ["usuarios-emails-map"],
  { revalidate: 120, tags: ["usuarios-emails"] },
);

export type ConteoLider = { total: number; titulares: number; familiares: number };

export async function getConteosPorLiderMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<Map<string, ConteoLider>> {
  const conteoMap = new Map<string, ConteoLider>();
  const rpcRes = await supabase.rpc("conteos_afiliados_por_lider");

  type RpcRow = {
    lider_id: string;
    total: number;
    titulares: number;
    familiares: number;
  };
  const rpcOk = !rpcRes.error && Array.isArray(rpcRes.data);

  if (rpcOk) {
    (rpcRes.data as RpcRow[]).forEach((row) => {
      if (row.lider_id) {
        conteoMap.set(row.lider_id, {
          total: Number(row.total) || 0,
          titulares: Number(row.titulares) || 0,
          familiares: Number(row.familiares) || 0,
        });
      }
    });
    return conteoMap;
  }

  const conteoRes = await supabase
    .from("afiliados")
    .select("lider_id, familiar_de");
  if (conteoRes.error) throw new Error(conteoRes.error.message);

  (conteoRes.data || []).forEach((row: any) => {
    if (row.lider_id) {
      const current = conteoMap.get(row.lider_id) || {
        total: 0,
        titulares: 0,
        familiares: 0,
      };
      current.total++;
      if (row.familiar_de) {
        current.familiares++;
      } else {
        current.titulares++;
      }
      conteoMap.set(row.lider_id, current);
    }
  });

  return conteoMap;
}

export async function listarUsuariosAction(rol_filtro?: string | string[]) {
  const supabase = await createClient();

  const queryPerfiles = supabase
    .from("info_perfil")
    .select(
      `
      user_id, 
      nombres, 
      apellidos, 
      activo, 
      rol_id,
      nivel_compromiso,
      roles!inner ( id, nombre )
    `,
    )
    .order("nombres", { ascending: true });

  let filtroPerfiles = queryPerfiles;

  if (rol_filtro) {
    if (Array.isArray(rol_filtro)) {
      filtroPerfiles = queryPerfiles.in("roles.nombre", rol_filtro);
    } else {
      filtroPerfiles = queryPerfiles.eq("roles.nombre", rol_filtro);
    }
  }

  const [perfilesRes, emailRecord, conteoMap] = await Promise.all([
    filtroPerfiles,
    getCachedUserEmailsRecord(),
    getConteosPorLiderMap(supabase),
  ]);

  if (perfilesRes.error) throw new Error(perfilesRes.error.message);

  const perfiles = perfilesRes.data || [];

  return perfiles.map((p: any) => ({
    id: p.user_id,
    email: emailRecord[p.user_id] || "",
    nombres: p.nombres,
    apellidos: p.apellidos,
    activo: p.activo,
    rol: p.roles?.nombre,
    rol_id: p.rol_id,
    nivel_compromiso: p.nivel_compromiso,
    conteoAfiliados: conteoMap.get(p.user_id)?.total || 0,
    conteoTitulares: conteoMap.get(p.user_id)?.titulares || 0,
    conteoFamiliares: conteoMap.get(p.user_id)?.familiares || 0,
  }));
}

export type LideresPaginadosParams = {
  rolGrupo: "LIDER" | "ADMIN";
  page?: number;
  pageSize?: number | "all";
  searchTerm?: string;
};

export async function listarLideresPaginadosAction({
  rolGrupo,
  page = 1,
  pageSize = 10,
  searchTerm = "",
}: LideresPaginadosParams) {
  const session = await getUserDataAction();
  if (!session?.rol) {
    return {
      items: [],
      totalRegistros: 0,
      totalFiltrados: 0,
      totalAfiliadosGeneral: 0,
      page: 1,
      pageSize,
    };
  }

  const supabase = await createClient();
  const rolesFiltro =
    rolGrupo === "LIDER"
      ? ["LIDER"]
      : session.rol === "SUPER"
        ? ["ADMINISTRADOR", "SUPER", "ADMIN"]
        : ["ADMIN", "ADMINISTRADOR"];

  const [perfilesRes, emailRecord, conteoMap] = await Promise.all([
    supabase
      .from("info_perfil")
      .select(
        `
        user_id,
        nombres,
        apellidos,
        activo,
        rol_id,
        nivel_compromiso,
        roles!inner ( id, nombre )
      `,
      )
      .in("roles.nombre", rolesFiltro)
      .order("nombres", { ascending: true }),
    getCachedUserEmailsRecord(),
    getConteosPorLiderMap(supabase),
  ]);

  if (perfilesRes.error) throw new Error(perfilesRes.error.message);

  const perfiles = perfilesRes.data || [];

  let totalAfiliadosGeneral = 0;
  const todos = perfiles.map((p: any) => {
    const conteo = conteoMap.get(p.user_id);
    const total = conteo?.total || 0;
    totalAfiliadosGeneral += total;
    return {
      id: p.user_id as string,
      email: emailRecord[p.user_id] || "",
      nombres: (p.nombres || "") as string,
      apellidos: (p.apellidos || "") as string,
      activo: Boolean(p.activo),
      rol: (p.roles?.nombre || "") as string,
      rol_id: p.rol_id as number,
      nivel_compromiso: p.nivel_compromiso as
        | "bajo"
        | "medio"
        | "alto"
        | null
        | undefined,
      conteoAfiliados: total,
      conteoTitulares: conteo?.titulares || 0,
      conteoFamiliares: conteo?.familiares || 0,
    };
  });

  // Ordenar: usuario en sesión primero (si aplica), luego mayor conteo
  todos.sort((a, b) => {
    if (a.id === session.id) return -1;
    if (b.id === session.id) return 1;
    return (b.conteoAfiliados || 0) - (a.conteoAfiliados || 0);
  });

  const term = searchTerm.trim().toLowerCase();
  const filtrados = term
    ? todos.filter((l) => {
        const fullName = `${l.nombres} ${l.apellidos}`.toLowerCase();
        return fullName.includes(term) || l.email.toLowerCase().includes(term);
      })
    : todos;

  const totalRegistros = todos.length;
  const totalFiltrados = filtrados.length;

  const effectiveSize =
    pageSize === "all" ? Math.max(totalFiltrados, 1) : Math.max(pageSize, 1);
  const safePage = Math.max(
    1,
    Math.min(page, Math.max(1, Math.ceil(totalFiltrados / effectiveSize))),
  );
  const startIndex = (safePage - 1) * effectiveSize;
  const items =
    pageSize === "all"
      ? filtrados
      : filtrados.slice(startIndex, startIndex + effectiveSize);

  return {
    items,
    totalRegistros,
    totalFiltrados,
    totalAfiliadosGeneral,
    page: safePage,
    pageSize,
  };
}
