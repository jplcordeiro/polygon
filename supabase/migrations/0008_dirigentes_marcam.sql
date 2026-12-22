-- super-train — dirigentes registram o campo
-- Rode este arquivo em Supabase → SQL Editor (uma vez).

-- Quem não é admin continua só lendo a escala, os territórios e os publicadores,
-- mas pode registrar o que a saída fez: marcar quadras feitas e deixar pontos de
-- parada com observação, em qualquer saída. O app só insere e apaga nessas duas
-- tabelas, então não há política de update.

do $$
declare
  t text;
begin
  foreach t in array array['quadra_feita', 'ponto_parada'] loop
    execute format('drop policy if exists %I on %I', 'todos_inserem_' || t, t);
    execute format('drop policy if exists %I on %I', 'todos_apagam_' || t, t);
    execute format(
      'create policy %I on %I for insert to authenticated with check (true)',
      'todos_inserem_' || t, t
    );
    execute format(
      'create policy %I on %I for delete to authenticated using (true)',
      'todos_apagam_' || t, t
    );
  end loop;
end;
$$;
