"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Printer, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { createClient } from "@/utils/supabase/client";
import { obtenerConfiguracionAction } from "@/components/dashboard/actions/configuracion";
import { DPI_PHOTO_ASPECT, dpiPhotoRect } from "@/lib/dpiLayout";
import type { Afiliado } from "./esquemas";
import { formatearDpi } from "./contacto";
import {
  etiquetaEdadNacimiento,
  formatearFechaNacimiento,
} from "./fechaNacimiento";

const BUCKET_DPIS = "dpis";
const FOTO_ASPECTO = DPI_PHOTO_ASPECT;

function recortarRetratoDpi(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const rect = dpiPhotoRect(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(rect.width));
      canvas.height = Math.max(1, Math.round(rect.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("canvas"));
        return;
      }
      ctx.drawImage(
        img,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      resolve(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => reject(new Error("imagen"));
    img.src = src;
  });
}

interface Props {
  afiliado: Afiliado | null;
  open: boolean;
  onClose: () => void;
}

const CARNET_WIDTH_MM = 85.6;
const CARNET_HEIGHT_MM = 53.98;
const LOGO_SEDE_URL = "/images/logo.png";
const LOGO_FALLBACK_URL = "/images/logo.png";

function slugNombreArchivo(nombre: string) {
  return (
    nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "afiliado"
  );
}

function etiquetaGenero(sexo: string | null | undefined): string {
  if (sexo === "M") return "Masculino";
  if (sexo === "F") return "Femenino";
  return sexo || "—";
}

async function cargarImagen(src: string): Promise<string> {
  if (src.startsWith("data:image/png") || src.startsWith("data:image/jpeg")) {
    return src;
  }

  // Convertir cualquier imagen (incluyendo WEBP/URL remota) a PNG dataUrl
  // para garantizar compatibilidad total con html-to-image en iOS Safari.
  let objectUrl: string | null = null;
  let imgSrc = src;

  if (!src.startsWith("data:")) {
    try {
      const res = await fetch(src, { mode: "cors" });
      if (res.ok) {
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        imgSrc = objectUrl;
      }
    } catch {
      // Continuar con src original
    }
  }

  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 1;
          canvas.height = img.naturalHeight || 1;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(src);
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => reject(new Error("imagen"));
      img.src = imgSrc;
    });
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

async function resolverLogo(): Promise<string> {
  try {
    return await cargarImagen(LOGO_SEDE_URL);
  } catch {
    return cargarImagen(LOGO_FALLBACK_URL);
  }
}

function CarnetSkeleton() {
  return (
    <div
      className="relative w-full max-w-[400px] overflow-hidden rounded-none border-[1.5px] border-[#1d4ed8]/40 bg-white"
      style={{ aspectRatio: "85.6 / 53.98" }}
      aria-hidden
    >
      <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-50 to-slate-100" />
      <div className="absolute right-3 top-3 h-[4.5rem] w-[4.5rem] animate-pulse rounded bg-slate-200/90" />
      <div
        className="absolute bottom-3 right-3 w-[24%] animate-pulse rounded bg-slate-200/90"
        style={{ aspectRatio: String(FOTO_ASPECTO) }}
      />
      <div className="absolute left-3 top-3 h-4 w-[72%] animate-pulse rounded bg-slate-200/90" />
      <div className="absolute left-3 top-10 h-3 w-[55%] animate-pulse rounded bg-slate-200/70" />
      <div className="absolute left-3 top-[3.1rem] flex gap-4">
        <div className="h-8 w-14 animate-pulse rounded bg-slate-200/70" />
        <div className="h-8 w-16 animate-pulse rounded bg-slate-200/70" />
        <div className="h-8 w-12 animate-pulse rounded bg-slate-200/70" />
      </div>
      <div className="absolute left-3 top-[5.1rem] h-8 w-[40%] animate-pulse rounded bg-slate-200/70" />
      <div className="absolute inset-x-0 bottom-0 h-[17%] animate-pulse bg-emerald-200/50" />
    </div>
  );
}

