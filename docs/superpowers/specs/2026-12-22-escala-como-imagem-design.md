# Escala como imagem — Design

**Data:** 2026-12-22
**Status:** aprovado

## Porquê

A escala vai para o grupo de WhatsApp da congregação, e muitos irmãos idosos não sabem
abrir PDF. Eles estão acostumados com imagem. O formato continua sendo a grade do mês
inteiro: o usuário escolheu manter a grade, sabendo que o texto fica pequeno num celular
(cerca de 8 px no local) e pede zoom.

## Metas

- Os botões do Calendário viram **"Imagem da semana"** e **"Imagem dos domingos"**. Cada
  um entrega um PNG: `escala-semana-AAAA-MM.png` e `escala-domingos-AAAA-MM.png`.
- **No celular** (`pointer: coarse` e `navigator.canShare({ files })`), o botão abre o
  compartilhamento nativo, onde está o WhatsApp. **No computador**, o arquivo é baixado.
  Se a pessoa cancelar o compartilhamento (`AbortError`), nada aparece. Qualquer outra
  falha mostra o toast de erro.
- A imagem tem o dobro da largura da página (842 pt × 2 ≈ 1684 px), para continuar nítida
  depois que o WhatsApp comprimir.

## Abordagens

- **Escolhida:** gerar o PDF como hoje, sem mostrá-lo, e rasterizar a página 1 com
  `pdfjs-dist` num canvas, que vira PNG. Todo o layout medido e testado continua valendo.
  A dependência é nova, mas é carregada por `import()` só no clique e fica fora do
  precache, como o react-pdf.
- Desenhar direto num canvas: refaria à mão o layout medido. Descartada.
- `html-to-image` de uma versão HTML: um segundo layout para manter igual. Descartada.

## Não-metas

- Mudar o layout da escala.
- Oferecer o PDF para baixar.
