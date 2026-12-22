# Importar escala — ler uma foto ou PDF da tabela e criar as saídas do mês — Design

**Data:** 2026-12-10
**Status:** aprovado no brainstorming, pré-implementação

## Problema

A escala de saídas do mês chega pronta como uma tabela (foto ou PDF), e hoje cada saída
é redigitada à mão no Calendário: dia, ponto de encontro, dirigente, territórios, grupo.
A feature lê essa tabela com o Claude e transforma em saídas, para um admin conferir e
importar de uma vez.

## Metas

- Um admin sobe **uma imagem (JPG/PNG) ou um PDF** pela tela do Calendário.
- O Claude lê a tabela e devolve as linhas; o app as associa a publicadores e territórios.
- **Nada é gravado sem conferência.** Uma tela lista as saídas lidas, editáveis, com
  avisos onde a leitura ou a associação não é segura; o admin importa as marcadas.
- Funciona igual em `localhost:3000`, no celular (LAN, `:3001`) e na Vercel.

## Não-metas

- **Grupos de serviço não viram entidade.** O grupo lido vai para `saida.observacao`
  como texto. Grupos continuam fora do escopo (`CLAUDE.md`).
- Não substitui nem apaga saídas existentes — só acrescenta.
- Não usa a coluna `saida.hora` (existe no banco, nenhuma tela a usa).
- Não muda o PDF da escala.

## Anti-metas (falharia mesmo "funcionando")

- **Apagar saídas para reimportar.** `quadra_feita` cascateia de `saida`: apagar uma
  saída apaga as quadras marcadas nela — o registro do trabalho de campo. Por isso não
  existe "substituir o mês".
- **Expor a chave da Anthropic.** Tudo que começa com `VITE_` vai para o bundle público.
- **Gravar um dirigente ou território errado em silêncio.** Na dúvida, a linha fica
  marcada com ⚠ e quem decide é o admin.
- **Um comum disparar a leitura** (e gastar créditos). A função recusa quem não é admin.

## Restrições do domínio

