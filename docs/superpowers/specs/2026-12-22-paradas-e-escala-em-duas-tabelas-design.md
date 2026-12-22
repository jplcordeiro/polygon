# Vários pontos de parada com observação, e a escala em duas tabelas — Design

**Data:** 2026-12-22
**Status:** aprovado no brainstorming, pré-implementação

São duas mudanças independentes, entregues juntas.

---

## Parte 1 — Vários pontos de parada por quadra, cada um com observação

### Problema

Num grupo grande, a saída se divide e trabalha os dois lados da quadra ao mesmo tempo,
e cada metade para num lugar diferente. Hoje `ponto_parada` tem
`primary key (territorio_id, quadra_id)`: um pino por quadra, e o segundo substitui o
primeiro (`pararEm` faz `upsert` nessa chave). Falta também onde anotar o detalhe da
parada ("paramos na casa 120").

### Metas

- Uma quadra pode ter **N pinos**, e cada um tem uma **observação opcional** em texto livre.
- Quem abre o território depois, no `Campo` ou no `MarcarQuadras`, vê os pinos e lê a nota.

### Não-metas

- Nota por saída, por território ou por dia. A nota é **do pino** (decisão do usuário).
- Editar a posição de um pino. Para mudar de lugar, remove e põe de novo.

### Abordagens consideradas

- **Escolhida: os pinos da mesma saída se somam, e uma saída nova substitui os da anterior
  naquela quadra.** Funciona como hoje ("onde paramos da última vez"), mas com N pinos.
- Acumular os pinos de todas as saídas até a quadra ser feita: com o tempo, pinos velhos
  se empilham e confundem quem chega.
- Limitar a 2 pinos por quadra: um teto sem motivo, e o código não fica mais simples.

### Desenho

**Esquema** (`supabase/migrations/0007_paradas_multiplas.sql`; o humano roda no SQL
Editor e depois commita):

- `ponto_parada` ganha `id uuid primary key default gen_random_uuid()`. A PK antiga
  `(territorio_id, quadra_id)` sai.
- Nova coluna `observacao text` (nula = sem nota).
- A FK composta para `saida_territorio` com `on delete cascade` continua como está.
- As policies de `0005_admin.sql` (`admin_escreve_ponto_parada`, `todos_leem_ponto_parada`)
  não dependem da PK, então ficam. A migração não mexe nelas.
- Índice em `(territorio_id, quadra_id)` para as leituras por quadra.
- As linhas existentes ganham um `id` e continuam válidas.

**Regra derivada (`src/lib/quadras.ts`):**

- `paradaAtualDe` passa a devolver `Map<quadraId, Parada[]>`. Para cada quadra da rodada que
  ainda não foi feita, entram **os pinos da saída mais recente que deixou pino nela**
  (ordem por `data` da saída; empate entre saídas do mesmo dia resolvido pelo `created_at`
  do pino mais novo).
- `progressoDe().emAndamento` continua contando **quadras**, e não pinos: é o `size` do Map.
- `Parada` ganha `id` e `observacao`.

**Data layer (`src/lib/quadras.ts`):**

- `pararEm(saida_id, territorio_id, quadra_id, lng, lat, observacao)`:
  1. apaga os pinos dessa quadra que vêm de saídas com **data anterior** à desta saída;
  2. faz `insert` do novo pino e devolve a linha com `id`.
- **Quando a saída marcada é mais antiga que outra que já tem pinos na quadra** (decisão
  do assistente, dá para corrigir): a marcação é feita depois do campo, então dá para
  abrir uma saída passada. Nesse caso, a tela **bloqueia o pino novo** com um toast
  "Esta quadra já tem ponto de parada da saída de DD/MM". É o mesmo padrão do aviso de
  "já foi feita na saída de…". Isso evita que uma saída velha apague, sem avisar, os
  pinos e as notas de uma saída nova. Saídas do mesmo dia não se bloqueiam: os pinos se
  somam.
- `limparParada(id)`: apaga um pino pelo `id`.
- `limparParadasDaQuadra(territorio_id, quadra_id)`: usada quando a quadra é marcada como
  feita, porque aí todos os pinos dela somem (é o comportamento de hoje, agora no plural).
- `listParadas()` passa a ler também `id, observacao, created_at`.

**UI — `MarcarQuadras` (admin):**

- No modo **Paramos aqui**, tocar no mapa abre um painel curto com o campo
  "Observação (opcional)", placeholder "ex.: casa 120", e os botões **Salvar** e
  **Cancelar**. O pino só é gravado no Salvar. É escrita otimista, com rollback e toast em
  caso de erro, como as outras ações da tela.
