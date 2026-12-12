"use server";

import { updateTag } from "next/cache";
import { createClient } from "@/utils/supabase/server";

export type Politica = { id: number; nombre: string };
export type SubPolitica = { id: number; politica_id: number; nombre: string };
export type Lugar = { id: number; nombre: string; sector_id: number | null; sector_nombre: string | null };

export async function obtenerPoliticasAction(): Promise<Politica[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sis_politicas")
    .select("id, nombre")
    .order("nombre");
  if (error) return [];
  return data ?? [];
}

export async function obtenerSubPoliticasAction(politica_id: number): Promise<SubPolitica[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sis_politicas_sub")
    .select("id, politica_id, nombre")
    .eq("politica_id", politica_id)
    .order("nombre");
  if (error) return [];
  return data ?? [];
}

export async function crearSubPoliticaAction(politica_id: number, nombre: string): Promise<SubPolitica | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sis_politicas_sub")
    .insert({ politica_id, nombre })
    .select("id, politica_id, nombre")
    .single();
  if (error) return null;
  updateTag("afiliados-catalogos");
  return data;
}

export async function obtenerLugaresAction(): Promise<Lugar[]> {
  const supabase = await createClient();
  const [lugaresRes, sectoresRes] = await Promise.all([
    supabase.from("lugares").select("id, nombre, sector_id").order("nombre"),
    supabase.from("sectores").select("id, nombre").order("nombre"),
  ]);

  const lugares = lugaresRes.data ?? [];
  const sectores = sectoresRes.data ?? [];
  const sectorMap = new Map(sectores.map((s: any) => [s.id, s.nombre]));

  return lugares.map((l: any) => ({
    id: l.id,
    nombre: l.nombre,
    sector_id: l.sector_id,
    sector_nombre: l.sector_id ? sectorMap.get(l.sector_id) || null : null,
  }));
}

export type Sector = { id: number; nombre: string };

export async function crearLugarAction(nombre: string, sector_id: number): Promise<Lugar | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lugares")
    .insert({ nombre: nombre.trim(), sector_id })
    .select("id, nombre, sector_id")
    .single();
  if (error) return null;
  if (!data) return null;

  // Resolve sector name
  const { data: sector } = await supabase.from("sectores").select("nombre").eq("id", sector_id).single();
  return {
    id: data.id,
    nombre: data.nombre,
    sector_id: data.sector_id,
    sector_nombre: sector?.nombre || null,
  };
}

export async function obtenerSectoresAction(): Promise<Sector[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sectores")
    .select("id, nombre");
  if (error) return [];
  
  const sectores = data ?? [];
  return sectores.sort((a, b) => {
    if (a.id === 0) return 1;
    if (b.id === 0) return -1;
    return a.id - b.id;
  });
}

export type Beneficio = { id: number; nombre: string };
export type Condicion = { id: number; nombre: string };

export async function crearPoliticaAction(nombre: string): Promise<Politica | null> {
  const supabase = await createClient();
  const { data: maxRow } = await supabase
    .from("sis_politicas")
    .select("id")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextId = (maxRow?.id ?? 0) + 1;
  const { data, error } = await supabase
    .from("sis_politicas")
    .insert({ id: nextId, nombre: nombre.trim() })
    .select("id, nombre")
    .single();
  if (error) return null;
  updateTag("afiliados-catalogos");
  return data;
}

export async function editarPoliticaAction(id: number, nombre: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("sis_politicas")
    .update({ nombre: nombre.trim() })
    .eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return !error;
}

export async function eliminarPoliticaAction(id: number) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("afiliados")
    .select("id", { count: "exact", head: true })
    .eq("politica_id", id);
  if (count && count > 0) {
    return { error: "No se puede eliminar el programa porque tiene afiliados asignados." };
  }

  const { error } = await supabase.from("sis_politicas").delete().eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return { error: error?.message };
}

export async function editarSubPoliticaAction(id: number, nombre: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("sis_politicas_sub")
    .update({ nombre: nombre.trim() })
    .eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return !error;
}

