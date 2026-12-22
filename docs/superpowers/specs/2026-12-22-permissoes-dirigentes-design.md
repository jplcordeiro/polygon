# Dirigentes registram o campo — design

## Por quê

O app passa a ser usado por todos os dirigentes de campo, e nem todos serão admin. O dirigente precisa registrar o que o grupo fez no dia — quadras feitas e pontos de parada com observação — sem poder mudar a escala, os territórios ou os publicadores.

## Objetivos

- Usuário comum marca/desmarca quadras feitas e coloca/remove pins (com observação) em **qualquer saída**.
- Usuário comum **não** vê "Imagem da semana", "Imagem dos domingos" nem "Importar escala".
- Todo o resto do Calendário continua só leitura para comum.
- Territórios, Publicadores e Usuários continuam ocultos para comum; Mapa continua aberto.
- Admin: nada muda.

## Não-objetivos

- Restringir a marcação às saídas que a conta dirige (decidido: qualquer saída serve).
- Comum iniciar rodada, editar saída, editar avisos.

## Abordagens

1. **RLS por tabela (escolhida).** Liberar `insert`/`delete` em `quadra_feita` e `ponto_parada` para `authenticated`; o resto segue `eh_admin()`. A regra fica onde já ficam todas as outras.
2. Função `security definer` / Edge Function intermediando as escritas. Descartada: acrescenta uma camada sem ganho, já que a regra cabe inteira no RLS.

## Design

- **Migração `0008_dirigentes_marcam.sql`** (aplicada à mão no SQL Editor): políticas `todos_inserem_*` e `todos_apagam_*` em `quadra_feita` e `ponto_parada` para `authenticated`. Sem `update` — o app só insere e apaga.
- **`App.tsx`:** rota `/saida/:saidaId/territorio/:territorioId` sai do bloco só-admin.
- **`Calendario.tsx`:** `QuadrasDaSaida` aparece para todos; os dois botões de imagem passam a exigir admin.
- **`MarcarQuadras.tsx`:** lê nomes por `listNomesPublicadores()` (a tabela `publicador` é só-admin); a dica "A próxima começa em Territórios → Nova rodada em todos" só aparece para admin.
- **Testes:** Calendário comum (sem botões de imagem, com lista de quadras); MarcarQuadras comum (sem menção a Territórios).
- **`CLAUDE.md`:** atualizar a descrição do papel comum.
