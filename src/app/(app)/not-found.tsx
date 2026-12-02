import { BotaoLink, Vazio } from "@/components/ui";

export default function NaoEncontrado() {
  return (
    <Vazio titulo="Registro não encontrado">
      <p className="mb-4">Ele pode ter sido removido ou pertencer a outra oficina.</p>
      <BotaoLink href="/" variante="secundario">Voltar ao painel</BotaoLink>
    </Vazio>
  );
}
