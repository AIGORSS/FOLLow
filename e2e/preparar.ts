import { criarDadosDeTeste } from "./dados";

export default async function preparar() {
  // E2E_SEM_PREPARO=1: as contas já foram criadas de outra forma (sem chave de serviço).
  if (process.env.E2E_SEM_PREPARO) return;
  await criarDadosDeTeste();
}