function OndaCarnet({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 856 540"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="urng-wave-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#008f39" />
          <stop offset="100%" stopColor="#006b2b" />
        </linearGradient>
      </defs>
      <rect width="856" height="540" fill="#ffffff" />
      <path
        d="M0 455 C160 435 260 480 400 458 C520 440 620 425 856 412 L856 540 L0 540 Z"
        fill="url(#urng-wave-grad)"
      />
      <path
        d="M0 449 C160 429 260 474 400 452 C520 434 620 419 856 406"
        fill="none"
        stroke="#dc2626"
        strokeWidth="7"
        opacity="1"
      />
      <path
        d="M0 443 C160 423 260 468 400 446 C520 428 620 413 856 400"
        fill="none"
        stroke="#f59e0b"
        strokeWidth="2.5"
        opacity="0.95"
      />
    </svg>
  );
}

export default function CarnetAfiliacion({ afiliado, open, onClose }: Props) {
  const [generando, setGenerando] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [recursosListos, setRecursosListos] = useState(false);
  const [logoSrc, setLogoSrc] = useState(LOGO_SEDE_URL);
  const [fotoSrc, setFotoSrc] = useState<string | null>(null);
  const carnetRef = useRef<HTMLDivElement>(null);
  const supabase = useMemo(() => createClient(), []);

  const { data: config } = useQuery({
    queryKey: ["config_sistema"],
    queryFn: () => obtenerConfiguracionAction(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: false,
  });

  const configLogoPath: string | null = (config as any)?.logo_url ?? null;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open || !afiliado) {
      setRecursosListos(false);
      setFotoSrc(null);
      setLogoSrc(LOGO_SEDE_URL);
      return;
    }

    let cancelled = false;
    setRecursosListos(false);
    setFotoSrc(null);

    const cargar = async () => {
      let logo = LOGO_FALLBACK_URL;
      if (configLogoPath) {
        const { data: logoData, error: logoError } = await supabase.storage
          .from(BUCKET_DPIS)
          .createSignedUrl(configLogoPath, 60 * 10);
        if (!logoError && logoData?.signedUrl) {
          try {
            logo = await cargarImagen(logoData.signedUrl);
          } catch {
            logo = await resolverLogo();
          }
        } else {
          logo = await resolverLogo();
        }
      } else {
        logo = await resolverLogo();
      }
      if (cancelled) return;

      let foto: string | null = null;
      if (afiliado.dpi_frontal_url) {
        const { data, error } = await supabase.storage
          .from(BUCKET_DPIS)
          .createSignedUrl(afiliado.dpi_frontal_url, 60 * 10);
        if (!error && data?.signedUrl) {
          try {
            foto = await recortarRetratoDpi(data.signedUrl);
          } catch {
            try {
              foto = await cargarImagen(data.signedUrl);
            } catch {
              foto = null;
            }
          }
        }
      }

      if (cancelled) return;
      setLogoSrc(logo);
      setFotoSrc(foto);
      setRecursosListos(true);
    };

    void cargar();
    return () => {
      cancelled = true;
    };
  }, [open, afiliado?.id, afiliado?.dpi_frontal_url, configLogoPath, supabase, afiliado]);

  if (!afiliado || !mounted || !open) return null;

  const nombreCompleto = `${afiliado.nombres} ${afiliado.apellidos}`.trim();
  const palabrasNombre = nombreCompleto.split(/\s+/).filter(Boolean).length;
  const claseNombre =
    palabrasNombre > 4
      ? "text-[11px] md:text-xs"
      : "text-sm md:text-base";
  const dpi = afiliado.dpi || "—";
  const dpiMostrar = dpi === "—" ? "—" : formatearDpi(dpi);
  const padron =
    afiliado.empadronado && afiliado.no_padron
      ? afiliado.no_padron
      : afiliado.no_padron || "—";
  const dpiNorm = dpi.replace(/\D/g, "");
  const padronNorm = padron.replace(/\D/g, "");
  const mismoDpiPadron =
    !!dpiNorm && !!padronNorm && dpiNorm === padronNorm;
  const lugar = afiliado.lugar_nombre || "—";
  const genero = etiquetaGenero(afiliado.sexo);
  const fechaNac = formatearFechaNacimiento(afiliado.nacimiento);
  const edad = etiquetaEdadNacimiento(afiliado.nacimiento);

  const esperarImagenes = async (raiz: HTMLElement) => {
    const imgs = Array.from(raiz.querySelectorAll("img"));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const done = () => resolve();
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
          }),
      ),
    );
  };

    const cargarElementoImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("No se pudo cargar imagen"));
      img.src = src;
    });

  const capturarCarnetPng = async () => {
    const W = 856;
    const H = 540;
    const SCALE = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo inicializar canvas");

    ctx.scale(SCALE, SCALE);

    // 1. Fondo blanco
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // 2. Onda inferior URNG-MAIZ (mismos paths exactos que OndaCarnet)
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, "#008f39");
    grad.addColorStop(1, "#006b2b");
    ctx.fillStyle = grad;
    ctx.fill(
      new Path2D(
        "M0 455 C160 435 260 480 400 458 C520 440 620 425 856 412 L856 540 L0 540 Z",
      ),
    );

    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 7;
    ctx.stroke(
      new Path2D("M0 449 C160 429 260 474 400 452 C520 434 620 419 856 406"),
    );

    ctx.strokeStyle = "rgba(245, 158, 11, 0.95)";
    ctx.lineWidth = 2.5;
    ctx.stroke(
      new Path2D("M0 443 C160 423 260 468 400 446 C520 428 620 413 856 400"),
    );

    // 3. Borde exterior verde oscuro
    ctx.strokeStyle = "#006b2b";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);

    // 4. Textos del afiliado (lado izquierdo)
    const fontFamily = "Arial, Helvetica, sans-serif";
    const padX = 22;
    let y = 38;

    ctx.fillStyle = "#111827";
    ctx.font = `900 ${palabrasNombre > 4 ? 26 : 32}px ${fontFamily}`;
    ctx.fillText(nombreCompleto.toUpperCase(), padX, y, W * 0.68);

    // Acento rojo bajo el nombre
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.roundRect(padX, y + 10, 96, 5, 2.5);
    ctx.fill();

    y += 48;
    const drawLabelVal = (
      label: string,
      val: string,
      x: number,
      yPos: number,
      mono = false,
      maxW?: number,
    ) => {
      ctx.fillStyle = "#94a3b8";
      ctx.font = `700 18px ${fontFamily}`;
      ctx.fillText(label.toUpperCase(), x, yPos);
      ctx.fillStyle = "#111827";
      ctx.font = `700 28px ${mono ? "monospace" : fontFamily}`;
      ctx.fillText(val, x, yPos + 32, maxW);
    };

    if (mismoDpiPadron) {
      drawLabelVal("DPI y Padrón", dpiMostrar, padX, y, true, W * 0.65);
    } else {
      drawLabelVal("DPI", dpiMostrar, padX, y, true, 260);
      drawLabelVal("Padrón", padron, padX + 275, y, true, 260);
    }

    y += 84;
    drawLabelVal("Género", genero, padX, y);
    drawLabelVal("Nacimiento", fechaNac, padX + 175, y);
    drawLabelVal("Edad", edad, padX + 375, y);

    y += 84;
    drawLabelVal("Lugar", lugar, padX, y, false, W * 0.65);

    // 5. Título inferior "CARNET DE AFILIACIÓN"
    ctx.save();
    ctx.fillStyle = "#fef08a";
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.font = `italic 900 28px ${fontFamily}`;
    ctx.fillText("CARNET DE AFILIACIÓN", padX, H - 26);
    ctx.restore();

    // 6. Logo alineado a la derecha con la foto (misma columna 24%)
    const colW = W * 0.24; // ~205px
    const colX = W - 24 - colW;

    try {
      const logoImg = await cargarElementoImg(logoSrc);
      const maxLogoH = 185;
      const ratio =
        (logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1);
      let drawH = maxLogoH;
      let drawW = drawH * ratio;
      if (drawW > colW) {
        drawW = colW;
        drawH = drawW / ratio;
      }
      const lx = colX + (colW - drawW) / 2;
      const ly = 16;
      ctx.drawImage(logoImg, lx, ly, drawW, drawH);
    } catch {
      // Si falla el logo, no abortar el carnet
    }

    // 7. Foto del afiliado alineada en la misma columna derecha
    if (fotoSrc) {
      try {
        const fotoImg = await cargarElementoImg(fotoSrc);
        const fotoW = colW;
        const fotoH = fotoW / FOTO_ASPECTO;
        const fx = colX;
        const fy = H - 16 - fotoH;
        const radius = 16;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx, fy, fotoW, fotoH, radius);
        ctx.clip();
        ctx.drawImage(fotoImg, fx, fy, fotoW, fotoH);

        // Fade suave en los bordes de la foto
        const edge = 18;
        const topG = ctx.createLinearGradient(0, fy, 0, fy + edge);
        topG.addColorStop(0, "rgba(255,255,255,0.85)");
        topG.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = topG;
        ctx.fillRect(fx, fy, fotoW, edge);

        const botG = ctx.createLinearGradient(0, fy + fotoH - edge, 0, fy + fotoH);
        botG.addColorStop(0, "rgba(255,255,255,0)");
        botG.addColorStop(1, "rgba(255,255,255,0.85)");
        ctx.fillStyle = botG;
        ctx.fillRect(fx, fy + fotoH - edge, fotoW, edge);

        const leftG = ctx.createLinearGradient(fx, 0, fx + edge, 0);
        leftG.addColorStop(0, "rgba(255,255,255,0.85)");
        leftG.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = leftG;
        ctx.fillRect(fx, fy, edge, fotoH);

        const rightG = ctx.createLinearGradient(fx + fotoW - edge, 0, fx + fotoW, 0);
        rightG.addColorStop(0, "rgba(255,255,255,0)");
        rightG.addColorStop(1, "rgba(255,255,255,0.85)");
        ctx.fillStyle = rightG;
        ctx.fillRect(fx + fotoW - edge, fy, edge, fotoH);

        ctx.restore();
      } catch {
        // Si falla la foto, continuar
      }
    }

    return canvas.toDataURL("image/png");
  };

  const dataUrlABlob = (dataUrl: string) => {
    const [meta, data] = dataUrl.split(",");
    const mime = meta.match(/:(.*?);/)?.[1] || "image/png";
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  };

  const esMovil = () =>
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const esIOS = () =>
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const abrirImagenParaGuardar = (url: string, filename: string) => {
    const win = window.open("");
    if (win) {
      win.document.write(
        `<!DOCTYPE html><html><head><title>${filename}</title><meta name="viewport" content="width=device-width, initial-scale=1"/></head><body style="margin:0;background:#0a0a0a;display:flex;flex-direction:column;justify-content:center;align-items:center;min-height:100vh;gap:12px;font-family:system-ui,sans-serif"><img src="${url}" alt="Carnet" style="max-width:100%;height:auto;box-shadow:0 8px 32px rgba(0,0,0,.4)"/><p style="color:#fff;font-size:14px;opacity:.85;padding:0 16px;text-align:center">Mantén pulsada la imagen → Guardar en Fotos</p></body></html>`,
      );
      win.document.close();
      toast.info("Mantén pulsada la imagen y elige Guardar");
      return;
    }
    window.location.href = url;
  };

  const descargarImagen = async () => {
    setGenerando(true);
    try {
      const dataUrl = await capturarCarnetPng();
      const filename = `carnet-${slugNombreArchivo(nombreCompleto)}.png`;
      const blob = dataUrlABlob(dataUrl);
      const file = new File([blob], filename, { type: "image/png" });

      if (
        esMovil() &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: "Carnet de Afiliación",
            text: nombreCompleto,
          });
          return;
        } catch (shareErr) {
          const name =
            shareErr && typeof shareErr === "object" && "name" in shareErr
              ? String((shareErr as { name: string }).name)
              : "";
          if (name === "AbortError") return;
        }
      }

      const url = URL.createObjectURL(blob);

      if (esIOS()) {
        abrirImagenParaGuardar(url, filename);
        setTimeout(() => URL.revokeObjectURL(url), 120_000);
        return;
      }

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Imagen descargada");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      console.error("Error generando imagen del carnet:", error);
      toast.error("No se pudo generar la imagen. Intenta de nuevo.");
    } finally {
      setGenerando(false);
    }
  };

  const imprimir = async () => {
    setGenerando(true);
    try {
      const dataUrl = await capturarCarnetPng();
      const ventana = window.open("", "_blank", "width=900,height=600");
      if (!ventana) return;

      ventana.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Carnet de Afiliación</title>
  <style>
    @page {
      size: 216mm 330mm;
      margin: 12mm;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      padding: 12mm;
      display: flex;
      align-items: flex-start;
      justify-content: flex-start;
    }
    img.carnet {
      width: ${CARNET_WIDTH_MM}mm;
      height: ${CARNET_HEIGHT_MM}mm;
      display: block;
    }
    @media print {
      body { padding: 0; }
      img.carnet {
        width: ${CARNET_WIDTH_MM}mm !important;
        height: ${CARNET_HEIGHT_MM}mm !important;
      }
    }
  </style>
</head>
<body>
  <img class="carnet" src="${dataUrl}" alt="Carnet de Afiliación" />
  <script>
    const img = document.querySelector('img');
    img.onload = function() { window.focus(); window.print(); };
    if (img.complete) { window.focus(); window.print(); }
  </script>
</body>
</html>`);
      ventana.document.close();
    } catch (error) {
      console.error("Error imprimiendo carnet:", error);
    } finally {
      setGenerando(false);
    }
  };

  const panel = (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden
      />
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between border-b px-4 py-3 dark:border-neutral-800">
          <h3 className="text-sm font-bold uppercase text-gray-900 dark:text-gray-100">
            Carnet de Afiliación
          </h3>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-9 w-9 rounded-full"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex flex-col items-center gap-5 bg-white p-4 md:p-6 dark:bg-neutral-900">
          {!recursosListos ? (
            <CarnetSkeleton />
          ) : (
            <div
              ref={carnetRef}
              className="relative w-full max-w-[400px] overflow-hidden rounded-none border-[1.5px] border-[#006b2b] bg-white"
              style={{
                aspectRatio: "85.6 / 53.98",
                fontFamily: "Arial, Helvetica, sans-serif",
              }}
            >
              <OndaCarnet className="absolute inset-0 h-full w-full" />

              <div className="pointer-events-none absolute right-2.5 top-1.5 z-30 flex w-[24%] justify-center md:right-3">
                <img
                  src={logoSrc}
                  alt="Logo"
                  crossOrigin="anonymous"
                  className="h-[5.2rem] w-auto object-contain md:h-[5.8rem]"
                  draggable={false}
                />
              </div>

              {fotoSrc ? (
                <div
                  className="absolute bottom-2 right-2.5 z-30 w-[24%] overflow-hidden rounded-lg bg-white md:right-3"
                  style={{ aspectRatio: String(FOTO_ASPECTO) }}
                >
                  <img
                    src={fotoSrc}
                    alt="Retrato"
                    className="pointer-events-none h-full w-full object-fill"
                    draggable={false}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-lg"
                    style={{
                      boxShadow: "inset 0 0 12px 6px rgba(255, 255, 255, 0.9)",
                    }}
                  />
                </div>
              ) : null}

              <div className="relative z-10 flex h-full flex-col px-2.5 pt-1.5">
                <div className="min-w-0 flex-1 pr-[26%]">
                  <p
                    className={`whitespace-nowrap font-black uppercase leading-none tracking-tight text-gray-900 ${claseNombre}`}
                  >
                    {nombreCompleto}
                  </p>
                  <div className="mt-1 h-[2.5px] w-12 rounded-full bg-[#dc2626]" />

                  <div className="mt-2.5 space-y-2.5">
                    {mismoDpiPadron ? (
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                          DPI y Padrón
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-gray-900 md:text-sm">
                          {dpiMostrar}
                        </p>
                      </div>
                    ) : (
                      <div className="flex gap-3">
                        <div>
                          <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                            DPI
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-bold text-gray-900 md:text-sm">
                            {dpiMostrar}
                          </p>
                        </div>
                        <div>
                          <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                            Padrón
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-bold text-gray-900 md:text-sm">
                            {padron}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                          Género
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-gray-900 md:text-sm">
                          {genero}
                        </p>
                      </div>
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                          Nacimiento
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-gray-900 md:text-sm">
                          {fechaNac}
                        </p>
                      </div>
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                          Edad
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-gray-900 md:text-sm">
                          {edad}
                        </p>
                      </div>
                    </div>

                    <div className="pr-[26%]">
                      <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400 md:text-[9px]">
                        Lugar
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-gray-900 md:text-sm">
                        {lugar}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-1 left-2.5 z-20 md:bottom-1.5 md:left-3">
                <p
                  className="text-xs font-black italic uppercase leading-tight tracking-wide text-[#fef08a] md:text-sm"
                  style={{
                    textShadow: "0 1px 2px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  Carnet de Afiliación
                </p>
              </div>
            </div>
          )}

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={imprimir}
              disabled={generando || !recursosListos}
              className="hidden w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50 sm:inline-flex sm:w-auto"
            >
              <Printer className="mr-2 h-4 w-4" />
              {generando ? "Preparando..." : "Imprimir"}
            </Button>
            <Button
              type="button"
              onClick={descargarImagen}
              disabled={generando || !recursosListos}
              className="w-full bg-[#008f39] hover:bg-[#14532d] sm:w-auto"
            >
              {generando ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              {generando ? "Generando..." : "Descargar imagen"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(panel, document.body);
}
