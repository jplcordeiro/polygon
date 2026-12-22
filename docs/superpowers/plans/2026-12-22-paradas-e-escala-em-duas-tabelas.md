# Vários pontos de parada com observação, e a escala em duas tabelas — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** permitir N pontos de parada por quadra, cada um com uma observação, e trocar o PDF único da escala por dois: o da semana (segunda a sábado) e o dos domingos.

**Architecture:**
- **Pinos.** `ponto_parada` ganha `id` e `observacao`. A regra "pinos atuais da quadra" continua derivada, como função pura em `src/lib/quadras.ts`. As telas `MarcarQuadras`, `Campo` e `Gestao` consomem essa função.
- **Escala.** A modelagem pura sai de `escalaDoMes` (7 colunas) e passa para `escalaDaSemana` e `escalaDosDomingos`, em `src/lib/escala.ts`. Dois documentos react-pdf usam página com largura fixa e altura automática.

**Tech Stack:** React 19, TypeScript, Supabase (PostgREST + RLS), react-map-gl/mapbox, @react-pdf/renderer 4.5.1, Vitest + Testing Library, Tailwind v4 + shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-12-22-paradas-e-escala-em-duas-tabelas-design.md`

## Global Constraints

- **Sem comentários no código** (`CLAUDE.md`).
- Só `src/lib/` fala com o Supabase. A UI nunca chama `supabase` direto.
- Migrações: o humano roda o SQL no Supabase SQL Editor. O MCP é só leitura. **Não rode nada contra o banco.**
- Toda escrita na UI é otimista, com rollback e um `toast.error` em pt-BR em caso de falha, como as ações que já existem em `MarcarQuadras`.
- **PDF:**
  - tudo em caixa alta;
  - fontes Atkinson `.woff` estáticas (`src/pdf/fontes.ts`);
  - **nada em negrito usa `MONO`**, que só tem peso 400;
  - `lineHeight` explícito: 1.12 nos textos da célula, 1.05 no número do dia;
  - carregado por `import()` dinâmico e fora do precache (`globIgnores` em `vite.config.ts`).
- **Cores do PDF:** só `COR`/`MATIZ`, que já estão em `EscalaPdf.tsx`. As cores da tabela de referência do usuário **não** são seguidas.
- **Visual:** os painéis de pino e as duas tabelas de PDF passam pelo skill `frontend-design:frontend-design`, dentro dos tokens de `src/index.css`.
- **Commits:** Conventional Commits em pt-BR, no padrão do repo (`feat(escopo): …`), um por task, com o rodapé `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Branch:** trabalhe em `feat/paradas-e-escala`, criada a partir de `staging`.
- **Gates por task:** `npm run lint`, `npm run build` e os testes afetados (`npx vitest run <arquivo>`). Na última task, `npm run test` inteiro.

## Review Focus

1. **Saída passada com pinos mais novos na quadra.** O pino novo é bloqueado com um toast, e nenhum pino é apagado. Teste na Task 3.
2. **Duas saídas no mesmo dia pondo pinos na mesma quadra.** Os pinos se somam, e nenhuma apaga a outra. Teste na Task 1 (`paradaAtualDe`) e na Task 3 (não bloqueia).
3. **Mês que começa no domingo** (ex.: novembro/2026). A primeira semana da grade de segunda a sábado fica toda fora do mês e não entra. Teste na Task 4.
4. **Mês sem nenhuma saída de domingo.** O PDF dos domingos sai com uma linha por domingo e uma coluna vazia, sem quebrar. Teste na Task 4 (modelagem) e na Task 5 (geração real).
5. **Palavra longa (`"CONGREGAÇÃO"`) ou grupos longos na observação.** Nada estoura a largura da coluna, porque o estouro em react-pdf é silencioso. Teste de medição na Task 5.

---

### Task 1: Esquema e camada de dados dos pinos

**Files:**
- Create: `supabase/migrations/0007_paradas_multiplas.sql`
- Modify: `src/lib/quadras.ts`, `src/lib/quadras.test.ts`
- Modify, só para compilar: `src/screens/MarcarQuadras.tsx`, `src/screens/Campo.tsx`, `src/screens/Gestao.tsx`

