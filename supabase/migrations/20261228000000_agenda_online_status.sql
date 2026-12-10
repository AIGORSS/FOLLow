-- Agenda online (parte 1 de 2): pedido de horário feito pelo próprio cliente.
--
-- O valor novo do tipo fica numa migração separada porque o Postgres só deixa usar um
-- valor de enum depois que a transação que o criou termina.

alter type public.status_agendamento add value if not exists 'solicitado' before 'agendado';
