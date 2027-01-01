-- Migra as 3 excursões iniciais da vitrine para o Supabase.
-- Pode rodar várias vezes.

ALTER TABLE public.excursoes
    ADD COLUMN IF NOT EXISTS detalhes_vitrine jsonb DEFAULT '{}'::jsonb NOT NULL;

DO $$
DECLARE
    v_organizador_id uuid;
BEGIN
    SELECT id INTO v_organizador_id
    FROM public.organizadores
    WHERE lower(coalesce(email, '')) = lower('tataneves2006@gmail.com')
       OR nome ILIKE 'Thales Rodrigues Neves%'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_organizador_id IS NULL THEN
        RAISE EXCEPTION 'Organizador Thales Rodrigues Neves não encontrado. Cadastre-o ou ajuste o email/nome antes de rodar este script.';
    END IF;

    INSERT INTO public.excursoes (
        organizador_id, organizador_nome, titulo, origem, destino,
        data_ida, data_volta, preco, vagas_totais, vagas_disponiveis,
        visibilidade, status, verificada, aprovacao_passageiros,
        reservas_pausadas, imagem_url, descricao, detalhes_vitrine
    )
    SELECT
        v_organizador_id,
        'Thales Rodrigues Neves',
        'Ouro Preto, MG',
        'Belo Horizonte, Contagem',
        'Ouro Preto, MG',
        DATE '2027-08-15',
        DATE '2027-08-17',
        240,
        25,
        25,
        'publica',
        'publicada',
        true,
        'automatica',
        false,
        'https://images.unsplash.com/photo-1626082929543-5bab0f090c42?w=600&q=80',
        'Descubra o charme das ladeiras históricas, igrejas barrocas e a rica gastronomia mineira em uma viagem inesquecível.',
        jsonb_build_object(
            'tag_categoria', 'Excursão Feminina • Histórica',
            'diarias', '2 diárias',
            'embarques', 'Belo Horizonte, Contagem',
            'hospedagem', 'Pousada das Artes (Centro Histórico)',
            'passeio_em_grupo', 'Sim (Acompanhamento de Guia de Turismo credenciado pelo Ministério do Turismo)',
            'seguro_viagem', '15.000,00',
            'o_que_faremos', 'Tour guiado pelas igrejas históricas, visita a antigas minas de ouro, jantar temático tradicional e feira de pedra sabão.',
            'avaliacoes_positivas', '98%',
            'estrelas', 5,
            'selo_verificacao_texto', 'Organizadora com identidade e histórico validados pelo ecossistema Vacare Tech.'
        )
    WHERE NOT EXISTS (
        SELECT 1 FROM public.excursoes
        WHERE organizador_id = v_organizador_id
          AND titulo = 'Ouro Preto, MG'
          AND destino = 'Ouro Preto, MG'
    );

    INSERT INTO public.excursoes (
        organizador_id, organizador_nome, titulo, origem, destino,
        data_ida, data_volta, preco, vagas_totais, vagas_disponiveis,
        visibilidade, status, verificada, aprovacao_passageiros,
        reservas_pausadas, imagem_url, descricao, detalhes_vitrine
    )
    SELECT
        v_organizador_id,
        'Thales Rodrigues Neves',
        'São Thomé das Letras, MG',
        'Belo Horizonte, Betim',
        'São Thomé das Letras, MG',
        DATE '2027-09-20',
        DATE '2027-09-23',
        280,
        25,
        25,
        'publica',
        'publicada',
        true,
        'automatica',
        false,
        'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&q=80',
        'Jornada energética pelas cachoeiras de quartzito, grutas e o pôr do sol inesquecível na Casa da Pirâmide. Ambiente seguro.',
        jsonb_build_object(
            'tag_categoria', 'Ecoturismo • Misticismo',
            'diarias', '3 diárias',
            'embarques', 'Belo Horizonte, Betim',
            'hospedagem', 'Eco-Pousada do Gnomo (Verificado)',
            'passeio_em_grupo', 'Sim (Lotação máxima de 25 pessoas para manter o clima intimista e seguro)',
            'seguro_viagem', '10.000,00',
            'o_que_faremos', 'Complexo da Cachoeira da Eubiose, Pôr do sol na Casa da Pirâmide, Luau feminino integrado na fogueira.',
            'avaliacoes_positivas', '95%',
            'estrelas', 4,
            'selo_verificacao_texto', 'Organizadora com identidade e histórico validados pelo ecossistema Vacare Tech.'
        )
    WHERE NOT EXISTS (
        SELECT 1 FROM public.excursoes
        WHERE organizador_id = v_organizador_id
          AND titulo = 'São Thomé das Letras, MG'
          AND destino = 'São Thomé das Letras, MG'
    );

    INSERT INTO public.excursoes (
        organizador_id, organizador_nome, titulo, origem, destino,
        data_ida, data_volta, preco, vagas_totais, vagas_disponiveis,
        visibilidade, status, verificada, aprovacao_passageiros,
        reservas_pausadas, imagem_url, descricao, detalhes_vitrine
    )
    SELECT
        v_organizador_id,
        'Thales Rodrigues Neves',
        'Arraial do Cabo, RJ',
        'Belo Horizonte, Juiz de Fora',
        'Arraial do Cabo, RJ',
        DATE '2027-10-10',
        DATE '2027-10-14',
        450,
        25,
        25,
        'publica',
        'publicada',
        true,
        'automatica',
        false,
        'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&q=80',
        'O Caribe brasileiro aguarda nosso bando! Passeio de escuna exclusivo, praias de águas cristalinas e momentos únicos.',
        jsonb_build_object(
            'tag_categoria', 'Praia • Lazer Feminino',
            'diarias', '4 diárias',
            'embarques', 'Belo Horizonte, Juiz de Fora',
            'hospedagem', 'Hotel Mar dos Anjos (Frente Mar)',
            'passeio_em_grupo', 'Sim (Transporte em van privativa exclusiva do bando do início ao fim)',
            'seguro_viagem', '20.000,00',
            'o_que_faremos', 'Passeio de Escuna privativo, Mergulho de batismo guiado, Trilhas leves pelas praias preservadas.',
            'avaliacoes_positivas', '100%',
            'estrelas', 5,
            'selo_verificacao_texto', 'Organizadora com identidade e histórico validados pelo ecossistema Vacare Tech.'
        )
    WHERE NOT EXISTS (
        SELECT 1 FROM public.excursoes
        WHERE organizador_id = v_organizador_id
          AND titulo = 'Arraial do Cabo, RJ'
          AND destino = 'Arraial do Cabo, RJ'
    );
END $$;
