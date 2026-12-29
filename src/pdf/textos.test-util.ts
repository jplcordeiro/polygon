import { isValidElement, type ReactElement, type ReactNode } from "react";

export function textos(no: ReactNode): string[] {
  if (typeof no === "string" || typeof no === "number") return [String(no)];
  if (Array.isArray(no)) return no.flatMap(textos);
  if (isValidElement(no)) {
    const elemento = no as ReactElement<{ children?: ReactNode }>;
    if (typeof elemento.type === "function") {
      const Componente = elemento.type as (p: unknown) => ReactNode;
      return textos(Componente(elemento.props));
    }
    return textos(elemento.props.children);
  }
  return [];
}

type Estilo = { fontWeight?: number };

export function pesoDoTexto(no: ReactNode, procurado: string): number | undefined {
  if (Array.isArray(no)) {
    for (const filho of no) {
      const peso = pesoDoTexto(filho, procurado);
      if (peso !== undefined) return peso;
    }
    return undefined;
  }
  if (!isValidElement(no)) return undefined;
  const { type, props } = no as ReactElement<{
    children?: ReactNode;
    style?: Estilo | Estilo[];
  }>;
  if (typeof type === "function") {
    return pesoDoTexto((type as (p: unknown) => ReactNode)(props), procurado);
  }
  if (props.children === procurado) {
    return Object.assign({}, ...[props.style ?? {}].flat()).fontWeight ?? 400;
  }
  return pesoDoTexto(props.children, procurado);
}
