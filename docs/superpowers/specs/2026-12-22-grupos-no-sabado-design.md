# Saídas em grupo no sábado

## Por quê

A partir de janeiro de 2027 a congregação sai em grupos separados sempre no sábado, e com todos os grupos juntos sempre no domingo. Até dezembro de 2026 era o contrário: os grupos separados saíam no domingo.

## O que muda

- O dia dos grupos tem seção própria no Calendário (uma linha por dia, saídas lado a lado) e imagem própria. Ele é o domingo até 2026 e o sábado a partir de 2027.
- O outro dia do fim de semana entra na grade do mês e na "Imagem da semana": segunda a sábado até 2026, domingo a sexta a partir de 2027. São sempre seis colunas, então a tipografia medida continua valendo.
- O dia é derivado do mês exibido (`diaDosGrupos` em `src/lib/saidas.ts`). Meses antigos continuam como foram publicados.

## O que não muda

- Nenhuma saída cadastrada troca de data. Não há migração.
- O desenho, as cores e os tamanhos das imagens.

## Alternativas

- **Trocar domingo por sábado em todos os meses:** mais simples, mas a imagem refeita de um mês antigo sairia errada.
- **Configuração no banco:** pediria tabela e tela para uma regra que mudou uma vez.
- **Corte por mês no código (escolhida).**
