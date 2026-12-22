# Dirigentes registram o campo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usuário comum marca quadras feitas e pontos de parada em qualquer saída; deixa de ver os botões de imagem da escala.

**Architecture:** RLS libera `insert`/`delete` em `quadra_feita` e `ponto_parada` para `authenticated`; a UI abre a rota de marcação e a lista de quadras do Calendário para todos e esconde os botões de imagem de quem não é admin.

**Tech Stack:** React 19, react-router, Vitest + Testing Library, Supabase (Postgres RLS).

**Spec:** `docs/superpowers/specs/2026-12-22-permissoes-dirigentes-design.md`

## Global Constraints

- Sem comentários no código (CLAUDE.md).
- A migração é aplicada à mão no SQL Editor; o MCP do Supabase é só leitura.
- Admin: nenhuma mudança de comportamento.

## Review Focus

- Comum abrindo `/saida/:saidaId/territorio/:territorioId` por link direto: tem que abrir a tela, não redirecionar para `/mapa`.
- Comum na tela de marcação: o nome do dirigente vem de `publicador_nome` (a tabela `publicador` é só-admin e voltaria vazia).
- Território concluído visto por comum: nenhuma instrução que aponte para a tela Territórios, que ele não acessa.
- Comum no Calendário: avisos continuam `readOnly`, sem Editar/Excluir/Adicionar/Importar.
- Pin com observação salvo por comum: `pararEm` faz insert + delete em `ponto_parada` — ambos precisam de política (sem `update`).

---

### Task 1: Migração `0008_dirigentes_marcam.sql`

**Files:**
- Create: `supabase/migrations/0008_dirigentes_marcam.sql`

- [ ] **Step 1:** Para `quadra_feita` e `ponto_parada`, criar (com `drop policy if exists` antes, como em `0005`) `todos_inserem_<tabela>` (`for insert to authenticated with check (true)`) e `todos_apagam_<tabela>` (`for delete to authenticated using (true)`). Cabeçalho no mesmo formato das outras migrações ("Rode este arquivo em Supabase → SQL Editor (uma vez).").
- [ ] **Step 2: Commit** — `feat(permissoes): dirigentes gravam quadras feitas e paradas`

### Task 2: Calendário e rota de marcação abertos para comum

**Files:**
- Modify: `src/App.tsx` (rota `/saida/:saidaId/territorio/:territorioId` sai do bloco `admin &&`)
- Modify: `src/screens/Calendario.tsx` (`QuadrasDaSaida` sem o `!admin`; botões "Imagem da semana"/"Imagem dos domingos" dentro de `admin &&`)
- Test: `src/screens/Calendario.test.tsx` (`describe("usuário comum")`)

- [ ] **Step 1: Ajustar o teste existente** "vê as saídas sem nenhum controle de edição": trocar os dois `getByRole(... "Imagem da semana"/"Imagem dos domingos")` por `queryByRole(...)).not.toBeInTheDocument()`, e a última linha para `expect(screen.getByRole("link", { name: /Nº 6/ })).toHaveAttribute("href", "/saida/s1/territorio/t1")`. Renomear para "vê as saídas e marca quadras, sem editar a escala".
- [ ] **Step 2:** `npx vitest run src/screens/Calendario.test.tsx` → FAIL nesse teste.
- [ ] **Step 3:** Implementar as mudanças em `Calendario.tsx` e `App.tsx`.
- [ ] **Step 4:** `npx vitest run src/screens/Calendario.test.tsx` → PASS.
- [ ] **Step 5: Commit** — `feat(permissoes): comum marca quadras pelo calendário e não gera imagens`

### Task 3: Tela de marcação para comum

**Files:**
- Modify: `src/screens/MarcarQuadras.tsx` (`listPublicadores` → `listNomesPublicadores`; dica de concluído depende de `useAdmin()`)
- Modify: `src/screens/MarcarQuadras.test.tsx` (mock de `../lib/publicadores` passa a expor `listNomesPublicadores`)
- Modify: `CLAUDE.md` (papel comum: marca quadras/pins em qualquer saída, não vê imagens; RLS de `quadra_feita`/`ponto_parada`; lista de migrações com `0008`)

- [ ] **Step 1: Teste novo** "comum vê o território concluído sem apontar para Territórios": montar com `AdminContext.Provider value={false}` e marcas cobrindo `qa`, `qb`, `qc` na saída `s1`; esperar `"3 de 3 quadras feitas nesta rodada"`, `expect(screen.getByText("Todas as quadras feitas.")).toBeInTheDocument()` e `expect(screen.queryByText(/Territórios →/)).not.toBeInTheDocument()`. Teste-irmão com admin (padrão) espera o texto com `"Territórios → Nova rodada em todos"`.
- [ ] **Step 2:** `npx vitest run src/screens/MarcarQuadras.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar: texto de concluído para comum é exatamente `"Todas as quadras feitas."`; para admin, o atual.
- [ ] **Step 4:** `npm run test && npm run lint && npm run build` → tudo verde.
- [ ] **Step 5: Commit** — `feat(permissoes): marcação de quadras sem depender de dados de admin`
