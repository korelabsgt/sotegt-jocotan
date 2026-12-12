import HeaderAuth from "@/components/header-auth";
import LogoLink from "@/components/ui/LogoLink";
import FechaHoraActual from "@/components/ui/FechaHoraActual";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <nav className="w-full flex h-45">
        <div className="w-full flex  items-center justify-between pr-5  text-xs">
          <div className="flex items-center gap-3">
            <LogoLink />
          </div>
          <div className="shrink-0">
            <HeaderAuth />
          </div>
        </div>
      </nav>

      <main className="flex flex-col gap-5 flex-grow w-full self-center">
        {children}
      </main>

      <footer className="pt-5 mt-auto border-t border-foreground/10 bg-gray-100 dark:bg-neutral-900 text-gray-700 dark:text-gray-300 px-6 pb-6">
        <div className="mx-auto flex flex-col md:flex-row items-center justify-between gap-4 md:gap-0">
          <div className="text-left">
            <FechaHoraActual />
            <div className="mt-2 text-xs md:text-sm leading-snug">
              <p className="font-semibold">
                <span className="font-black tracking-wide text-[#7f1d1d] dark:text-red-400">
                  KORE{" "}
                </span>
                <span className="font-bold text-[#991b1b] dark:text-red-300">
                  GovTech
                </span>
                <span className="text-gray-500 dark:text-gray-400 font-normal">
                  {" "}— División de{" "}
                </span>
                <span className="font-bold bg-gradient-to-r from-blue-800 via-sky-500 to-blue-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-sky-300 dark:to-blue-400">
                  Sistemas y Gobernanza Jiménez y Pinto S.A.
                </span>
              </p>
            </div>
          </div>

          <div className="text-right text-xs md:text-sm leading-tight">
            <p>© {new Date().getFullYear()} - Todos los derechos reservados.</p>
            <p className="text-[10px] md:text-xs mt-1">Versión 1.0.0</p>
          </div>
        </div>
      </footer>
    </>
  );
}
