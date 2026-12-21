# Modo demonstração do site

Qualquer visitante pode usar o AutoSyn sem se cadastrar: botão **Experimentar sem cadastro** na
apresentação (`/`), link **Demonstração** em `/planos`, ou direto em `/demo`.

## Como funciona

1. O banco deixa sempre **3 oficinas de demonstração prontas** (rotina `follow-demonstracoes` do
   pg_cron, a cada minuto, função `demo_preparar`). Cada uma é uma cópia da **oficina modelo**
   "Auto Center Modelo", com as datas trazidas para o momento atual. Cada cópia tem 3 usuários
   fictícios (dono, balcão, mecânico) com e-mail `@demo.autosyn.test`.
2. O visitante clica em **Abrir a demonstração**. O site chama `demo_criar`, que reserva uma cópia
   pronta por 24 h, cria uma senha nova e entra como dono. As fotos dos check-lists são copiadas no
   Storage logo depois.
3. Uma faixa amarela no app mostra que é demonstração, quando ela será apagada, e permite trocar
   entre **Dono / Balcão / Mecânico**. O botão **Criar conta** sai da demonstração e abre o cadastro.
4. Depois de 24 h a cópia é apagada com os usuários dela (`demo_limpar`). Cópia pronta que ninguém
   pegou em 2 h é refeita, para as datas continuarem frescas. Os arquivos de oficinas apagadas saem
   na limpeza diária do Storage.

## O que fica desligado numa demonstração

- E-mails automáticos (aviso ao cliente e resumo diário) e convites para a equipe.
- Consulta paga de placa.
- As demonstrações não aparecem nas listas nem nos números do painel da plataforma.
- Limites: no máximo 60 demonstrações abertas por hora e 300 ao mesmo tempo.

## Como mudar os dados da demonstração

Os dados vêm da oficina modelo (`de4f0000-0000-4000-a000-000000000001`). Para mudar:

1. Entre com uma conta da oficina modelo e ajuste os dados pelo próprio app.
2. Ao terminar, grave o momento que os dados representam como "agora" (normalmente, o fim da sessão
   de ajustes):
   ```sql
   update oficinas set demo_referencia = now() where demo_modelo;
   ```
   As cópias deslocam todas as datas pela diferença entre o momento da cópia e essa referência
   (os agendamentos mudam só de dia e ficam no mesmo horário).
3. Para refazer as cópias prontas na hora:
   ```sql
   update oficinas set demo_expira_em = now() - interval '1 minute'
    where demo and not demo_modelo and demo_reservada_em is null;
   select demo_preparar();
   ```
