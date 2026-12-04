import { apagarDadosDeTeste } from "./dados";

export default async function limpar() {
  if (process.env.E2E_SEM_PREPARO || process.env.E2E_MANTER_DADOS) return;
  await apagarDadosDeTeste();
}
