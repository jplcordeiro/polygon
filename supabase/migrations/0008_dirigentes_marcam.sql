-- super-train — dirigentes registram o campo
-- Rode este arquivo em Supabase → SQL Editor (uma vez).

-- Quem não é admin continua só lendo a escala, os territórios e os publicadores,
-- mas um dirigente pode registrar o que a saída fez: marcar quadras feitas e
-- deixar pontos de parada com observação, em qualquer saída. O app só insere e
-- apaga nessas duas tabelas, então não há política de update.
--
-- O cadastro é aberto, então "estar logado" não basta: registra quem é admin ou
-- quem o admin ligou a um publicador na tela Usuários.

create or replace function public.pode_registrar()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.eh_admin()
      or exists (select 1 from public.publicador where user_id = auth.uid());
$$;
revoke execute on function public.pode_registrar() from anon, public;
grant execute on function public.pode_registrar() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['quadra_feita', 'ponto_parada'] loop
    execute format('drop policy if exists %I on %I', 'todos_inserem_' || t, t);
    execute format('drop policy if exists %I on %I', 'todos_apagam_' || t, t);
    execute format(
      'create policy %I on %I for insert to authenticated with check (public.pode_registrar())',
      'todos_inserem_' || t, t
    );
    execute format(
      'create policy %I on %I for delete to authenticated using (public.pode_registrar())',
      'todos_apagam_' || t, t
    );
  end loop;
end;
$$;