**Interfaces:**
- Produces:
  - `interface Parada` ganha `id: string`, `observacao: string | null` e `created_at: string`.
  - `paradaAtualDe(t: EmRodada, marcas: Marca[], paradas: Parada[]): Map<string, Parada[]>`.
  - `pararEm(saida_id, territorio_id, quadra_id, lng, lat, observacao: string | null, data: string): Promise<Parada>`. O `data` é o da saída e serve para apagar só os pinos de saídas anteriores. A função devolve a linha já gravada (com `id` e `created_at`), enriquecida com `data`/`local`/`publicador_id` pelo chamador.
  - `limparParada(id: string): Promise<void>`.
  - `limparParadasDaQuadra(territorio_id: string, quadra_id: string): Promise<void>`.
  - `bloqueioDeParada(t: EmRodada, marcas: Marca[], paradas: Parada[], quadraId: string, saida: { id: string; data: string }): Parada | null`. Devolve um pino atual da quadra que veio de uma saída com `data` **posterior**, ou `null`.

- [ ] **Step 1: Escrever a migração `0007_paradas_multiplas.sql`** (cabeçalho no padrão de `0004_ponto_parada.sql`, sem comentários além do cabeçalho de "rode no SQL Editor"):
  - `add column if not exists id uuid not null default gen_random_uuid()`;
  - `drop constraint ponto_parada_pkey`;
  - `add primary key (id)`;
  - `add column if not exists observacao text`;
  - `create index if not exists ponto_parada_quadra_idx on ponto_parada (territorio_id, quadra_id)`.
  
  Não mexa nas policies.

- [ ] **Step 2: Escrever os testes que falham em `quadras.test.ts`.** O helper `parada(...)` passa a gerar `id`, `observacao: null` e `created_at`. Casos:
  - `"dois pinos da mesma saída na mesma quadra contam os dois"`: `paradaAtualDe(...).get("b")` tem tamanho 2.
  - `"pinos de duas saídas: só valem os da saída mais recente"`: s1 em `2026-07-10`, s2 em `2026-07-12`; o Map só tem os de s2.
  - `"duas saídas no mesmo dia: os pinos se somam"`: s1 e s2 em `2026-07-12`; o Map tem os dois.
  - `"quadra feita não tem pino atual"`: `get("b")` é `undefined`.
  - `"emAndamento conta quadras, não pinos"`: 2 pinos em `b` e 1 em `c` dão `progressoDe(...).emAndamento === 2`.
  - `"bloqueioDeParada acusa pino de saída posterior"`: o pino é de `2026-07-12` e a saída é de `2026-07-10`; devolve o pino. Com a saída em `2026-07-12` ou `2026-07-15`, devolve `null`.
  - `"listParadas lê id e observacao"`: ajuste o teste de paginação para o `select` novo (`"id, territorio_id, quadra_id, saida_id, lng, lat, observacao, created_at"`).
  - `"pararEm apaga só os pinos de saídas anteriores e insere"` e `"limparParada apaga pelo id"`: no estilo do mock de `supabase` que já existe no arquivo.

- [ ] **Step 3: Rodar** `npx vitest run src/lib/quadras.test.ts`. Esperado: FAIL.

- [ ] **Step 4: Implementar em `src/lib/quadras.ts`:**
  - **`paradaAtualDe`:** agrupe por quadra os pinos de `paradasDaRodada` das quadras existentes e ainda não feitas. Em cada quadra, ache a maior `data`. Ficam todos os pinos com essa `data`, ordenados por `created_at`.
  - **`pararEm`:** o PostgREST não faz join no `delete`. Primeiro `select("id, saida_id")` em `ponto_parada` filtrando `territorio_id` e `quadra_id`. Depois, pela tabela `saida`, descubra quais desses `saida_id` têm `data < data`. Apague esses `id`s com `.in("id", ids)`. Por fim `insert(...).select().single()`.

- [ ] **Step 5: Ajustar os chamadores para compilar, sem mudar comportamento visível:**
  - `[...paradaAtual.values()].flat()` onde hoje há `.values()`;
  - `MarcarQuadras` usa `limparParadasDaQuadra` onde hoje usa `limparParada(territorio.id, quadraId)`;
  - `removerPino` passa a receber `id`.
  
  O visual muda na Task 3.

- [ ] **Step 6: Rodar** `npx vitest run src/lib/quadras.test.ts src/screens`, `npm run lint` e `npm run build`. Esperado: PASS. Se um teste de tela quebrar só pelo formato novo de `Parada`, ajuste o mock: o comportamento não mudou.

- [ ] **Step 7: Commits.**
  1. Primeiro, num commit só deles, o spec e este plano: `docs: desenho e plano de paradas múltiplas e escala em duas tabelas`.
  2. Depois o código: `feat(paradas): vários pinos por quadra, com observação, no esquema e nos dados`.

