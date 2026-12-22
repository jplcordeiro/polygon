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
