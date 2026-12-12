"use client";

import { useQuery } from "@tanstack/react-query";
import { getUserDataAction } from "./actions";

export const USER_SESSION_QK = ["user-session-data"] as const;

export default function useUserData() {
  const { data, isPending } = useQuery({
    queryKey: USER_SESSION_QK,
    queryFn: () => getUserDataAction(),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
  });

  return {
    userId: data?.id || "",
    email: data?.email?.replace(/@.*$/, "") || "",
    nombres: data?.nombres || "",
    apellidos: data?.apellidos || "",
    rol: data?.rol || "",
    rol_id: data?.rol_id || null,
    cargando: isPending,
  };
}
