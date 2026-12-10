const textoOuNulo = { anyOf: [{ type: "string" }, { type: "null" }] };
const inteiroOuNulo = { anyOf: [{ type: "integer" }, { type: "null" }] };

export const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["mesLido", "linhas"],
  properties: {
    mesLido: textoOuNulo,
    linhas: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["quando", "local", "dirigente", "territorios", "grupo", "cartas"],
        properties: {
          quando: {
            type: "object",
            additionalProperties: false,
            required: ["tipo", "dia", "diaSemana"],
            properties: {
              tipo: { type: "string", enum: ["dia", "semanal"] },
              dia: inteiroOuNulo,
              diaSemana: inteiroOuNulo,
            },
          },
          local: textoOuNulo,
          dirigente: textoOuNulo,
          territorios: { type: "array", items: { type: "string" } },
          grupo: textoOuNulo,
          cartas: { type: "boolean" },
        },
      },
    },
  },
};

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function instrucoes(ano: number, mes: number): string {
  return `Você lê a escala mensal de saídas de campo de uma congregação e transcreve a tabela em JSON. A escala é de ${MESES[mes - 1]} de ${ano}.

A tabela tem duas partes:

1. A parte principal, com uma linha por dia do mês. Cada uma dessas linhas é uma saída da manhã daquele dia. Para cada uma, devolva quando = { tipo: "dia", dia: <número do dia no mês>, diaSemana: null }.

2. As linhas no fim da tabela. São saídas da tarde que se repetem no mês inteiro, sempre com o mesmo ponto de encontro e o mesmo dirigente: por exemplo, a saída da tarde de terça, a da tarde de quinta e o arranjo de cartas de sexta às 18:30 no Salão do Reino. Para cada uma, devolva UMA linha com quando = { tipo: "semanal", dia: null, diaSemana: <0 = domingo, 1 = segunda, 2 = terça, 3 = quarta, 4 = quinta, 5 = sexta, 6 = sábado> }. Não repita essas linhas por data.

Para cada linha:
- local: o ponto de encontro, como está escrito.
- dirigente: o nome de quem dirige, exatamente como está escrito (com abreviações, sem completar nem corrigir). null se estiver vazio ou "a definir".
- territorios: os números de território da linha, como estão escritos, um por item. [] se não houver.
- grupo: o grupo de serviço, como está escrito (por exemplo "Grupo 2"). null se não houver.
- cartas: true apenas para o arranjo de cartas; false nas demais.

mesLido: o mês e ano que o cabeçalho da tabela declara, como estão escritos, ou null se o cabeçalho não disser.

Transcreva com fidelidade. Não invente linhas, nomes ou números que não estejam na imagem. Se uma célula estiver ilegível, use null (ou [] para territórios).`;
}
