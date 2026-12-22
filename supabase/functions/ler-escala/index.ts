import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { ESQUEMA, instrucoes } from "./prompt.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TIPOS = ["image/jpeg", "image/png", "application/pdf"] as const;
type Tipo = (typeof TIPOS)[number];

interface Pedido {
  arquivo: string;
  tipo: Tipo;
  ano: number;
  mes: number;
}

interface LinhaBruta {
  quando: { tipo: "dia" | "semanal"; dia: number | null; diaSemana: number | null };
  local: string | null;
  dirigente: string | null;
  territorios: string[];
  grupo: string | null;
  cartas: boolean;
}

type Quando = { tipo: "dia"; dia: number } | { tipo: "semanal"; diaSemana: number };

function responder(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function pedidoValido(corpo: unknown): corpo is Pedido {
  if (typeof corpo !== "object" || corpo === null) return false;
  const p = corpo as Record<string, unknown>;
  return (
    typeof p.arquivo === "string" &&
    p.arquivo.length > 0 &&
    TIPOS.includes(p.tipo as Tipo) &&
    Number.isInteger(p.ano) &&
    Number.isInteger(p.mes) &&
    (p.mes as number) >= 1 &&
    (p.mes as number) <= 12
  );
}

function quandoDe(bruto: LinhaBruta["quando"]): Quando | null {
  if (bruto.tipo === "dia" && Number.isInteger(bruto.dia)) {
    return { tipo: "dia", dia: bruto.dia as number };
  }
  if (
    bruto.tipo === "semanal" &&
    Number.isInteger(bruto.diaSemana) &&
    (bruto.diaSemana as number) >= 0 &&
    (bruto.diaSemana as number) <= 6
  ) {
    return { tipo: "semanal", diaSemana: bruto.diaSemana as number };
  }
  return null;
}

function blocoDoArquivo(pedido: Pedido): Anthropic.Beta.BetaContentBlockParam {
  if (pedido.tipo === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: pedido.arquivo },
    };
  }
  return {
    type: "image",
    source: { type: "base64", media_type: pedido.tipo, data: pedido.arquivo },
  };
}

async function ehAdmin(authorization: string): Promise<boolean> {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authorization } } },
  );
  const { data, error } = await supabase.rpc("eh_admin");
  return !error && data === true;
}

async function ler(pedido: Pedido) {
  const client = new Anthropic();
  const resposta = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "high",
      format: { type: "json_schema", schema: ESQUEMA },
    },
    system: instrucoes(pedido.ano, pedido.mes),
    messages: [
      {
        role: "user",
        content: [blocoDoArquivo(pedido), { type: "text", text: "Leia a escala." }],
      },
    ],
  });

  if (resposta.stop_reason !== "end_turn") return null;

  const texto = resposta.content
    .flatMap((bloco) => (bloco.type === "text" ? [bloco.text] : []))
    .join("");
  const bruto = JSON.parse(texto) as { mesLido: string | null; linhas: LinhaBruta[] };

  return {
    mesLido: bruto.mesLido,
    linhas: bruto.linhas.flatMap((linha) => {
      const quando = quandoDe(linha.quando);
      return quando ? [{ ...linha, quando }] : [];
    }),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder(405, { erro: "Método não permitido." });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return responder(401, { erro: "Entre na sua conta para importar." });
  if (!(await ehAdmin(authorization))) {
    return responder(403, { erro: "Só administradores podem importar a escala." });
  }

  const corpo = await req.json().catch(() => null);
  if (!pedidoValido(corpo)) {
    return responder(400, { erro: "Envie uma imagem (JPG ou PNG) ou um PDF da escala." });
  }

  try {
    const leitura = await ler(corpo);
    if (!leitura) {
      return responder(502, { erro: "Não foi possível ler a escala. Tente outra foto." });
    }
    return responder(200, leitura);
  } catch (erro) {
    console.error(erro);
    return responder(502, { erro: "Não foi possível ler a escala. Tente novamente." });
  }
});
