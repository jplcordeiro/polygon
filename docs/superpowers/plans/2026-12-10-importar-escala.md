# Importar escala — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um admin sobe uma foto ou PDF da escala no Calendário; o Claude lê a tabela numa Supabase Edge Function, o app associa as linhas a publicadores e territórios, e uma tela de conferência grava as saídas marcadas.

**Architecture:** Edge Function `ler-escala` (Deno) confere `eh_admin()`, chama `claude-opus-5-5` com structured output e devolve linhas brutas. No navegador, `src/lib/importacao.ts` prepara o arquivo, chama a função e expande/associa as linhas numa função pura (`associarLinhas`). `src/screens/ImportarEscala.tsx` é um `Sheet` de conferência que grava com `criarSaidas()`.

**Tech Stack:** React 19 + TS + Vite, Supabase JS (`functions.invoke`), Deno Edge Function com `npm:@anthropic-ai/sdk`, Vitest + Testing Library, shadcn (`Sheet`, `Checkbox`, `Select`, `Input`).

**Spec:** `docs/superpowers/specs/2026-12-10-importar-escala-design.md`

## Global Constraints

- Sem comentários no código (`CLAUDE.md`).
- Textos de interface em português; nomes de código em português, como no resto do projeto.
- UI nunca chama `supabase` direto: tudo passa por `src/lib/`.
- Modelo `claude-opus-5-5`, `output_config.effort: "high"`, structured output, beta `server-side-fallback-2026-07-01` com `fallbacks: "default"`.
- `ANTHROPIC_API_KEY` só como segredo do Supabase; nunca `VITE_`.
- Nunca apagar/substituir saídas existentes.
- Observação: `["Cartas 18:30" se cartas, grupo].filter(Boolean).join(" · ") || null`.
- Linha `"dia"` → período `manha`; linha `"semanal"` → período `tarde`, uma saída por ocorrência do dia da semana no mês.
- Imagens reduzidas a no máximo 2000px no maior lado, JPEG qualidade 0.85; PDF até 10 MB.
- Botão "Importar escala" só para admin.

## Review Focus

1. **Leitura demorada** — Opus com effort `high` sobre uma imagem pode levar dezenas de segundos; a tela precisa mostrar "Lendo a escala…" e não travar nem permitir duplo envio (Task 4: botão desabilitado durante a leitura).
2. **Reimportar o mesmo mês** — tudo que já existe deve sair desmarcado, inclusive as tardes expandidas (Task 2: teste de reimportação completa).
3. **Nome com acento/caixa diferente** (`"JOSE"` vs `"José Ribeiro"`) — deve associar (Task 2: teste de normalização).
4. **Território `"06"` vs cadastro `"6"`** — deve associar (Task 2).
5. **Erro da função (403, 502, rede)** — toast em português e volta para a escolha do arquivo, sem abrir conferência vazia (Task 4).

---

### Task 1: Edge Function `ler-escala`

**Files:**
- Create: `supabase/functions/ler-escala/index.ts`
- Create: `supabase/functions/ler-escala/prompt.ts`
- Create: `supabase/functions/ler-escala/deno.json`

**Interfaces:**
- Produces (HTTP, consumido pela Task 3):
  - Request JSON `{ arquivo: string; tipo: "image/jpeg" | "image/png" | "application/pdf"; ano: number; mes: number }`
  - 200 → `LeituraEscala` = `{ mesLido: string | null; linhas: LinhaLida[] }`
  - `LinhaLida` = `{ quando: { tipo: "dia"; dia: number } | { tipo: "semanal"; diaSemana: number }; local: string | null; dirigente: string | null; territorios: string[]; grupo: string | null; cartas: boolean }`
  - 401 sem login, 403 não admin, 400 entrada inválida, 502 leitura falhou. Corpo de erro `{ erro: string }` em português.

