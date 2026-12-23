begin;

do $$
declare
  v_chave text := repeat('a', 64);
  v_permitidos integer := 0;
  v_result record;
begin
  if has_function_privilege('anon', 'public.biblioteca_tomar_cota_url_assinada(text)', 'execute')
    or has_function_privilege('authenticated', 'public.biblioteca_tomar_cota_url_assinada(text)', 'execute') then
    raise exception 'anon/authenticated não podem chamar diretamente o limitador.';
  end if;
  if not has_function_privilege('service_role', 'public.biblioteca_tomar_cota_url_assinada(text)', 'execute') then
    raise exception 'service_role precisa chamar o limitador.';
  end if;
  if has_table_privilege('anon', 'public.biblioteca_limite_urls_assinadas', 'select')
    or has_table_privilege('authenticated', 'public.biblioteca_limite_urls_assinadas', 'select') then
    raise exception 'A tabela de chaves anônimas não pode ser consultada pela API pública.';
  end if;

  for i in 1..21 loop
    select * into v_result from public.biblioteca_tomar_cota_url_assinada(v_chave);
    if v_result.permitido then v_permitidos := v_permitidos + 1; end if;
    if i = 21 and v_result.retry_after_segundos < 1 then
      raise exception 'A resposta 429 precisa informar espera positiva.';
    end if;
  end loop;
  if v_permitidos <> 20 then
    raise exception 'Esperadas 20 permissões antes do bloqueio, recebidas %.', v_permitidos;
  end if;

  select * into v_result from public.biblioteca_tomar_cota_url_assinada(repeat('b', 64));
  if not v_result.permitido then
    raise exception 'A cota de um cliente não pode bloquear outro cliente.';
  end if;
  update public.biblioteca_limite_urls_assinadas
  set janela_iniciada_em = clock_timestamp() - interval '2 minutes'
  where chave_cliente_hash = repeat('b', 64);
  select * into v_result from public.biblioteca_tomar_cota_url_assinada(repeat('b', 64));
  if not v_result.permitido or v_result.retry_after_segundos <> 0 then
    raise exception 'A janela vencida não foi reiniciada.';
  end if;

  begin
    perform public.biblioteca_tomar_cota_url_assinada('endereço-ip-sem-hash');
    raise exception 'O limitador aceitou chave que não é SHA-256 hexadecimal.';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

rollback;