- `saida`: `data`, `periodo` (`manha` | `tarde`), `local`, `publicador_id` (nulo = "a
  definir"), `observacao`, territórios via `saida_territorio`. Um dia tem N saídas.
- O dirigente é FK para `publicador` — o nome lido precisa virar um `publicador_id`.
- Território é identificado por `territorio.numero` (texto).
- Escrita em `saida` só para `eh_admin()` (RLS, `0005_admin.sql`).
- O app não tem servidor próprio; o acesso ao banco é direto, controlado por RLS.

## Como a tabela é lida (regras dadas pelo usuário)

- **Cada dia** traz ponto de encontro, dirigente, grupo e **o número do território**.
- **A tabela não informa período.** A linha principal de cada dia é **manhã**.
- **As linhas no fim da tabela são as saídas da tarde**: terça e quinta têm duas saídas
  (a principal de manhã, a do fim à tarde).
- **As linhas da tarde valem para o mês inteiro.** São sempre a mesma saída, com os
  mesmos dirigentes: uma linha "terça à tarde" vira uma saída de tarde **em cada terça
  do mês**, repetindo local, dirigente, território (se a linha trouxer) e grupo.
- **Sexta: arranjo de cartas no Salão do Reino às 18:30**, também no fim da tabela e
  também recorrente. Vira saída de **tarde** em cada sexta, `local` = o lido (Salão do
  Reino), e a observação começa com `"Cartas 18:30"`.
- O grupo vai para a observação. Quando há grupo e marcador de cartas, os dois se
  juntam: `"Cartas 18:30 · Grupo 2"`.

> **Pendente: uma escala real de exemplo.** O formato exato (onde ficam as linhas do
> fim, como aparece o número do território, como o dia está escrito) só se confirma
> vendo uma. O prompt da função é escrito e ajustado contra esse exemplo.
> Sem ele, o prompt é escrito pelas regras acima e validado na primeira importação real.

## Abordagens consideradas

| | Onde chama o Claude | Troca |
|---|---|---|
| **A. Supabase Edge Function** (escolhida) | `supabase/functions/ler-escala` | Funciona igual de qualquer origem; o login do usuário segue pelo `supabase.functions.invoke`; o teste de admin reusa `eh_admin()`. O deploy é manual, como as migrations. |
| B. Função da Vercel (`/api/ler-escala`) | junto do site | O deploy vai com o site, mas `npm run dev` não roda `/api` (exigiria `vercel dev`), e a verificação de JWT e de admin seria escrita do zero. |
| C. Direto do navegador | — | Descartada: expõe a chave. |

**Escolhida: A**, pelo usuário.

## Desenho

### Visão geral

```
Calendário (admin) ── botão "Importar escala"
   └─ escolhe arquivo ─► prepara (imagem reduzida / PDF como está), base64
        └─ supabase.functions.invoke("ler-escala", { arquivo, tipo, ano, mes })
             └─ Edge Function: confere eh_admin() ─► Claude (structured output) ─► linhas brutas
        ◄─ { linhas: LinhaLida[] }
   └─ associarLinhas(linhas, publicadores, territorios, saidasDoMes)   [puro, src/lib]
   └─ Tela de conferência ─► "Importar N" ─► criarSaidas() por linha marcada
```

### 1. Edge Function `supabase/functions/ler-escala/index.ts` (Deno)

- **Entrada** (POST JSON): `{ arquivo: string /* base64 */, tipo: "image/jpeg" | "image/png" | "application/pdf", ano: number, mes: number }`.
- **CORS**: responde `OPTIONS` e envia os cabeçalhos CORS padrão do Supabase nas respostas
  (o app chama de `localhost`, do IP da LAN e do domínio da Vercel).
- **Admin**: cria um cliente Supabase com o `Authorization` recebido e chama
  `rpc("eh_admin")`. Se não for `true` → **403**. Sem login → **401**.
- **Claude**: `@anthropic-ai/sdk` (via `npm:`), modelo `claude-opus-5-5`,
  `output_config.effort: "high"`, structured output (`output_config.format` com JSON
  Schema) para devolver só o formato abaixo. A imagem vai como bloco `image`; o PDF como
  bloco `document` (base64, sem conversão). Recusas de segurança são tratadas com o
  fallback do servidor (`server-side-fallback-2026-07-01`, `fallbacks: "default"`), que é o
  padrão recomendado para esse modelo.
- **O prompt** recebe o mês/ano aberto e as regras da seção acima. Ele pede **leitura
  fiel**: nomes e números como estão escritos, sem tentar casar com cadastro (o Claude não
  recebe a lista de publicadores — a associação é do app, determinística e testável).
- **Saída**: `{ mesLido: string | null, linhas: LinhaLida[] }`, com:
  ```ts
  type Quando =
    | { tipo: "dia"; dia: number }               // linha principal: um dia do mês, manhã
    | { tipo: "semanal"; diaSemana: number };    // linha do fim: vale para todo esse dia
                                                 // da semana no mês (0 = domingo), tarde

  interface LinhaLida {
    quando: Quando;
    local: string | null;
    dirigente: string | null; // como escrito
    territorios: string[];    // números como escritos
    grupo: string | null;
    cartas: boolean;          // arranjo de cartas da sexta
  }
  ```
  `mesLido` é o mês que a tabela declara no cabeçalho, se houver, para avisar quando não
  bate com o mês aberto.
- **Erros**: `stop_reason` diferente de `end_turn`, ou JSON que não valida → **502** com
  mensagem em português; a tela mostra um toast e não abre a conferência.
- **Segredo**: `ANTHROPIC_API_KEY` em Supabase → Edge Functions → Secrets. Nunca no `.env`
  do frontend.

### 2. Lado do navegador: preparar e chamar

- `src/lib/importacao.ts` exporta `lerEscala(arquivo: File, mes: Mes): Promise<LeituraEscala>`.
- **Imagem**: reduzida no navegador (canvas) para no máximo ~2000px no maior lado e
  reexportada como JPEG ~0.85 — as fotos do celular passam de 10 MB, e a leitura não
  precisa de mais que isso. **PDF**: enviado como está; acima de 10 MB é recusado com
  mensagem.
- Usa `supabase.functions.invoke`, que já manda o token da sessão.

### 3. Associação — função pura `associarLinhas()` em `src/lib/importacao.ts`

Entrada: as `LinhaLida[]`, o mês, os publicadores, os territórios e as saídas já
existentes no mês. Saída: uma `LinhaConferencia` por linha:

```ts
interface LinhaConferencia {
  data: string;                 // ISO, montada de (mes, dia)
  periodo: Periodo;
  local: string | null;
  publicador_id: string | null;
  observacao: string | null;    // "Cartas 18:30 · Grupo 2" | "Grupo 2" | null
  territorio_ids: string[];
  marcada: boolean;
  avisos: Aviso[];              // o que a tela destaca
  lido: { dirigente: string | null; territorios: string[] }; // texto original, para mostrar
}
```

Regras:

- **Expansão**: uma `LinhaLida` com `quando.tipo === "dia"` gera **uma** linha de
  conferência, período `manha`. Com `"semanal"`, gera **uma por ocorrência** daquele dia
  da semana no mês, período `tarde` — cada uma com a sua checagem de "já existe", para
  que reimportar o mês não duplique as tardes. Na tela, as geradas por uma mesma linha
  semanal aparecem agrupadas sob um título ("Terças à tarde — 4 saídas"), e editar
  dirigente, local, territórios ou observação no título vale para todas. A caixa de marcar
  continua sendo por data (dá para tirar um feriado).
- **Data**: `iso(mes, dia)`. Dia inexistente no mês (ex.: 31 em novembro) → aviso
  `data-invalida`, linha desmarcada.
- **Dirigente** — compara nomes normalizados (minúsculas, sem acento, espaços colapsados):
  1. nome igual a um publicador → associa;
  2. senão, um **único** publicador cujo nome contém todas as palavras lidas, como
     prefixos (`"Jose R."` → `"José Ribeiro"`; `"Kleber"` → `"Kleber Souza"` se for o
     único Kleber) → associa, com aviso leve `dirigente-aproximado` (mostra o texto lido
     ao lado);
  3. nenhum ou mais de um → `publicador_id: null` e aviso `dirigente-nao-encontrado`.
  Dirigente vazio na tabela → "a definir", sem aviso.
- **Territórios**: cada número lido, normalizado (trim, sem zeros à esquerda), comparado
  a `territorio.numero` normalizado. Não encontrado → aviso `territorio-nao-encontrado`
  com o número; os encontrados entram.
- **Observação**: `["Cartas 18:30" se cartas, grupo].filter(Boolean).join(" · ") || null`.
- **Já existe**: há uma saída no mesmo `data` + `periodo` com `local` normalizado igual
  → aviso `ja-existe`, linha **desmarcada**. Também vale para duas linhas iguais na
  própria leitura (a segunda sai desmarcada).
- **Mês**: se `mesLido` existe e não bate com o mês aberto → aviso geral no topo da
  conferência (não por linha).
- `marcada` é `true` por padrão, exceto `ja-existe` e `data-invalida`.

### 4. Tela de conferência — `src/screens/ImportarEscala.tsx`

- Aberta por um botão **"Importar escala"** no cabeçalho do Calendário, ao lado de
  "Baixar PDF", **só para admin** (`useAdmin()`).
- Painel lateral com o `Sheet` do shadcn, que já está no projeto (o `SaidaForm` usa o mesmo padrão); em tela pequena, ocupa a tela. Estados: escolher arquivo
  → lendo (spinner, "Lendo a escala…", pode levar dezenas de segundos) → conferência.
- Uma linha por saída, na ordem de data e período:
  `☑ | dom 03 manhã | ponto de encontro (input) | dirigente (select de publicadores, com "a definir") | territórios (multi-select) | observação (input)`.
  Avisos aparecem na linha (ícone ⚠ + texto curto, ex.: `lido: "Jose R."`).
- Rodapé: contador e `[Cancelar] [Importar N]`. Linhas com ⚠ **não bloqueiam** a
  importação — o admin decide.
- **Importar**: `criarSaidas()` uma por linha marcada, em sequência. Se uma falha, para,
  mostra quantas entraram e mantém o diálogo aberto com as restantes (as que entraram
  saem da lista). No fim: toast `"12 saídas importadas"`, fecha e recarrega o mês.
- No celular, a lista vira cartões empilhados (mesmos campos).

### 5. Testes

- `src/lib/importacao.test.ts` — **o grosso**: `associarLinhas()` cobrindo cada regra
  acima (expansão semanal em meses com 4 e 5 ocorrências do dia, cada uma com o seu
  "já existe"; nome exato, aproximado único, ambíguo, ausente, vazio; território com zero à
  esquerda e inexistente; observação com e sem cartas/grupo; já existe contra saída do
  banco e contra duplicata na leitura; dia inválido; mês divergente).
- `src/screens/ImportarEscala.test.tsx` — com `lerEscala` mockado: abre, mostra linhas e
  avisos, desmarca, edita o dirigente, importa só as marcadas, trata falha parcial;
  botão invisível para comum.
- A Edge Function não ganha teste automatizado (Deno, chamada paga). É validada à mão
  contra a escala de exemplo, e o JSON de resposta dessa validação vira fixture dos
  testes de `associarLinhas()`.

### 6. Operação e documentação

- Deploy da função é manual (`supabase functions deploy ler-escala`, com o
  `SUPABASE_ACCESS_TOKEN`) ou pelo editor do painel — no mesmo espírito das migrations.
- `ANTHROPIC_API_KEY` com créditos no Console da Anthropic (separado do plano claude.ai).
- Atualizar o `CLAUDE.md`: "não há servidor" passa a ter uma exceção
  (`supabase/functions/`), a seção de segredos ganha a chave da Anthropic (no Supabase,
  não no `.env`), e a regra do grupo-na-observação.
- Nenhuma migration.

## Decisões tomadas pelo usuário

- Grupo vai em `observacao`.
- Conferência antes de gravar.
- Territórios vêm da tabela; período pelas regras de posição (principal = manhã, fim =
  tarde de terça/quinta); cartas de sexta às 18:30 entram como saída da tarde.
- As linhas da tarde (e as cartas de sexta) valem para todas as ocorrências daquele dia
  da semana no mês, repetindo dirigente e local.
- Linhas que já existem aparecem desmarcadas com "já existe"; nunca substitui.
- Chamada ao Claude numa Supabase Edge Function.

## Decisões do construtor (podem ser revistas)

- Modelo `claude-opus-5-5`, effort `high`, structured output; associação fora do modelo.
- Mês = o aberto no Calendário; divergência só avisa.
- Associação de dirigente: exato → prefixo único → nada. Sem distância de edição
  (erra mais do que ajuda com nomes curtos).
- "Já existe" = mesma data + período + local normalizado.
- Imagem reduzida a ~2000px/JPEG no navegador; PDF até 10 MB.
- Falha parcial na gravação: para e mostra o que sobrou, sem desfazer o que entrou.
- Territórios inativos são aceitos (a tabela manda).
- Linha semanal sem território → as saídas da tarde ficam sem território; com
  território, ele se repete em todas.
- Edição no título de um grupo semanal propaga para todas as datas do grupo.
