"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Heart,
  User,
  Phone,
  MessageCircle,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import type { Afiliado, Lider } from "./esquemas";
import {
  obtenerAfiliadosAction,
  obtenerCelulasPaginadasAction,
  type CelulaResumen,
} from "./actions/afiliados";
import { toast } from "react-toastify";

interface Props {
  searchTerm: string;
  rolUsuarioSesion?: string;
}

const ENCABEZADO_EXCEL = [
  "No.",
  "Nombres",
  "Apellidos",
  "DPI",
  "Padrón",
  "Teléfono",
  "Teléfono 2",
  "Teléfono 3",
  "Edad",
  "Sexo",
  "Empadronado",
  "Líder",
  "Ubicación",
  "Sector",
  "Programa de Interés",
  "Religión",
  "Condición Especial",
  "Fecha de Registro",
];

function calcularEdad(fechaNacimiento: string) {
  if (!fechaNacimiento) return "—";
  const hoy = new Date();
  const nacimiento = new Date(fechaNacimiento);
  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const mes = hoy.getMonth() - nacimiento.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) {
    edad--;
  }
  return `${edad} años`;
}

function generarLinkWhatsapp(telefono: string) {
  if (!telefono) return "#";
  const numeroLimpio = telefono.replace(/\D/g, "");
  const numeroFinal =
    numeroLimpio.length === 8 ? `502${numeroLimpio}` : numeroLimpio;
  return `https://wa.me/${numeroFinal}`;
}