export async function eliminarSubPoliticaAction(id: number) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("afiliados")
    .select("id", { count: "exact", head: true })
    .eq("sub_politica_id", id);
  if (count && count > 0) {
    return { error: "No se puede eliminar el sub-programa porque tiene afiliados asignados." };
  }

  const { error } = await supabase.from("sis_politicas_sub").delete().eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return { error: error?.message };
}

export async function obtenerCondicionesAction(): Promise<Condicion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("condiciones")
    .select("id, nombre")
    .order("nombre");
  if (error) return [];
  return data ?? [];
}

export async function crearCondicionAction(nombre: string): Promise<Condicion | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("condiciones")
    .insert({ nombre: nombre.trim() })
    .select("id, nombre")
    .single();
  if (error) return null;
  return data;
}

export async function editarCondicionAction(id: number, nombre: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("condiciones")
    .update({ nombre: nombre.trim() })
    .eq("id", id);
  return !error;
}

export async function eliminarCondicionAction(id: number) {
  const supabase = await createClient();
  const { data: condicion } = await supabase
    .from("condiciones")
    .select("nombre")
    .eq("id", id)
    .maybeSingle();
  if (!condicion) return { error: "Condición no encontrada" };

  const { count } = await supabase
    .from("afiliados")
    .select("id", { count: "exact", head: true })
    .eq("condicion_especial", condicion.nombre);
  if (count && count > 0) {
    return { error: "No se puede eliminar la condición porque está asignada a afiliados." };
  }

  const { error } = await supabase.from("condiciones").delete().eq("id", id);
  return { error: error?.message };
}

export async function obtenerBeneficiosAction(): Promise<Beneficio[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("beneficios")
    .select("id, nombre")
    .order("nombre");
  if (error) return [];
  return data ?? [];
}

export async function crearBeneficioAction(nombre: string): Promise<Beneficio | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("beneficios")
    .insert({ nombre: nombre.trim() })
    .select("id, nombre")
    .single();
  if (error) return null;
  return data;
}

export async function crearSectorAction(nombre: string): Promise<Sector | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sectores")
    .insert({ nombre: nombre.trim() })
    .select("id, nombre")
    .single();
  if (error) return null;
  updateTag("afiliados-catalogos");
  return data;
}

export async function editarSectorAction(id: number, nombre: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("sectores").update({ nombre: nombre.trim() }).eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return !error;
}

export async function eliminarSectorAction(id: number) {
  const supabase = await createClient();
  const { count } = await supabase.from("lugares").select("id", { count: "exact", head: true }).eq("sector_id", id);
  if (count && count > 0) return { error: "No se puede eliminar el sector porque tiene lugares asignados." };
  
  const { error } = await supabase.from("sectores").delete().eq("id", id);
  if (!error) updateTag("afiliados-catalogos");
  return { error: error?.message };
}

export async function editarLugarAction(id: number, nombre: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("lugares").update({ nombre: nombre.trim() }).eq("id", id);
  return !error;
}

export async function eliminarLugarAction(id: number) {
  const supabase = await createClient();
  const { count } = await supabase.from("afiliados").select("id", { count: "exact", head: true }).eq("lugar_id", id);
  if (count && count > 0) return { error: "No se puede eliminar el lugar porque está asignado a afiliados." };

  const { error } = await supabase.from("lugares").delete().eq("id", id);
  return { error: error?.message };
}

export type PoliticaConSubs = {
  id: number;
  politica: string;
  subs: { id: number; nombre: string }[];
};

export async function obtenerPoliticasConSubsAction(): Promise<PoliticaConSubs[]> {
  const supabase = await createClient();
  const [polRes, subRes] = await Promise.all([
    supabase.from("sis_politicas").select("id, nombre").order("nombre"),
    supabase.from("sis_politicas_sub").select("id, politica_id, nombre").order("nombre"),
  ]);

  const politicas = polRes.data ?? [];
  const subs = subRes.data ?? [];

  return politicas.map((p: { id: number; nombre: string }) => ({
    id: p.id,
    politica: p.nombre,
    subs: subs
      .filter((s: { politica_id: number }) => s.politica_id === p.id)
      .map((s: { id: number; nombre: string }) => ({ id: s.id, nombre: s.nombre })),
  }));
}
