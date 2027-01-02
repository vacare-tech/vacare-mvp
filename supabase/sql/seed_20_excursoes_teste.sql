-- 20 excursões fictícias de teste para a organização Thales Rodrigues Neves.
-- Rode manualmente no SQL Editor do Supabase.

DO $$
DECLARE
    v_organizador_id uuid;
    v_organizador_nome text;
BEGIN
    SELECT
        o.id,
        COALESCE(
            NULLIF(btrim(o.nome), ''),
            NULLIF(btrim(p.nome), ''),
            NULLIF(btrim(u.raw_user_meta_data->>'full_name'), ''),
            'Thales Rodrigues Neves'
        )
    INTO v_organizador_id, v_organizador_nome
    FROM public.organizadores o
    LEFT JOIN public.perfis p ON p.id = o.user_id
    LEFT JOIN auth.users u ON u.id = o.user_id
    WHERE o.nome ILIKE '%Thales Rodrigues Neves%'
       OR p.nome ILIKE '%Thales Rodrigues Neves%'
       OR COALESCE(u.raw_user_meta_data->>'full_name', '') ILIKE '%Thales Rodrigues Neves%'
    ORDER BY
        CASE
            WHEN o.nome ILIKE 'Thales Rodrigues Neves' THEN 0
            WHEN p.nome ILIKE 'Thales Rodrigues Neves' THEN 1
            WHEN u.raw_user_meta_data->>'full_name' ILIKE 'Thales Rodrigues Neves' THEN 2
            ELSE 3
        END
    LIMIT 1;

    IF v_organizador_id IS NULL THEN
        RAISE EXCEPTION
            'Organização Thales Rodrigues Neves não encontrada. Verifique public.organizadores.nome, public.perfis.nome ou auth.users.raw_user_meta_data.full_name.';
    END IF;

    INSERT INTO public.excursoes (
        organizador_id,
        organizador_nome,
        titulo,
        origem,
        destino,
        data_ida,
        data_volta,
        preco,
        vagas_totais,
        vagas_disponiveis,
        visibilidade,
        status,
        verificada,
        aprovacao_passageiros,
        reservas_pausadas,
        decisao_corte,
        data_corte,
        valor_sinal,
        imagem_url,
        descricao,
        detalhes_vitrine
    )
    SELECT
        v_organizador_id,
        v_organizador_nome,
        v.titulo,
        v.origem,
        v.destino,
        v.data_ida,
        v.data_volta,
        round((120 + random() * 1730)::numeric, 2),
        v2.vagas_totais,
        v2.vagas_totais,
        'publica',
        'publicada',
        true,
        'automatica',
        false,
        'aberta',
        NULL,
        NULL,
        NULL,
        v.descricao || ' [TESTE-SEED-20-THALES]',
        jsonb_build_object(
            'embarques', v.embarques,
            'tag_categoria', v.categoria,
            'diarias', v.diarias
        )
    FROM (
        VALUES
        ('Bate e Volta em Capitólio', 'Belo Horizonte - MG', 'Capitólio - MG', DATE '2027-02-13', DATE '2027-02-13', 'Belo Horizonte, Contagem', 'Ecoturismo • Cachoeiras', 'Bate-volta', 'Passeio de barco, cachoeiras e mirantes em Capitólio.', NULL::int),
        ('Fim de Semana em Arraial do Cabo', 'Contagem - MG', 'Arraial do Cabo - RJ', DATE '2027-02-26', DATE '2027-02-28', 'Contagem, Belo Horizonte', 'Praia • Lazer', '2 diárias', 'Praias cristalinas, passeio de barco e pôr do sol.', NULL::int),
        ('Roteiro Histórico em Tiradentes', 'Betim - MG', 'Tiradentes - MG', DATE '2027-03-12', DATE '2027-03-14', 'Betim, Belo Horizonte', 'História • Cultura', '2 diárias', 'Centro histórico, igrejas, gastronomia e passeio cultural.', NULL::int),
        ('Feriadão em Paraty', 'Ipatinga - MG', 'Paraty - RJ', DATE '2027-03-19', DATE '2027-03-22', 'Ipatinga, Governador Valadares', 'Praia • Centro Histórico', '3 diárias', 'Centro histórico, praias, trilhas leves e passeio de escuna.', NULL::int),
        ('Aventura na Serra do Cipó', 'Viçosa - MG', 'Serra do Cipó - MG', DATE '2027-04-10', DATE '2027-04-11', 'Viçosa, Ponte Nova', 'Aventura • Natureza', '1 diária', 'Cachoeiras, trilhas e vistas da Serra do Cipó.', NULL::int),
        ('Praias de Guarapari', 'Juiz de Fora - MG', 'Guarapari - ES', DATE '2027-04-23', DATE '2027-04-26', 'Juiz de Fora, Barbacena', 'Praia • Lazer', '3 diárias', 'Praias, passeio pela orla e tempo livre para curtir o litoral.', NULL::int),
        ('Inverno em Monte Verde', 'Uberlândia - MG', 'Monte Verde - MG', DATE '2027-05-14', DATE '2027-05-16', 'Uberlândia, Araguari', 'Inverno • Serra', '2 diárias', 'Clima serrano, gastronomia, trilhas e comércio local.', NULL::int),
        ('Expedição Diamantina', 'São Paulo - SP', 'Diamantina - MG', DATE '2027-05-28', DATE '2027-05-31', 'São Paulo, Guarulhos', 'História • Expedição', '3 diárias', 'Centro histórico, igrejas, paisagens e roteiro cultural.', 3),
        ('Campos do Jordão Express', 'Campinas - SP', 'Campos do Jordão - SP', DATE '2027-06-11', DATE '2027-06-13', 'Campinas, Jundiaí', 'Inverno • Serra', '2 diárias', 'Capivari, gastronomia, atrações urbanas e passeios serranos.', NULL::int),
        ('Búzios e Cabo Frio', 'Rio de Janeiro - RJ', 'Búzios - RJ', DATE '2027-06-25', DATE '2027-06-28', 'Rio de Janeiro, Niterói', 'Praia • Litoral', '3 diárias', 'Orla de Búzios, Cabo Frio, praias e tempo livre.', NULL::int),
        ('Ubatuba Pé na Areia', 'Vitória - ES', 'Ubatuba - SP', DATE '2027-07-09', DATE '2027-07-12', 'Vitória, Vila Velha', 'Praia • Família', '3 diárias', 'Praias de Ubatuba, trilha leve e tempo livre.', NULL::int),
        ('São Thomé das Letras Mística', 'Belo Horizonte - MG', 'São Thomé das Letras - MG', DATE '2027-07-23', DATE '2027-07-25', 'Belo Horizonte, Betim', 'Misticismo • Serra', '2 diárias', 'Pedra da Bruxa, cidade histórica, lojas e pontos místicos.', NULL::int),
        ('Caldas Novas Águas Quentes', 'Contagem - MG', 'Caldas Novas - GO', DATE '2027-08-06', DATE '2027-08-09', 'Contagem, Belo Horizonte', 'Termas • Lazer', '3 diárias', 'Parques aquáticos, águas termais e lazer em grupo.', NULL::int),
        ('Ilhabela Weekend', 'São Paulo - SP', 'Ilhabela - SP', DATE '2027-08-20', DATE '2027-08-22', 'São Paulo, Mogi das Cruzes', 'Praia • Weekend', '2 diárias', 'Praias, centro histórico, passeios e tempo livre.', 4),
        ('Petrópolis Imperial', 'Rio de Janeiro - RJ', 'Petrópolis - RJ', DATE '2027-09-03', DATE '2027-09-05', 'Rio de Janeiro, Niterói', 'História • Imperial', '2 diárias', 'Museus, palácio, centro histórico e gastronomia.', NULL::int),
        ('Porto Seguro Econômico', 'Juiz de Fora - MG', 'Porto Seguro - BA', DATE '2027-09-17', DATE '2027-09-21', 'Juiz de Fora, Muriaé', 'Praia • Econômica', '4 diárias', 'Praias, Passeio Alegre, centro histórico e tempo livre.', NULL::int),
        ('Penedo & Visconde de Mauá', 'Campinas - SP', 'Penedo - RJ', DATE '2027-10-01', DATE '2027-10-04', 'Campinas, Jundiaí', 'Serra • Gastronomia', '3 diárias', 'Penedo, Visconde de Mauá, cachoeiras e gastronomia.', NULL::int),
        ('Romaria Aparecida do Norte', 'Uberlândia - MG', 'Aparecida - SP', DATE '2027-10-15', DATE '2027-10-17', 'Uberlândia, Uberaba', 'Religiosa • Romaria', '2 diárias', 'Romaria, Basílica, comércio religioso e momento de oração.', NULL::int),
        ('Carrancas e Cachoeiras', 'Belo Horizonte - MG', 'Carrancas - MG', DATE '2027-10-29', DATE '2027-10-31', 'Belo Horizonte, Contagem', 'Natureza • Cachoeiras', '2 diárias', 'Cachoeiras, trilhas e paisagens da região de Carrancas.', 5),
        ('Trindade e Praias de Paraty', 'Vitória - ES', 'Trindade - RJ', DATE '2027-11-12', DATE '2027-11-15', 'Vitória, Serra', 'Praia • Trilhas', '3 diárias', 'Trindade, praias, trilhas leves e tempo livre em Paraty.', NULL::int)
    ) AS v(
        titulo,
        origem,
        destino,
        data_ida,
        data_volta,
        embarques,
        categoria,
        diaria,
        descricao,
        vagas_base
    )
    CROSS JOIN LATERAL (
        SELECT
            CASE
                WHEN v.vagas_base IS NULL THEN floor(random() * 44 + 3)::int
                ELSE v.vagas_base
            END AS vagas_totais
    ) v2
    WHERE NOT EXISTS (
        SELECT 1
        FROM public.excursoes e
        WHERE e.organizador_id = v_organizador_id
          AND e.titulo = v.titulo
          AND e.data_ida = v.data_ida
          AND e.descricao LIKE '%[TESTE-SEED-20-THALES]%'
    );

    RAISE NOTICE
        'Seed concluído para a organização % (%)',
        v_organizador_nome,
        v_organizador_id;
END $$;

-- Limpeza fácil (comente/descomente apenas o comando abaixo):
-- DELETE FROM public.excursoes
-- WHERE descricao LIKE '%[TESTE-SEED-20-THALES]%'
--   AND organizador_id IN (
--       SELECT o.id
--       FROM public.organizadores o
--       LEFT JOIN public.perfis p ON p.id = o.user_id
--       LEFT JOIN auth.users u ON u.id = o.user_id
--       WHERE o.nome ILIKE '%Thales Rodrigues Neves%'
--          OR p.nome ILIKE '%Thales Rodrigues Neves%'
--          OR COALESCE(u.raw_user_meta_data->>'full_name', '') ILIKE '%Thales Rodrigues Neves%'
--   );
