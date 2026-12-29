# Vacare

Plataforma de TravelTech para excursões em grupo: organizadores cadastram viagens e viajantes encontram e reservam, com verificação de organizadores e acomodações.

> 🚧 MVP em desenvolvimento.

## Tecnologias

- Next.js (App Router)
- Tailwind CSS
- Supabase (banco de dados)
- Vercel (hospedagem)

## Páginas

- `/`: home com filtro por cidade de embarque e destino
- `/sobre`, `/contato`, `/organizador`, `/termos`, `/faq`

## Como rodar localmente

```bash
npm install
npm run dev
```

Abra http://localhost:3000 no navegador.

Crie um arquivo `.env.local` com a URL e a chave pública do seu projeto Supabase.

## Banco de dados

Tabelas atuais: `excursoes`, `organizadores` e `mensagens_contato`.

## Próximos passos

- Login com contas separadas de organizador e viajante
- Reservas
