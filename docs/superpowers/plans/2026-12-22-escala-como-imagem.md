# Escala como imagem — Plano

**Spec:** `docs/superpowers/specs/2026-12-22-escala-como-imagem-design.md`

## Task 1: rasterizar e entregar

- Instalar `pdfjs-dist` em `dependencies`.
- Criar `src/pdf/imagem.ts`:
  - `pdfParaPng(pdf: Blob, escala = 2): Promise<Blob>`, com o pdf.js e o worker vindo de
    `pdfjs-dist/build/pdf.worker.min.mjs?url`;
  - `entregar(arquivo: File): Promise<void>`, que compartilha no celular e baixa no
    computador. Um `AbortError` do compartilhamento não é erro.
- `Calendario.tsx`:
  - os botões passam a ser "Imagem da semana" e "Imagem dos domingos", e o fluxo vira
    gerar PDF → `pdfParaPng` → `entregar(new File([png], "escala-<qual>-AAAA-MM.png"))`;
  - testes:
    - o nome do arquivo `.png`;
    - o compartilhamento é chamado quando `canShare` é verdadeiro e o ponteiro é coarse;
    - o download acontece no computador;
    - cancelar o compartilhamento não mostra toast;
    - a falha mostra "Não foi possível gerar a imagem.".
- `vite.config.ts`: acrescentar ao `globIgnores` os chunks do pdf.js, conferindo os nomes
  no `dist/sw.js`.
- `CLAUDE.md`: atualizar.
- Verificação no navegador (Playwright): logar não é necessário para gerar a imagem? É,
  porque o Calendário fica atrás do login. Por isso, verificar a rasterização com um teste
  de navegador fora do app, ou pedir o login ao usuário.