---

### Task 2: Pinos no mapa (TerritorioPolygon + Campo)

**Files:**
- Modify: `src/map/TerritorioPolygon.tsx`, `src/screens/Campo.tsx`, `src/screens/Campo.test.tsx`

**Interfaces:**
- Consumes: `Parada` (`id`, `observacao`) e `paradaAtualDe` da Task 1.
- Produces:
  - prop `paradas?: { id: string; quadraId: string; lng: number; lat: number; observacao: string | null }[]`;
  - prop `onParadaClick?: (id: string) => void`.
  
  **Sem** `onParadaClick`, o próprio `TerritorioPolygon` abre um `Popup` só de leitura com a observação do pino tocado. Um pino sem nota não abre nada.

- [ ] **Step 1: Teste que falha em `Campo.test.tsx`:** o caso `"pinta as quadras em andamento e passa os pinos ao mapa"` passa a esperar `{ id, quadraId, lng, lat, observacao: "casa 120" }`.
- [ ] **Step 2: Rodar** `npx vitest run src/screens/Campo.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - **Campo:** passa `id` e `observacao` nos pinos.
  - **`TerritorioPolygon`:**
    - `key={p.id}`;
    - com `onParadaClick`, chama `onParadaClick(p.id)`;
    - sem ele, abre o popup da nota, reaproveitando o padrão de `Popup` que já existe ali, e fecha os dois juntos ao tocar fora;
    - um pino com observação ganha um marcador visual discreto, desenhado com o skill `frontend-design`.
- [ ] **Step 4: Rodar** `npx vitest run src/screens/Campo.test.tsx`, `npm run lint` e `npm run build`. Esperado: PASS.
- [ ] **Step 5: Commit**: `feat(campo): observação do ponto de parada ao tocar no pino`.

---

### Task 3: Marcar pinos com observação (MarcarQuadras)

**Files:**
- Modify: `src/screens/MarcarQuadras.tsx`, `src/screens/MarcarQuadras.test.tsx`

**Interfaces:**
- Consumes:
  - `pararEm`, `limparParada(id)`, `limparParadasDaQuadra` e `bloqueioDeParada`, da Task 1;
  - `onParadaClick(id)`, da Task 2.

Comportamento, a partir do spec:
- **Modo "Paramos aqui":** tocar numa quadra abre um painel com um `Textarea`, rótulo **"Observação (opcional)"** e placeholder **"ex.: casa 120"**, mais os botões **Salvar** e **Cancelar**. O pino só é gravado no Salvar. A observação vazia vira `null`, e o texto passa por `trim()`.
- **Bloqueio:** antes de abrir o painel, se `bloqueioDeParada(...)` devolver um pino, aparece `toast.info("Esta quadra já tem ponto de parada da saída de DD/MM.")` (data por `dataBR`, só `DD/MM`) e nada é aberto.
- **Ao salvar:** os pinos de saídas anteriores daquela quadra somem do estado otimista. Os da mesma data ficam.
- **Tocar num pino, em qualquer modo:** abre um painel com a observação (ou **"Sem observação"**) e o botão **Remover**, que chama `limparParada(id)`. Não remove com um toque só.
- **Modo "Feita":** marcar a quadra limpa todos os pinos dela com `limparParadasDaQuadra`.
- A dica do rodapé no modo parada passa a ser: **"Toque no mapa onde o grupo parou. Toque num pino para ver ou remover."**
- **Visual dos dois painéis:** use o skill `frontend-design`. Eles flutuam sobre o mapa, no estilo dos cartões que já existem (`bg-white/95`, `shadow-card`, `max-w-130`), usando `@/components/ui/textarea` e `button`.

- [ ] **Step 1: Testes que falham em `MarcarQuadras.test.tsx`.** Atualize o mock para `paradas` com `id`/`observacao` e `onParadaClick(id)`. Casos:
  - `"pôr o segundo pino na mesma quadra mantém o primeiro"`: um pino da mesma saída em `qc`; toque, digite e salve; `props.paradas` tem 2 itens em `qc`.
  - `"a observação digitada vai para pararEm"`: o `Textarea` com `" casa 120 "` resulta em `pararEm(..., "casa 120", saida.data)`.
  - `"cancelar não grava pino"`: `pararEm` não é chamado.
  - `"saída mais antiga não pode pôr pino onde há pino mais novo"`: há um pino de uma saída de data posterior em `qc`. O toque gera `toast.info` com `"Esta quadra já tem ponto de parada da saída de"`, nenhum painel abre e `pararEm` não é chamado.
  - `"tocar no pino mostra a nota e Remover apaga pelo id"`: substitui o teste `"tocar no pino remove o ponto de parada"`. Mostra `"casa 120"`; clicar em Remover chama `limparParada("p-1")`.
  - `"no modo feita, marcar uma quadra que tinha pinos limpa todos"`: `limparParadasDaQuadra("t1", "qc")`.
- [ ] **Step 2: Rodar** `npx vitest run src/screens/MarcarQuadras.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: Implementar** o comportamento descrito acima.
- [ ] **Step 4: Rodar** `npx vitest run src/screens/MarcarQuadras.test.tsx`, `npm run lint` e `npm run build`. Esperado: PASS.
- [ ] **Step 5: Commit**: `feat(marcar): vários pontos de parada por quadra, cada um com observação`.

