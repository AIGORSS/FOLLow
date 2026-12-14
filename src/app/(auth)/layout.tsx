import Link from "next/link";
import { Logo } from "@/components/marca";

export default function LayoutAuth({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="text-3xl">
            <Logo />
          </Link>
          <p className="mt-1 text-sm text-slate-600">Gerenciamento de oficina</p>
        </div>
        {children}
      </div>
    </main>
  );
}
