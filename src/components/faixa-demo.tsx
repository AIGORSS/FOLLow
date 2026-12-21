import { cookies } from "next/headers";
import { COOKIE_DEMO, lerSessaoDemo, PERFIS_DEMO } from "@/lib/demo";
import { sairDemonstracao, trocarPerfilDemonstracao } from "@/app/demo/actions";
import type { Papel } from "@/lib/tipos";

/** Faixa fixa na oficina de demonstração: avisa que é de mentira, troca o perfil e leva ao cadastro. */
export async function FaixaDemo({ papel, expiraEm }: { papel: Papel; expiraEm?: string | null }) {
  const demo = lerSessaoDemo((await cookies()).get(COOKIE_DEMO)?.value);
  const perfis = PERFIS_DEMO.filter((p) => demo?.contas.some((c) => c.papel === p.papel));
  const ate = quandoApaga(expiraEm);
  return (
    <div role="status" className="relative z-40 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs text-amber-950 sm:text-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>
          <strong>Demonstração</strong> com dados fictícios{ate ? `, apagada ${ate}` : ""}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {perfis.length > 1 && (
            <div className="flex items-center gap-1" role="group" aria-label="Ver como">
              <span className="mr-1 hidden text-xs font-semibold sm:inline">Ver como:</span>
              {perfis.map((p) => (
                <form key={p.papel} action={trocarPerfilDemonstracao.bind(null, p.papel)}>
                  <button
                    aria-pressed={p.papel === papel}
                    className={`min-h-9 rounded-lg px-3 text-xs font-semibold ${
                      p.papel === papel ? "bg-amber-900 text-white" : "bg-white text-amber-950 hover:bg-amber-50"
                    }`}
                  >
                    {p.rotulo}
                  </button>
                </form>
              ))}
            </div>
          )}
          <form action={sairDemonstracao.bind(null, "/cadastro")}>
            <button className="min-h-9 rounded-lg bg-[#2563eb] px-3 text-xs font-semibold text-white hover:bg-[#1d4ed8]">
              Criar <span className="hidden sm:inline">minha </span>conta
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** "hoje às 18:30" / "amanhã às 11:54". */
function quandoApaga(expiraEm?: string | null): string | null {
  if (!expiraEm) return null;
  const fim = new Date(expiraEm);
  const hora = fim.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const agora = new Date();
  const amanha = new Date(agora.getTime() + 864e5);
  if (dia(fim) === dia(agora)) return `hoje às ${hora}`;
  if (dia(fim) === dia(amanha)) return `amanhã às ${hora}`;
  return `em ${dia(fim)} às ${hora}`;
}