---

### Task 4: Modelagem das duas tabelas (`escala.ts`)

**Files:**
- Modify: `src/lib/escala.ts`, `src/lib/escala.test.ts`

**Interfaces:**
- Consumes: `gradeDoMes`, `mesmoMes`, `diaDaSemana`, `diaDe`, `saidasDoDia`, `dataBR` e `MES_NOME`, de `src/lib/saidas.ts`.
- Produces (as Tasks 5 e 6 dependem disto):
  - `SaidaEscala` não muda.
  - `DiaEscala` não muda.
  - `interface Tipografia { local: number; dirigente: number; territorio: number; observacao: number; letrasDoLocal: number; letrasDoDirigente: number; letrasDaObservacao: number }`. Substitui `Patamar`, porque com altura automática não há mais motivo para variar por densidade.
  - `interface EscalaSemana { titulo: string; geradoEm: string; aviso: string; semanas: DiaEscala[][]; tipografia: Tipografia }`. Cada semana tem 6 dias, de segunda a sábado.
  - `interface DomingoEscala { data: string; dia: number; saidas: (SaidaEscala | null)[] }`. O tamanho do array é igual a `colunas`, e `null` marca célula vazia.
  - `interface EscalaDomingos { titulo: string; geradoEm: string; aviso: string; colunas: number; domingos: DomingoEscala[]; tipografia: Tipografia }`.
  - `escalaDaSemana(m: Mes, saidas: Saida[], territorios: Territorio[], publicadores: Publicador[], aviso: string, hoje?: string): EscalaSemana`.
  - `escalaDosDomingos(` mesmos parâmetros `): EscalaDomingos`.
  - `TIPO_SEMANA: Tipografia` e `TIPO_DOMINGOS: Tipografia`, exportados. São valores provisórios: comece pelos do patamar 1 de hoje (15/13/13/11, letras 40/30/40). A Task 5 ajusta por medição.
  - **Removidos:** `escalaDoMes`, `patamarDe`, `Patamar`, `Escala`, `SemanaEscala`.

- [ ] **Step 1: Testes que falham em `escala.test.ts`.** Substitua os de `escalaDoMes`/`patamarDe`, mantendo os casos de formatação que ainda valem ("a definir", território que não existe é ignorado, truncamento com "…"). Casos:
  - `"a semana não tem domingo"`: toda célula de `escalaDaSemana(julho, …)` tem `diaDaSemana !== 0` e cada semana tem 6 dias.
  - `"semana toda fora do mês não entra"`: em novembro/2026, que começa num domingo, o primeiro dia da primeira semana é `2026-11-02`.
  - `"a observação aparece mesmo num dia com duas saídas"`.
  - `"domingos: uma linha por domingo do mês"`: dezembro/2026 dá `["2026-12-06","2026-12-13","2026-12-20","2026-12-27"]`.
  - `"colunas = saídas do domingo mais cheio, e os outros completam com null"`: 4 saídas num domingo e 1 em outro dão `colunas === 4`, e o segundo fica `[s, null, null, null]`.
  - `"mês sem saída de domingo tem uma coluna vazia"`: `colunas === 1` e todas as `saidas` são `[null]`.
  - `"no domingo a observação traz os grupos"`: `"Esperança · Tubiacanga"` chega intacta.
  - `"títulos"`: `"Dezembro 2026"` nos dois. O cabeçalho "Domingos" é do PDF, não do título.