function timestampArchivo() {
  const ts = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${ts.getFullYear()}${pad(ts.getMonth() + 1)}${pad(ts.getDate())}-${pad(ts.getHours())}${pad(ts.getMinutes())}`;
}

function ordenarMiembrosCelula(list: Afiliado[]) {
  const liderRow = list.find((a) => !!a.es_lider) ?? list[0];
  const titulares = list.filter(
    (a) => !a.familiar_de && a.id !== liderRow?.id,
  );
  const familiaresPorTitular = new Map<string, Afiliado[]>();
  list.forEach((a) => {
    if (a.familiar_de) {
      if (!familiaresPorTitular.has(a.familiar_de)) {
        familiaresPorTitular.set(a.familiar_de, []);
      }
      familiaresPorTitular.get(a.familiar_de)!.push(a);
    }
  });

  const todosOrdenados: Array<{
    afiliado: Afiliado;
    tipo: "lider" | "familiar" | "miembro";
    depth: number;
  }> = [];

  if (liderRow) {
    todosOrdenados.push({ afiliado: liderRow, tipo: "lider", depth: 0 });
    familiaresPorTitular.get(liderRow.id)?.forEach((fam) => {
      todosOrdenados.push({ afiliado: fam, tipo: "familiar", depth: 1 });
    });
  }
  titulares.forEach((titular) => {
    todosOrdenados.push({ afiliado: titular, tipo: "miembro", depth: 0 });
    familiaresPorTitular.get(titular.id)?.forEach((fam) => {
      todosOrdenados.push({ afiliado: fam, tipo: "familiar", depth: 1 });
    });
  });

  return todosOrdenados;
}

function construirFilasGrupo(
  list: Afiliado[],
  lider: { nombres: string; apellidos: string } | null,
) {
  const ordenados = ordenarMiembrosCelula(list).map((x) => x.afiliado);
  return ordenados.map((a, idx) => [
    idx + 1,
    a.nombres,
    a.apellidos,
    a.dpi || "—",
    a.no_padron || "—",
    a.telefono || "—",
    a.telefono2 || "—",
    a.telefono3 || "—",
    calcularEdad(a.nacimiento),
    a.sexo === "M" ? "Masculino" : "Femenino",
    a.empadronado ? "Sí" : "No",
    lider ? `${lider.nombres} ${lider.apellidos}` : "Sin Líder",
    a.lugar_nombre || "—",
    a.sector_nombre || "—",
    a.politica || "—",
    a.religion || "—",
    a.condicion_especial || "—",
    new Date(a.created_at).toLocaleDateString("es-GT"),
  ]);
}

function CelulaAccordionItem({
  celula,
  isOpen,
  onToggle,
  searchTerm,
}: {
  celula: CelulaResumen;
  isOpen: boolean;
  onToggle: () => void;
  searchTerm: string;
}) {
  const queryClient = useQueryClient();
  const [exportando, setExportando] = useState(false);

  const { data: miembros = [], isPending } = useQuery({
    queryKey: ["afiliados-lider", celula.liderId],
    queryFn: () => obtenerAfiliadosAction(celula.liderId),
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  });

  const nombreLider = celula.lider
    ? `${celula.lider.nombres} ${celula.lider.apellidos}`
    : "Miembros sin Líder asignado";

  const colorClase = celula.lider
    ? celula.lider.rol === "SUPER" ||
      celula.lider.rol === "ADMINISTRADOR" ||
      celula.lider.rol === "ADMIN"
      ? "bg-indigo-50 border-indigo-200"
      : "bg-gray-50 border-gray-200"
    : "bg-red-50 border-red-200";

  const miembrosOrdenados = useMemo(() => {
    if (!isOpen) return [];
    const ordenados = ordenarMiembrosCelula(miembros as Afiliado[]);
    const term = searchTerm.trim().toLowerCase();
    if (!term) return ordenados;
    if (nombreLider.toLowerCase().includes(term)) return ordenados;

    return ordenados.filter(({ afiliado }) => {
      const fullName = `${afiliado.nombres} ${afiliado.apellidos}`.toLowerCase();
      const dpi = afiliado.dpi || "";
      return fullName.includes(term) || dpi.includes(term);
    });
  }, [isOpen, miembros, searchTerm, nombreLider]);

  const exportarExcelCelula = async () => {
    setExportando(true);
    try {
      const cached = queryClient.getQueryData<Afiliado[]>([
        "afiliados-lider",
        celula.liderId,
      ]);
      const list =
        cached ?? (await obtenerAfiliadosAction(celula.liderId));
      if (!cached) {
        queryClient.setQueryData(["afiliados-lider", celula.liderId], list);
      }

      const wb = XLSX.utils.book_new();
      const nombreHoja = (celula.lider
        ? `${celula.lider.nombres} ${celula.lider.apellidos}`
        : "Sin Lider"
      ).slice(0, 31);
      const filas = [
        ENCABEZADO_EXCEL,
        ...construirFilasGrupo(list as Afiliado[], celula.lider),
      ];
      const ws = XLSX.utils.aoa_to_sheet(filas);
      XLSX.utils.book_append_sheet(wb, ws, nombreHoja);
      const nombreBase = celula.lider
        ? `celula-${celula.lider.nombres.toLowerCase().replace(/\s+/g, "-")}`
        : "celula-sin-lider";
      XLSX.writeFile(wb, `${nombreBase}-${timestampArchivo()}.xlsx`);
    } catch {
      toast.error("No se pudo exportar el Excel de esta célula.");
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="border rounded-lg shadow-sm overflow-hidden bg-white">
      <div
        className={`flex justify-between items-center px-4 py-3 cursor-pointer ${colorClase} gap-2`}
        onClick={onToggle}
      >
        <h3 className="text-base font-bold text-gray-800 flex-1 min-w-0">
          Célula de:{" "}
          <span className="text-blue-700 uppercase">
            {nombreLider} ({celula.totalMiembros})
          </span>
        </h3>
        <div
          className="flex items-center gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={exportando}
            onClick={() => void exportarExcelCelula()}
            className="flex items-center gap-1 text-[10px] font-bold text-green-700 hover:bg-green-100 px-2 py-1 rounded-md transition-colors border border-green-200 bg-green-50"
            title="Descargar Excel de esta célula"
          >
            {exportando ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3 h-3" />
            )}
            Excel
          </button>
          <ChevronDown
            onClick={onToggle}
            className={`h-5 w-5 text-gray-600 transition-transform cursor-pointer ${isOpen ? "rotate-180" : ""}`}
          />
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-gray-100">
          {isPending ? (
            <div className="flex items-center justify-center py-6 gap-2 text-xs font-bold text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              Cargando miembros de la célula...
            </div>
          ) : miembrosOrdenados.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-500">
              No se encontraron miembros coincidentes en esta célula.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full bg-white text-xs">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      No.
                    </th>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      Nombre
                    </th>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      DPI
                    </th>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      Teléfono
                    </th>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      Edad
                    </th>
                    <th className="px-4 py-2 text-left font-bold text-gray-600 uppercase">
                      Ubicación
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {miembrosOrdenados.map(({ afiliado, tipo, depth }, index) => (
                    <tr
                      key={afiliado.id}
                      className={`uppercase ${
                        tipo === "lider"
                          ? "bg-orange-50 hover:bg-orange-100"
                          : tipo === "familiar"
                            ? "bg-purple-50/50 hover:bg-purple-100/80"
                            : "bg-blue-50/40 hover:bg-blue-100/60"
                      }`}
                    >
                      <td
                        className={`px-4 py-2 whitespace-nowrap ${depth > 0 ? "pl-12" : ""}`}
                      >
                        {tipo === "lider" ? (
                          <span className="flex items-center gap-1 text-orange-600 font-black">
                            <Crown className="w-3 h-3" /> {index + 1}
                          </span>
                        ) : tipo === "familiar" ? (
                          <span className="flex items-center gap-1 text-purple-600 font-black">
                            <Heart className="w-3 h-3" /> {index + 1}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-blue-600 font-black">
                            <User className="w-3 h-3" /> {index + 1}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-4 py-2 whitespace-nowrap font-bold ${
                          tipo === "lider"
                            ? "text-orange-800"
                            : tipo === "familiar"
                              ? "text-purple-800"
                              : "text-blue-800"
                        }`}
                      >
                        {afiliado.nombres} {afiliado.apellidos}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap font-mono">
                        {afiliado.dpi || "—"}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono">
                            {afiliado.telefono || "—"}
                          </span>
                          {afiliado.telefono && (
                            <div className="flex items-center gap-1 shrink-0">
                              <a
                                href={`tel:+502${afiliado.telefono.replace(/\D/g, "")}`}
                                onClick={(e) => e.stopPropagation()}
                                className="p-1 text-blue-600 hover:underline rounded transition-colors"
                                title="Llamar"
                              >
                                <Phone className="w-3.5 h-3.5 fill-current" />
                              </a>
                              <a
                                href={generarLinkWhatsapp(afiliado.telefono)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="p-1 text-green-600 hover:underline rounded transition-colors"
                                title="WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap font-bold">
                        {calcularEdad(afiliado.nacimiento)}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-bold text-gray-800">
                            {afiliado.lugar_nombre || "—"}
                          </span>
                          {afiliado.sector_nombre && (
                            <span className="text-[10px] text-gray-500 uppercase font-medium mt-0.5">
                              Sector: {afiliado.sector_nombre}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AfiliadosGeneral({
  searchTerm,
  rolUsuarioSesion = "",
}: Props) {
  const [liderAbiertoId, setLiderAbiertoId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
  const [exportando, setExportando] = useState(false);

  const esAdminOSuper = ["ADMIN", "SUPER", "ADMINISTRADOR"].includes(
    rolUsuarioSesion.toUpperCase(),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
    setLiderAbiertoId(null);
  }, [debouncedSearch, pageSize]);

  const { data, isPending, isFetching } = useQuery({
    queryKey: ["celulas-paginadas", page, pageSize, debouncedSearch],
    queryFn: () =>
      obtenerCelulasPaginadasAction({
        page,
        pageSize,
        searchTerm: debouncedSearch,
      }),
    placeholderData: (prev) => prev,
    staleTime: 60 * 1000,
  });

  const celulas = data?.items ?? [];
  const totalCelulas = data?.totalCelulas ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCelulas / pageSize));

  // Excel general MULTI-HOJA — solo ADMIN/SUPER, carga bajo demanda
  const exportarExcelGeneral = async () => {
    setExportando(true);
    try {
      const todos = (await obtenerAfiliadosAction()) as Afiliado[];
      if (!todos.length) {
        toast.info("No hay miembros registrados para exportar.");
        return;
      }

      const grupos = new Map<
        string,
        { nombre: string; list: Afiliado[]; liderObj: { nombres: string; apellidos: string } | null }
      >();

      for (const a of todos) {
        const key = a.lider_id || "SIN_LIDER";
        if (!grupos.has(key)) {
          const liderNombre = a.lider_nombre || "Sin Lider";
          grupos.set(key, {
            nombre: liderNombre,
            list: [],
            liderObj: a.lider_id
              ? { nombres: liderNombre, apellidos: "" }
              : null,
          });
        }
        grupos.get(key)!.list.push(a);
      }

      const wb = XLSX.utils.book_new();
      const usados = new Set<string>();
      grupos.forEach(({ nombre, list, liderObj }) => {
        let base = nombre.slice(0, 31).trim() || "Sin Lider";
        let nombreHoja = base;
        let suffix = 2;
        while (usados.has(nombreHoja)) {
          const sufStr = ` (${suffix++})`;
          nombreHoja = base.slice(0, 31 - sufStr.length) + sufStr;
        }
        usados.add(nombreHoja);

        const filas = [ENCABEZADO_EXCEL, ...construirFilasGrupo(list, liderObj)];
        const ws = XLSX.utils.aoa_to_sheet(filas);
        XLSX.utils.book_append_sheet(wb, ws, nombreHoja);
      });

      XLSX.writeFile(wb, `miembros-general-${timestampArchivo()}.xlsx`);
    } catch {
      toast.error("No se pudo generar el Excel general.");
    } finally {
      setExportando(false);
    }
  };

  if (isPending && !data) {
    return (
      <div className="space-y-4 animate-pulse mt-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="border rounded-lg shadow-sm">
            <div className="flex justify-between items-center p-4 bg-gray-100/50 rounded-lg">
              <div className="h-5 bg-gray-200 rounded w-1/3"></div>
              <div className="h-5 bg-gray-200 rounded w-5"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (celulas.length === 0) {
    return (
      <div className="text-center text-gray-500 mt-8 border rounded-lg p-4 bg-white">
        No se encontraron miembros.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1 py-2 flex-wrap gap-2">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-orange-700">
            <Crown className="w-3.5 h-3.5 text-orange-500" /> Líder
          </span>
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-purple-700">
            <Heart className="w-3.5 h-3.5 text-purple-500" /> Familiar
          </span>
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-blue-700">
            <User className="w-3.5 h-3.5 text-blue-500" /> Afiliado
          </span>
          {isFetching && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Actualizando...
            </span>
          )}
        </div>

        {esAdminOSuper && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exportando}
            onClick={() => void exportarExcelGeneral()}
            className="gap-2 font-bold border-green-200 bg-green-50/70 text-green-900 hover:bg-green-100 text-xs"
          >
            {exportando ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
            )}
            Excel General (por célula)
          </Button>
        )}
      </div>

      <div className={`space-y-3 transition-opacity ${isFetching ? "opacity-75" : "opacity-100"}`}>
        {celulas.map((celula) => (
          <CelulaAccordionItem
            key={celula.liderId}
            celula={celula}
            isOpen={liderAbiertoId === celula.liderId}
            onToggle={() =>
              setLiderAbiertoId((prev) =>
                prev === celula.liderId ? null : celula.liderId,
              )
            }
            searchTerm={debouncedSearch}
          />
        ))}
      </div>

      {/* Paginación */}
      <div className="flex flex-col md:flex-row items-center justify-center gap-6 mt-6 pb-2">
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            className="w-10 h-10 rounded-lg border-gray-200 hover:bg-blue-50 text-blue-600 transition-all shadow-sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="bg-white px-4 py-2 rounded-lg border border-gray-100 shadow-sm min-w-[120px] text-center">
            <span className="text-sm font-black text-gray-900">
              {page} / {totalPages}
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-10 h-10 rounded-lg border-gray-200 hover:bg-blue-50 text-blue-600 transition-all shadow-sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg border border-gray-100 shadow-sm">
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="text-sm font-black outline-none bg-transparent cursor-pointer uppercase text-blue-600 focus:ring-0"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>
    </div>
  );
}