- [ ] **Step 1:** `prompt.ts` exporta `ESQUEMA` (JSON Schema do `LeituraEscala`, `additionalProperties: false` e `required` em todos os objetos; `quando` como objeto com `tipo` enum `["dia","semanal"]`, `dia` e `diaSemana` inteiros anuláveis — structured output não aceita `oneOf` complexo de forma confiável, então o schema achata e a função normaliza) e `instrucoes(ano: number, mes: number): string` com as regras do spec ("Como a tabela é lida"): leitura fiel, linha principal de cada dia = `dia`, linhas do fim = `semanal` com `diaSemana` (0 = domingo), sexta de cartas com `cartas: true`, grupo separado, `mesLido` do cabeçalho se houver, números de território como escritos.
- [ ] **Step 2:** `index.ts` com `Deno.serve`: CORS (`Access-Control-Allow-Origin: *`, headers `authorization, x-client-info, apikey, content-type`), `OPTIONS` → 200; valida corpo; `createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization } } })` + `rpc("eh_admin")`; chama `client.beta.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: { effort: "high", format: { type: "json_schema", schema: ESQUEMA } }, system: instrucoes(...), messages: [{ role: "user", content: [bloco image|document, { type: "text", text: "Leia a escala." }] }] })`; `stop_reason !== "end_turn"` → 502; junta os blocos `text`, `JSON.parse`, normaliza `quando` para a união discriminada; responde 200.
- [ ] **Step 3:** `deno.json` com imports `npm:@anthropic-ai/sdk@^1.19.0` e `npm:@supabase/supabase-js@^2`.
- [ ] **Step 4:** Verificar que `npm run build` e `npm run lint` continuam passando (a pasta não entra no `tsc`; o oxlint lê).
- [ ] **Step 5: Commit** `feat(importar): edge function que lê a escala com o Claude`

### Task 2: Associação pura

**Files:**
- Create: `src/lib/importacao.ts`
- Test: `src/lib/importacao.test.ts`

**Interfaces:**
- Consumes: `iso`, `Mes` (`src/lib/saidas.ts`); `Publicador`, `Territorio`, `Saida`, `Periodo` (`src/lib/types.ts`).
- Produces:
  - tipos `Quando`, `LinhaLida`, `LeituraEscala` (formas da Task 1)
  - `type Aviso = { tipo: "dirigente-aproximado" | "dirigente-nao-encontrado" | "territorio-nao-encontrado" | "ja-existe" | "data-invalida"; texto: string }`
  - `interface LinhaConferencia { chave: string; grupo: string | null; data: string; periodo: Periodo; local: string | null; publicador_id: string | null; observacao: string | null; territorio_ids: string[]; marcada: boolean; avisos: Aviso[]; lido: { dirigente: string | null; territorios: string[] } }` — `grupo` é a chave do grupo semanal (`"semanal-<índice da linha lida>"`) ou `null`.
  - `normalizar(texto: string): string`
  - `associarDirigente(lido: string | null, publicadores: Publicador[]): { publicador_id: string | null; aviso: Aviso | null }`
  - `associarTerritorios(lidos: string[], territorios: Territorio[]): { territorio_ids: string[]; avisos: Aviso[] }`
  - `associarLinhas(leitura: LeituraEscala, mes: Mes, publicadores: Publicador[], territorios: Territorio[], existentes: Saida[]): LinhaConferencia[]` — ordenado por `data`, depois `periodo` (manhã antes).

- [ ] **Step 1: Testes que falham** em `importacao.test.ts` (dados: mês `{ano: 2026, mes: 9}`; publicadores `José Ribeiro`, `Kleber Souza`, `Ana Lima`, `Ana Costa`; territórios `6`, `12`):
  - `normalizar("  JOSÉ   Ribeiro ")` → `"jose ribeiro"`.
  - `associarDirigente("José Ribeiro")` → id do José, sem aviso; `"JOSE RIBEIRO"` → idem; `"Jose R."` → José com aviso `dirigente-aproximado`; `"Kleber"` → Kleber com `dirigente-aproximado`; `"Ana"` → `null` + `dirigente-nao-encontrado` (ambíguo); `"Pedro"` → `null` + `dirigente-nao-encontrado`; `null`/`""` → `null`, sem aviso.
  - `associarTerritorios(["06", "12", "99"])` → ids de 6 e 12, um aviso `territorio-nao-encontrado` com texto contendo `"99"`.
  - `associarLinhas`: linha `{tipo:"dia", dia: 6}` → uma linha `2026-09-06`, `manha`, marcada.
  - linha `{tipo:"semanal", diaSemana: 2}` → 5 linhas (terças de set/2026: 1, 8, 15, 22, 29), todas `tarde`, mesmo `grupo`, mesmo `publicador_id`.
  - `cartas: true, grupo: "Grupo 2"` → observação `"Cartas 18:30 · Grupo 2"`; só cartas → `"Cartas 18:30"`; só grupo → `"Grupo 2"`; nenhum → `null`.
  - saída existente `2026-09-08`, `tarde`, local `"Casa da Ana"` e linha semanal de terça com local `" casa da ana "` → a de 08/09 desmarcada com `ja-existe`; as outras marcadas.
  - reimportação: `existentes` = todas as saídas que a própria leitura gera → nenhuma linha marcada.
  - duas linhas lidas iguais (mesmo dia, local) → a segunda desmarcada com `ja-existe`.
  - `{tipo:"dia", dia: 31}` em setembro → desmarcada com `data-invalida`.