- [ ] **Step 2: Rodar** `npx vitest run src/lib/escala.test.ts`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Extraia a conversão `Saida → SaidaEscala` (com `cortar`) para uma função local usada pelas duas tabelas.
- [ ] **Step 4: Rodar** `npx vitest run src/lib/escala.test.ts`. Esperado: PASS. O `npm run build` **vai quebrar** em `EscalaPdf.tsx` e `Calendario.tsx`, e as Tasks 5 e 6 resolvem isso. Não comite ainda: faça a Task 5 em seguida e comite as duas juntas.
- [ ] **Step 5: Commit** junto com a Task 5.

---

### Task 5: Os dois PDFs, medidos

**Files:**
- Create: `src/pdf/EscalaSemanaPdf.tsx`, `src/pdf/EscalaDomingosPdf.tsx`, `src/pdf/estilo.ts` (`COR`, `MATIZ` e os estilos comuns de texto da célula, compartilhados pelos dois)
- Delete: `src/pdf/EscalaPdf.tsx`, `src/pdf/EscalaPdf.test.tsx`
- Create: `src/pdf/EscalaSemanaPdf.test.tsx`, `src/pdf/EscalaDomingosPdf.test.tsx` (no estilo do `textos()` do teste removido)
- Modify: `src/pdf/verificacao.test.tsx`, `src/lib/escala.ts` (valores de `TIPO_*`), `vite.config.ts` (`globIgnores`)

**Interfaces:**
- Consumes: `EscalaSemana`, `EscalaDomingos`, `TIPO_SEMANA` e `TIPO_DOMINGOS`, da Task 4.
- Produces:
  - `export function EscalaSemanaPdf({ escala }: { escala: EscalaSemana })`;
  - `export function EscalaDomingosPdf({ escala }: { escala: EscalaDomingos })`;
  - `export const LARGURA_SEMANA = 842` e `export const LARGURA_DOMINGOS: number`, este escolhido pelo builder.

**Layout** (o visual fino fica com o skill `frontend-design`):
- **As duas páginas** usam `size={{ width: LARGURA_* }}`, sem `height`, então a altura acompanha o conteúdo. As semanas e os domingos **não** usam `flexGrow`: a altura de cada linha é a do conteúdo.
- **Semana:**
  - cabeçalho **"Saídas de campo"** com o mês;
  - faixa **SEG…SÁB** (sem a cor de domingo);
  - grade de 6 colunas, célula com o número do dia em mono à direita e o texto centralizado;
  - ordem dentro da célula: tarde → local → dirigente → territórios → observação;
  - rodapé com **"Avisos do mês"** e **"Gerado em"**.
- **Domingos:**
  - cabeçalho **"Saídas de campo · Domingos"** com o mês;
  - uma linha por domingo e `colunas` células;
  - ordem dentro da célula: **"Domingo 06"** (dia com 2 dígitos, sans 700 em `ocre`) → tarde, só se houver → local → observação (grupos) → territórios → dirigente;
  - célula `null` fica vazia, no fundo `mist`;
  - rodapé igual ao da semana.

- [ ] **Step 1: Testes estruturais que falham:**
  - `EscalaSemanaPdf.test.tsx`: "não renderiza `dom`", "mostra a observação", "território no singular e no plural".
  - `EscalaDomingosPdf.test.tsx`: "ordem local → grupos → território → dirigente" (pelos índices em `textos()`), "célula nula não tem texto", "rótulo `Domingo 06`".
- [ ] **Step 2: Reescrever `verificacao.test.tsx`** para as duas tabelas, em agosto/2026 e setembro/2026, com as densidades de hoje (1; domingos 2; domingos 3; 2 todo dia; 3 todo dia) e mais "domingos com 4". Asserts:
  - `paginas === 1`;
  - as fontes embutidas, como no teste atual;
  - **nenhuma palavra estoura**: para cada texto que vai para uma célula (local, dirigente, linha de territórios, observação, já em caixa alta), a palavra mais longa medida com `fontkit` (`import { openSync } from "fontkit"`, dependência transitiva de `@react-pdf/font`; se o TypeScript ou o lint reclamarem, adicione `fontkit` em `devDependencies` na mesma versão que já está em `node_modules`) sobre o `.woff` do peso usado, `advanceWidth / unitsPerEm * fontSize`, é `<=` largura da coluna menos os paddings. Use também a string `"CONGREGAÇÃO"` no local de teste, como já se faz hoje.
