"use server";

import type { UserRPCData } from "@/hooks/sesion/actions";
import { getUserDataAction } from "@/hooks/sesion/actions";
import { obtenerConfiguracionAction } from "@/components/dashboard/actions/configuracion";
import { obtenerConteoPadronAction } from "./afiliados";

export type AfiliacionVerDashboardPayload = {
  session: UserRPCData;
  config: Awaited<ReturnType<typeof obtenerConfiguracionAction>>;
  conteoPadron: number;
};

export async function loadAfiliacionVerDashboardAction(): Promise<AfiliacionVerDashboardPayload | null> {
  const session = await getUserDataAction();
  if (!session?.rol) {
    return null;
  }

  const [config, conteoPadron] = await Promise.all([
    obtenerConfiguracionAction(),
    obtenerConteoPadronAction(),
  ]);

  return {
    session,
    config,
    conteoPadron,
  };
}
