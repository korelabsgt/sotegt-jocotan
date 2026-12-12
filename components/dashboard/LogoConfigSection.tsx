"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/client";
import { showToast } from "@/lib/toast";
import { actualizarLogoConfiguracionAction } from "./actions/configuracion";

const BUCKET = "dpis";
const ACCEPTED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

async function svgFileToWebp(file: File): Promise<File> {
  const svgText = await file.text();
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer el archivo SVG."));
      el.src = url;
    });

    const maxSide = 1024;
    const natW = img.naturalWidth || 512;
    const natH = img.naturalHeight || 512;
    const scale = Math.min(maxSide / Math.max(natW, natH), 2);
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo inicializar el canvas.");

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b ? resolve(b) : reject(new Error("No se pudo convertir el SVG a WEBP.")),
        "image/webp",
        0.92,
      );
    });

    return new File([blob], "logo.webp", { type: "image/webp" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Props {
  currentLogoPath?: string | null;
  onUpdated: () => void;
}

export default function LogoConfigSection({
  currentLogoPath,
  onUpdated,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!currentLogoPath) {
      setSignedUrl(null);
      return;
    }
    setLoadingUrl(true);
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(currentLogoPath, 60 * 60)
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn("No se pudo firmar URL del logo:", error.message);
          setSignedUrl(null);
        } else {
          setSignedUrl(data.signedUrl);
        }
        setLoadingUrl(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentLogoPath, supabase]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ACCEPTED_TYPES.includes(file.type as (typeof ACCEPTED_TYPES)[number])) {
      showToast.error("Formato no permitido. Use SVG, PNG, JPG o WEBP.");
      return;
    }

    setProcessing(true);
    let uploadedPath: string | null = null;
    try {
      const sourceFile =
        file.type === "image/svg+xml" ? await svgFileToWebp(file) : file;

      const compressed = await imageCompression(sourceFile, {
        maxSizeMB: 0.2,
        maxWidthOrHeight: 1024,
        useWebWorker: true,
        fileType: sourceFile.type,
      });

      const ext = sourceFile.name.split(".").pop()?.toLowerCase() || "webp";
      const rand = Math.random().toString(36).slice(2, 10);
      const newPath = `logos/${Date.now()}-${rand}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(newPath, compressed, {
          cacheControl: "3600",
          upsert: false,
          contentType: sourceFile.type,
        });

      if (uploadError) throw uploadError;
      uploadedPath = newPath;

      await actualizarLogoConfiguracionAction(newPath);

      if (currentLogoPath) {
        await supabase.storage.from(BUCKET).remove([currentLogoPath]);
      }

      onUpdated();
      showToast.success("Logo actualizado correctamente.");
    } catch (err: unknown) {
      if (uploadedPath) {
        await supabase.storage.from(BUCKET).remove([uploadedPath]);
      }
      const msg =
        err instanceof Error ? err.message : "No se pudo subir el logo.";
      showToast.error(msg);
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!currentLogoPath || processing) return;
    setProcessing(true);
    try {
      await actualizarLogoConfiguracionAction(null);
      await supabase.storage.from(BUCKET).remove([currentLogoPath]);
      onUpdated();
      showToast.success("Logo eliminado. Se usará el logo predeterminado.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "No se pudo eliminar el logo.";
      showToast.error(msg);
    } finally {
      setProcessing(false);
    }
  };

  const previewSrc = signedUrl || "/images/logo.png";

  return (
    <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50/80 to-white">
        <div>
          <h3 className="text-sm font-black text-blue-950 uppercase tracking-wider">
            Logo del Partido / Carnet
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Aparece en el encabezado de cada Carnet de Afiliación.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide shrink-0 ${
            currentLogoPath
              ? "bg-emerald-50 text-emerald-700"
              : "bg-blue-50 text-blue-700"
          }`}
        >
          {currentLogoPath ? "Personalizado" : "Predeterminado"}
        </span>
      </div>

      <div className="p-6 flex flex-col sm:flex-row items-center gap-6">
        <button
          type="button"
          disabled={processing}
          onClick={() => inputRef.current?.click()}
          className="group relative w-40 h-40 rounded-2xl bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:12px_12px] bg-slate-50 flex items-center justify-center p-4 shrink-0 overflow-hidden transition-all hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          title="Haz clic para cambiar el logo"
        >
          {loadingUrl ? (
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewSrc}
              alt="Logo del partido"
              className="max-w-full max-h-full object-contain drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
            />
          )}
          <div className="absolute inset-0 bg-blue-950/0 group-hover:bg-blue-950/35 transition-colors flex items-center justify-center">
            <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 text-blue-900 text-[11px] font-bold px-3 py-1.5 rounded-full shadow-sm flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              Cambiar
            </span>
          </div>
        </button>

        <div className="flex flex-col gap-3 flex-1 w-full text-center sm:text-left">
          <div className="space-y-1">
            <p className="text-sm font-bold text-gray-800 flex items-center justify-center sm:justify-start gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600" />
              {currentLogoPath
                ? "Logo personalizado activo"
                : "Logo predeterminado del sistema"}
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              Recomendado: formato <span className="font-semibold text-gray-700">SVG o PNG con fondo transparente</span>. Las imágenes rasterizadas se optimizan automáticamente (máx. 200 KB).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
            <input
              ref={inputRef}
              type="file"
              accept="image/svg+xml,image/png,image/jpeg,image/webp,.svg"
              onChange={handleFileChange}
              className="hidden"
            />

            <Button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 rounded-xl px-5 h-10 shadow-sm"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {currentLogoPath ? "Cambiar Logo" : "Subir Logo"}
            </Button>

            {currentLogoPath && (
              <Button
                type="button"
                variant="ghost"
                disabled={processing}
                onClick={() => void handleDelete()}
                className="text-red-600 hover:text-red-700 hover:bg-red-50 font-bold gap-2 rounded-xl px-4 h-10"
              >
                <Trash2 className="w-4 h-4" />
                Restablecer
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