- [ ] **Step 3: Rodar** `npx vitest run src/pdf`. Esperado: FAIL.
- [ ] **Step 4: Implementar os dois documentos e `estilo.ts`. Apagar `EscalaPdf.tsx` e o teste dele.** No `globIgnores`, troque `"**/EscalaPdf*.js"` por `"**/Escala*Pdf*.js"`.
- [ ] **Step 5: Medir e ajustar `TIPO_SEMANA` e `TIPO_DOMINGOS`.** Suba os tamanhos até o teste de estouro falhar e volte um passo. O objetivo é a maior letra que caiba, porque os leitores são idosos. Nos domingos, a letra deve ficar **maior** que na semana (veja `LARGURA_DOMINGOS` no spec, em Restrições). Gere uma amostra de dezembro/2026 (domingos com 4 saídas, semana com 1, observações "Esperança · Tubiacanga" e "Cartas 18:30"), converta com `pdftoppm -png -r 60`, olhe as duas imagens e anexe o caminho no relatório. Não deixe arquivo de amostra no repo.
- [ ] **Step 6: Rodar** `npx vitest run src/pdf src/lib/escala.test.ts`. Esperado: PASS. O `npm run build` ainda quebra em `Calendario.tsx` até a Task 6.
- [ ] **Step 7: Commit (Tasks 4 e 5)**: `feat(escala): PDF da semana e PDF dos domingos, com altura do conteúdo`.

---

### Task 6: Dois botões no Calendário

**Files:**
- Modify: `src/screens/Calendario.tsx`, `src/screens/Calendario.test.tsx`

**Interfaces:**
- Consumes:
  - `escalaDaSemana` e `escalaDosDomingos`, da Task 4;
  - `EscalaSemanaPdf` e `EscalaDomingosPdf`, da Task 5, ambos por `import()` dinâmico.

- [ ] **Step 1: Testes que falham** (ajuste o mock de `../pdf/EscalaPdf` para os dois módulos novos):
  - `"PDF da semana baixa escala-semana-AAAA-MM.pdf"`: o nome do download casa com `/^escala-semana-\d{4}-\d{2}\.pdf$/`.
  - `"PDF dos domingos baixa escala-domingos-AAAA-MM.pdf"`.
  - `"usuário comum também vê os dois botões"`.
  - O teste de erro que já existe (`"Não foi possível gerar o PDF."`) passa a valer para os dois botões.
- [ ] **Step 2: Rodar** `npx vitest run src/screens/Calendario.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - Os botões se chamam **"PDF da semana"** e **"PDF dos domingos"** e usam o ícone `Download`.
  - Cada um tem seu próprio estado "Gerando…". Os dois ficam desabilitados enquanto qualquer um gera.
  - `baixarPdf` vira `baixar(nome: string, gerar: () => Promise<Blob>)`.
- [ ] **Step 4: Rodar** `npx vitest run src/screens/Calendario.test.tsx`, `npm run lint` e `npm run build`. Esperado: PASS. Este é o primeiro build verde desde a Task 4.
- [ ] **Step 5: Commit**: `feat(calendario): botões para o PDF da semana e o PDF dos domingos`.

---

### Task 7: Documentação e verificação final

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Atualizar o `CLAUDE.md`.**
  - **`src/lib/`:** `escala.ts` passa a ter `escalaDaSemana` e `escalaDosDomingos`, e `Tipografia` substitui `Patamar`/`patamarDe`.
  - **`src/pdf/`:** reescreva os parágrafos `EscalaPdf.tsx` / Patamar como dois documentos de largura fixa e altura automática; o teto só horizontal; `verificacao.test.tsx` medindo estouro de palavra. Mantenha as partes que continuam valendo: caixa alta, fontes/WOFF, mono só 400, a guarda do `"tarde"`, o `lineHeight`.
  - **Esquema:** inclua `0004_ponto_parada.sql` e `0007_paradas_multiplas.sql` na lista de migrações.
  - **Regras de domínio:** descreva os pinos — N por quadra, valem os da saída mais recente, uma saída mais antiga é bloqueada e cada pino tem observação.
- [ ] **Step 2: Rodar** `npm run lint`, `npm run build` e `npm run test`. Esperado: tudo PASS.
- [ ] **Step 3: Verificar no navegador.** `npm run dev`, com teto de memória se necessário. Com Playwright, abra o Calendário e baixe os dois PDFs. Em `MarcarQuadras`, faça a tela abrir e os painéis aparecerem. Gravar pinos de verdade exige a migração `0007` aplicada no banco: **se não estiver**, diga isso no relatório em vez de forçar. Ao terminar, encerre o dev server e o navegador.
- [ ] **Step 4: Commit**: `docs: pontos de parada múltiplos e escala em duas tabelas no CLAUDE.md`.