- Tocar num pino existente, em qualquer modo, abre um painel com a nota (ou "Sem
  observação") e o botão **Remover**. **Isso muda o comportamento de hoje**, em que tocar no
  pino no modo parada o removia na hora: com uma nota dentro, remover com um toque perderia
  texto digitado.
- Os pinos que já existem na quadra **continuam lá**. Marcar um pino novo numa quadra que já
  tem pinos de *outra* saída substitui esses pinos, como a regra acima.
- Marcar a quadra como **Feita** limpa todos os pinos dela.

**UI — `Campo` e `Gestao` (leitura):**

- No `Campo`, tocar num pino mostra a nota num popup, só leitura. Um pino sem nota não abre
  nada ou mostra "Sem observação"; fica a critério do builder.
- Na `Gestao`, a contagem "em andamento" continua por quadra, e nada muda.

**`TerritorioPolygon`:**

- A prop `paradas` passa a carregar `{ id, quadraId, lng, lat, observacao }`, e a key do
  `Marker` vira `id`.
- `onParadaClick(id)` substitui `onParadaClick(quadraId)`.
- O pino com nota pode ter um marcador visual discreto (por exemplo, um ponto) para
  indicar que tem algo para ler. O visual fica com o builder, usando o skill
  `frontend-design`.

### Testes

- `quadras.test.ts`: `paradaAtualDe` com dois pinos da mesma saída (os dois contam), com
  pinos de duas saídas (só os da mais recente) e com a quadra feita (nenhum).
  `progressoDe().emAndamento` conta quadras, não pinos.
- `MarcarQuadras.test.tsx`: pôr o segundo pino na mesma quadra mantém o primeiro; a
  observação vai para `pararEm`; tocar no pino abre o painel e Remover chama
  `limparParada(id)`.
- `Campo.test.tsx`: tocar no pino mostra a nota.

---

## Parte 2 — A escala em duas tabelas: semana e domingos

### Problema e porquê

A escala é mandada no grupo do WhatsApp, e muitos irmãos são idosos. Na prática atual,
são **duas tabelas separadas**: uma da semana, em que a coluna de domingo fica vazia, e
outra só dos domingos, com 4 grupos saindo ao mesmo tempo de lugares diferentes. Cada uma
é enviada sozinha e precisa de **letra grande**. O PDF de hoje tem dois defeitos:

1. Os quadrados ficam maiores que o necessário, porque a página é fixa em 842 × 1400 pt e
   cada semana estica (`flexGrow`) até preenchê-la.
2. Não existe a tabela de domingos. O domingo aparece espremido como a primeira coluna,
   com as saídas empilhadas.

O usuário mandou as tabelas atuais só como referência de **forma**: as **cores não são
seguidas**, e ficam as do app.

### Metas

- O Calendário tem **dois botões**, cada um baixando **um arquivo**:
  - **PDF da semana**, `escala-semana-AAAA-MM.pdf`;
  - **PDF dos domingos**, `escala-domingos-AAAA-MM.pdf`.
- As duas páginas têm a **altura do conteúdo**. O react-pdf 4.5.1 aceita
  `size={{ width }}` sem `height` (`isHeightAuto` em `@react-pdf/layout`). A largura
  continua sendo o que define o tamanho aparente da letra na tela.
- A letra é a **maior que couber**, medida renderizando de verdade (ver Restrições).
- Tudo em caixa alta, nas fontes Atkinson Hyperlegible de hoje.

### Não-metas

- Grupo de serviço como entidade. O texto dos grupos continua em `saida.observacao`, como a
  importação já grava ("Esperança · Tubiacanga"). Grupos seguem fora do escopo.
- Mudar a tela do Calendário, que já tem a faixa de domingos desde `91ed7bf`.
- Imprimir em papel.

### Abordagens consideradas

- **A:** página com altura automática, mantendo as 7 colunas. É a menor mudança, mas o
  domingo continua espremido e misturado com a semana. Descartada.
- **B:** um PDF com grade de segunda a sábado e uma faixa de domingos embaixo, como o app.
  Proposta inicial.
- **Escolhida: B em dois arquivos.** Assim cada tabela vai sozinha para o grupo, como já se
  faz hoje.

### Desenho

**`src/lib/escala.ts`:** continua sendo a modelagem pura, testável sem renderizar nada.

- `escalaDaSemana(mes, saidas, territorios, publicadores, aviso, hoje)` monta as semanas
  **só de segunda a sábado** (6 dias por linha), com as mesmas regras de hoje:
  - dias de fora do mês ficam vazios;
  - o `"tarde"` aparece como marcador;
  - "a definir" quando não há dirigente;
  - os territórios vão numa linha só, com o rótulo uma vez.
  
  Uma semana em que todos os dias de segunda a sábado são de outro mês não entra; isso
  acontece quando o mês começa num domingo.
- **A observação aparece sempre, nas duas tabelas** (decisão do assistente). Nos dias de
  semana ela traz "Cartas 18:30", "(Condomínio)" e coisas assim, que hoje somem quando o
  dia tem duas saídas. Como a altura agora acompanha o conteúdo, não há mais motivo para
  descartá-la. Na semana, ela fica na última linha da célula, como hoje.
- `escalaDosDomingos(...)` devolve **uma linha por domingo do mês**. Cada linha tem as
  saídas daquele domingo, na ordem de `saidasDoDia`. O número de colunas é o maior número
  de saídas num domingo do mês, com mínimo 1. Num domingo com menos saídas, as células que
  sobram ficam vazias.
- O `Patamar` é recalculado para as duas formas (ver Restrições). Os limites de letras
  (`letrasDo*`) continuam como guarda contra nomes absurdos.
- `escalaDoMes` e o `EscalaPdf` de 7 colunas **são removidos**, junto com seus testes.

**`src/pdf/`:**

- `EscalaSemanaPdf.tsx`:
  - cabeçalho "Saídas de campo · Dezembro 2026";
  - faixa com SEG a SÁB;
  - a grade;
  - rodapé com "Avisos do mês" e "Gerado em".
  
  Mantém a matiz por dia da semana, o `lineHeight` explícito (1.12 / 1.05), o número do dia
  em mono à direita e o texto centralizado.
- `EscalaDomingosPdf.tsx`:
  - cabeçalho "Saídas de campo · Domingos · Dezembro 2026";
  - uma linha por domingo;
  - em cada célula, nesta ordem, que é a que os irmãos já leem na tabela atual:
    1. **"Domingo 06"**, como cabeçalho da célula;
    2. **local**, a manchete;
    3. **grupos**, que é a observação;
    4. **território**;
    5. **dirigente** (ou "a definir").
  
  Não há marcador "tarde", porque domingo é de manhã. Se aparecer uma saída à tarde num
  domingo, ela mostra o marcador como na semana. Avisos e "Gerado em" vão no rodapé.
- `fontes.ts` não muda. A regra continua: mono só no peso 400, e nada em negrito usa mono.
- As duas continuam carregadas por `import()` dinâmico, fora do precache do PWA. O padrão
  do `globIgnores` em `vite.config.ts` precisa cobrir os nomes novos dos chunks.

**`Calendario.tsx`:**

- `Baixar PDF` vira dois botões: **PDF da semana** e **PDF dos domingos**, cada um com seu
  "Gerando…". Os dois aparecem para admin e para comum, como hoje.
- Os dois reaproveitam o mesmo fluxo de download (blob → link → revoke), extraído numa
  função local.

### Restrições

- **O teto agora é só horizontal.** Com altura automática, não existe mais quebra de página
  nem truncamento vertical. O que limita é a palavra mais longa ("CONGREGAÇÃO", em negrito,
  caixa alta) caber na largura da coluna, porque `registerHyphenationCallback` não quebra
  palavra e o estouro é silencioso.
- **Largura da página:** a semana fica em 842 pt, o que dá 6 colunas de ~136 pt, contra
  ~117 pt hoje. Nos domingos, o builder escolhe uma largura em que 4 colunas deixem a letra
  maior que a da semana. Lembrar que, na tela, o tamanho aparente da letra é
  `fontSize ÷ largura`, então página mais larga só compensa se as quebras de linha caírem.
- **O `Patamar` sai de medição, não de olho.** `verificacao.test.tsx` passa a gerar PDFs de
  verdade das duas tabelas, para agosto/2026 (6 semanas) e setembro/2026 (5 semanas), e
  checa:
  - uma página por arquivo;
  - as fontes embutidas;
  - que nenhuma palavra estoura a coluna. Mede-se a largura com o fontkit da fonte
    registrada, ou, na falta dele, compara-se a altura de cada texto com a de uma linha.
  
  Com altura automática, a densidade (saídas por dia) já não ameaça a página. Ela só
  aumenta a altura. O `Patamar` então pode depender **só da largura da coluna**, e não
  mais de semanas × densidade, **se a medição confirmar**. Caso contrário, mantém-se a
  tabela por densidade.
- O `CLAUDE.md` descreve o PDF de 842 × 1400 em detalhe, e essa seção precisa ser
  reescrita para o desenho novo.

### Testes

- `escala.test.ts`:
  - a semana não tem domingo;
  - uma semana toda fora do mês some;
  - os domingos têm uma linha por domingo e o número de colunas igual ao do domingo mais
    cheio;
  - a ordem das saídas;
  - a observação vira a linha de grupos.
- `verificacao.test.tsx`: as duas tabelas, nos dois meses, em várias densidades, com uma
  página cada, as fontes certas e nenhum estouro de palavra.
- `Calendario.test.tsx`: os dois botões existem e cada um gera o arquivo com o nome certo.

---

## Fica com o builder

- O visual dos painéis de pino (criar e ver/remover) e do marcador de "pino com nota". O
  usuário pediu o skill `frontend-design` para os ajustes visuais, dentro da paleta e dos
  tokens de `src/index.css`.
- O visual das duas tabelas de PDF, dentro da paleta do app (`COR`/`MATIZ` de hoje). As
  cores da tabela de referência não são seguidas.
- Os tamanhos de letra exatos, sempre por medição.
- A largura da página dos domingos.
