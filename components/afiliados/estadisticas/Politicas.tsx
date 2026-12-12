"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LabelList,
  Cell,
} from "recharts";
import { useState, useEffect, useMemo } from "react";
import type { Afiliado } from "../esquemas";
import {
  obtenerPoliticasConSubsAction,
  type PoliticaConSubs,
} from "../forms/afiliados/catalogos";

const COLORES_SUB = [
  "#6366f1", "#ec4899", "#f59e0b", "#10b981", "#8b5cf6",
  "#06b6d4", "#f97316", "#84cc16", "#ef4444", "#14b8a6",
];

interface Props {
  afiliados: Afiliado[];
}

type ChartDatum = { name: string; value: number; color: string };

function MiniPolitica({
  titulo,
  subtitulo,
  datos,
  total,
}: {
  titulo: string;
  subtitulo?: string;
  datos: ChartDatum[];
  total: number;
}) {
  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: ChartDatum; value: number }[] }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white border border-gray-200 rounded-lg px-4 py-3 shadow-xl text-xs z-50">
          <p className="font-black text-gray-800 mb-1 uppercase text-sm">{payload[0].payload.name}</p>
          <p className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: payload[0].payload.color }}
            />
            <strong className="text-xl text-gray-900">{payload[0].value}</strong>
            <span className="text-gray-400">
              ({total > 0 ? ((payload[0].value / total) * 100).toFixed(0) : 0}%)
            </span>
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-white border rounded-xl p-5 shadow-sm flex flex-col w-full">
      <h5 className="text-sm font-black text-gray-700 uppercase mb-1">
        {titulo}
      </h5>
      {subtitulo && (
        <p className="text-[10px] text-indigo-500 font-bold uppercase mb-1">{subtitulo}</p>
      )}
      <p className="text-xs text-gray-400 font-bold mb-3">
        Total: {total}
      </p>

      <div className="w-full h-[200px] md:h-[320px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={datos}
            margin={{ top: 20, right: 10, left: -20, bottom: 5 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#f0f0f0"
            />
            <XAxis
              dataKey="name"
              tick={false}
              axisLine={false}
              tickLine={false}
              interval={0}
              height={10}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#9ca3af" }}
              allowDecimals={false}
            />
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ fill: "#f9fafb", radius: 6 }}
            />
            <Bar dataKey="value" barSize={32} radius={[6, 6, 0, 0]}>
              {datos.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
              <LabelList
                dataKey="value"
                position="top"
                fontSize={12}
                fontWeight="900"
                fill="#374151"
                formatter={(v: number) => (v > 0 ? v : "")}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 border-t pt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {datos.map((d, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: d.color }}
            />
            <span className="text-gray-600 flex-1 leading-tight">{d.name}</span>
            <span className="font-black text-gray-800">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Politicas({ afiliados }: Props) {
  const [catalogo, setCatalogo] = useState<PoliticaConSubs[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    obtenerPoliticasConSubsAction()
      .then(setCatalogo)
      .finally(() => setCargando(false));
  }, []);

  const { resumenProgramas, chartDataMap, sinDefinir } = useMemo(() => {
    const politicaNombrePorId = new Map(catalogo.map((c) => [c.id, c.politica]));
    const subNombrePorId = new Map<number, string>();
    catalogo.forEach((c) =>
      c.subs.forEach((s) => subNombrePorId.set(s.id, s.nombre)),
    );

    const conteo: Record<string, Record<string, number>> = {};
    let sinDefinir = 0;

    afiliados.forEach((af) => {
      const politica =
        af.politica ||
        (af.politica_id ? politicaNombrePorId.get(af.politica_id) : null) ||
        null;

      if (!politica) {
        sinDefinir++;
        return;
      }

      const sub =
        af.sub_politica ||
        (af.sub_politica_id ? subNombrePorId.get(af.sub_politica_id) : null) ||
        "Sin sub-programa";

      if (!conteo[politica]) conteo[politica] = {};
      conteo[politica][sub] = (conteo[politica][sub] || 0) + 1;
    });

    const chartDataMap: Record<string, { datos: ChartDatum[]; total: number }> = {};

    catalogo.forEach((pol) => {
      const subsFromDB =
        pol.subs.length > 0
          ? pol.subs.map((s) => s.nombre)
          : ["Sin sub-programa"];
      const conteoForPol = conteo[pol.politica] || {};

      const extraSubs = Object.keys(conteoForPol).filter(
        (s) => !subsFromDB.includes(s),
      );
      const allSubs = [...subsFromDB, ...extraSubs];

      let total = 0;
      const datos = allSubs.map((sub, i) => {
        const value = conteoForPol[sub] || 0;
        total += value;
        return { name: sub, value, color: COLORES_SUB[i % COLORES_SUB.length] };
      });

      chartDataMap[pol.politica] = { datos, total };
    });

    let totalGeneral = 0;
    const resumenProgramas = catalogo.map((pol, i) => {
      const value = chartDataMap[pol.politica]?.total ?? 0;
      totalGeneral += value;
      return {
        name: pol.politica,
        value,
        color: COLORES_SUB[i % COLORES_SUB.length],
      };
    });

    return { resumenProgramas, chartDataMap, sinDefinir };
  }, [afiliados, catalogo]);

  if (cargando) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-sm text-gray-300 font-bold uppercase animate-pulse">
          Cargando programas...
        </p>
      </div>
    );
  }

  if (catalogo.length === 0) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-sm text-gray-400 font-bold uppercase">
          No hay programas de interés configurados
        </p>
      </div>
    );
  }

  const totalGeneral = resumenProgramas.reduce((acc, d) => acc + d.value, 0);

  return (
    <div className="w-full flex flex-col gap-6">
      <MiniPolitica
        titulo="Programas de Interés"
        subtitulo="Resumen general por programa"
        datos={resumenProgramas}
        total={totalGeneral}
      />

      <div className="flex flex-col gap-2">
        <h4 className="text-base font-black text-gray-800 uppercase">
          Desglose por Sub-programas
        </h4>
        <p className="text-xs text-gray-500">
          Detalle de afiliados por sub-programa dentro de cada programa
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 w-full">
        {catalogo.map((pol) => {
          const data = chartDataMap[pol.politica] || { datos: [], total: 0 };
          return (
            <MiniPolitica
              key={pol.id}
              titulo={pol.politica}
              subtitulo="Sub-programas"
              datos={data.datos}
              total={data.total}
            />
          );
        })}
      </div>

      <div className="text-center text-[10px] text-gray-400 uppercase font-bold border-t border-gray-100 pt-3">
        <p className="text-gray-500 mb-1">
          Total de registros evaluados: {afiliados.length}
        </p>
        {sinDefinir > 0 && (
          <span>(Sin programa seleccionado: {sinDefinir})</span>
        )}
      </div>
    </div>
  );
}