- [ ] **Step 2:** `npx vitest run src/lib/importacao.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar. `normalizar`: `normalize("NFD")`, remove `\p{Diacritic}`, minúsculas, colapsa espaços, `trim`. Dirigente: igual normalizado → associa; senão palavras lidas sem ponto final, cada uma prefixo de uma palavra distinta do nome, na ordem → candidatos; exatamente 1 → aproximado. Território: compara `numero` sem zeros à esquerda (`replace(/^0+(?=\d)/, "")`). Data inválida: `iso()` cai em outro mês → compare com `mesmoMes`.
- [ ] **Step 4:** `npx vitest run src/lib/importacao.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(importar): associação das linhas lidas a publicadores e territórios`

### Task 3: Preparar o arquivo e chamar a função

**Files:**
- Modify: `src/lib/importacao.ts`
- Test: `src/lib/importacao.test.ts`

**Interfaces:**
- Consumes: `supabase` (`src/lib/supabase.ts`), `LeituraEscala` (Task 2).
- Produces:
  - `class ErroImportacao extends Error {}` — mensagem pronta para toast.
  - `lerEscala(arquivo: File, mes: Mes): Promise<LeituraEscala>`
  - `prepararArquivo(arquivo: File): Promise<{ arquivo: string; tipo: "image/jpeg" | "image/png" | "application/pdf" }>`

- [ ] **Step 1: Testes que falham** (com `vi.mock("./supabase")` expondo `supabase.functions.invoke`):
  - PDF de 11 MB → rejeita com `ErroImportacao` cuja mensagem contém `"10 MB"`.
  - tipo `text/plain` → rejeita com `ErroImportacao` (`"Envie uma imagem ou um PDF."`).
  - PDF pequeno → `invoke("ler-escala", { body: { arquivo: <base64>, tipo: "application/pdf", ano, mes } })` e devolve o `data`.
  - `invoke` devolve `error` → rejeita com `ErroImportacao`; se o corpo do erro tem `{ erro }`, a mensagem é essa.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar. PDF: `arrayBuffer` → base64. Imagem: `createImageBitmap` + `OffscreenCanvas`/`canvas` redimensionado para ≤2000px, `convertToBlob({ type: "image/jpeg", quality: 0.85 })` → base64, tipo `image/jpeg`. Erro de `invoke`: `FunctionsHttpError` traz `context` (Response) — ler `await context.json()` com `try`. Sem conexão / outros → `"Não foi possível ler a escala. Tente novamente."`
- [ ] **Step 4:** Rodar → PASS. (A redução de imagem não é testada em jsdom; é verificada à mão.)
- [ ] **Step 5: Commit** `feat(importar): envio do arquivo para a leitura`

### Task 4: Tela de conferência e botão no Calendário

**Files:**
- Create: `src/screens/ImportarEscala.tsx`
- Test: `src/screens/ImportarEscala.test.tsx`
- Modify: `src/screens/Calendario.tsx` (botão no cabeçalho, ao lado de "Baixar PDF"; montagem do `ImportarEscala`)
- Modify: `src/screens/Calendario.test.tsx` (botão visível para admin, ausente para comum)

**Interfaces:**
- Consumes: `lerEscala`, `associarLinhas`, `associarTerritorios`, `ErroImportacao`, `LinhaConferencia` (Tasks 2–3); `criarSaidas`, `EntradaSaida`, `Mes`, `MES_NOME`, `DIA_SEMANA`, `diaDaSemana`, `diaDe`, `listSaidas`, `iso` (`saidas.ts`).
- Produces: `ImportarEscala({ aberto, mes, publicadores, territorios, existentes, onFechar, onImportado }: { aberto: boolean; mes: Mes; publicadores: Publicador[]; territorios: Territorio[]; existentes: Saida[]; onFechar: () => void; onImportado: () => void })`.

- [ ] **Step 1: Testes que falham** em `ImportarEscala.test.tsx` (mock de `../lib/importacao` mantendo `associarLinhas` real e mockando `lerEscala`; mock de `../lib/saidas` com `criarSaidas`; mock de `sonner`):
  - escolher arquivo (input com label `"Arquivo da escala"`) → mostra `"Lendo a escala…"` e o input fica desabilitado; ao resolver, lista as linhas.
  - linha semanal aparece sob o título `"Terças à tarde — 5 saídas"`.
  - linha com `dirigente-nao-encontrado` mostra o texto lido (`lido: "Pedro"`).
  - linha `ja-existe` aparece desmarcada com o texto `"já existe"`.
  - botão `"Importar N"` reflete as marcadas; desmarcar uma linha diminui N.
  - editar o local no título do grupo semanal muda o local de todas as linhas do grupo (verificado nas chamadas a `criarSaidas`).
  - "Importar" chama `criarSaidas(entrada)` uma vez por linha marcada, com `data`, `periodo`, `local`, `publicador_id`, `observacao`, `territorio_ids`; no fim `toast.success("N saídas importadas.")` e `onImportado`.
  - falha na 3ª gravação → `toast.error` com quantas entraram; as 2 primeiras somem da lista; o painel continua aberto.
  - `lerEscala` rejeita com `ErroImportacao("x")` → `toast.error("x")` e volta para a escolha de arquivo.
  - `mesLido` divergente → aviso no topo contendo o mês lido.
- [ ] **Step 2:** `npx vitest run src/screens/ImportarEscala.test.tsx` → FAIL.
- [ ] **Step 3: Implementar `ImportarEscala`** como `Sheet` (`side="right"`, `w-full sm:max-w-2xl overflow-y-auto`, como o painel do dia). Estados `escolher | lendo | conferir | gravando`. Linhas avulsas renderizadas uma a uma; grupos semanais com um cabeçalho editável (local, dirigente, territórios, observação) que aplica a todas e, abaixo, uma caixa por data. Por linha: `Checkbox`, rótulo `"dom 06 · manhã"`, `Input` de local, `Select` de dirigente (`"A definir"` + publicadores), `Input` de territórios (números separados por vírgula, reassociados com `associarTerritorios` ao sair do campo — mais simples que um multi-select e espelha o que está na tabela), `Input` de observação, avisos em `text-ocre` com ícone `TriangleAlert`. Rodapé fixo: `Cancelar` e `Importar N` (desabilitado com N = 0 ou gravando).
- [ ] **Step 4: Ligar no Calendário**: estado `importando`, botão `Importar escala` (ícone `FileUp`) visível só com `admin`; `ImportarEscala` recebe `mes`, `publicadores`, `territorios`, `saidas`; `onImportado` → `carregar()`. Teste em `Calendario.test.tsx`: botão presente com `AdminContext` padrão e ausente com `AdminContext.Provider value={false}`.
- [ ] **Step 5:** `npm run test`, `npm run build`, `npm run lint` → tudo passa.
- [ ] **Step 6: Commit** `feat(importar): conferência da escala lida no Calendário`

### Task 5: Documentação

**Files:**
- Modify: `CLAUDE.md`
- Modify: `.env.example` (o arquivo já é todo comentado; acrescentar uma linha dizendo que `ANTHROPIC_API_KEY` mora nos segredos do Supabase, não aqui)

- [ ] **Step 1:** `CLAUDE.md`: na Architecture, `supabase/functions/ler-escala` como a única exceção ao "no backend server" (o que faz, que confere `eh_admin()`, modelo, structured output); em `src/lib/`, `importacao.ts` e `associarLinhas()` pura; em `src/screens/`, `ImportarEscala`; regra de domínio "grupo vai em `observacao`" e "linhas da tarde valem para o mês inteiro"; em Secrets, `ANTHROPIC_API_KEY` como segredo do Supabase; em Commands, `supabase functions deploy ler-escala`.
- [ ] **Step 2: Commit** `docs: importação da escala no CLAUDE.md`

### Validação manual (depois do deploy, pelo usuário ou com ele)

- `supabase secrets set ANTHROPIC_API_KEY=…` e `supabase functions deploy ler-escala`.
- Importar a escala de exemplo; conferir cada linha contra o papel; guardar a resposta JSON como fixture em `src/lib/importacao.test.ts`.
