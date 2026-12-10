export default function NaoEncontrado() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-4xl" aria-hidden>📅</p>
      <h1 className="text-xl font-bold">Agendamento indisponível</h1>
      <p className="text-slate-600">
        Esta oficina não está recebendo pedidos de horário pela internet agora. Fale com ela pelo WhatsApp ou telefone.
      </p>
    </main>
  );
}
