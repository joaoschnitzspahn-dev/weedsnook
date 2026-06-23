# Weedsnook — Stoner Weeds 8ball

Sinuca 8-ball com multiplayer, fichas, loja, avatares e mesas temáticas de coffee shops ao redor do mundo.

## Rodar localmente (com multiplayer)

```bash
npm install
npm start
```

Acesse **http://localhost:3456**

> Use sempre `npm start`. Não use `npx serve` — a API e o WebSocket não funcionam sem o servidor Node.

## Deploy na Vercel

1. Conecte o repositório [weedsnook](https://github.com/joaoschnitzspahn-dev/weedsnook) na Vercel
2. Framework: **Other** (site estático + funções em `api/`)
3. No painel da Vercel, crie um **Blob Store** e vincule a variável `BLOB_READ_WRITE_TOKEN` ao projeto (persistência de contas e ranking)
4. Deploy automático a cada push na branch `main`

Na Vercel funcionam: jogo solo, cadastro/login, loja, ranking e perfil.

**Multiplayer em tempo real (WebSocket)** exige o servidor Node completo — hospede `npm start` em Railway, Render ou VPS e informe a URL em *Configurar servidor* na tela de login.

## Funcionalidades

- Cadastro com usuário e senha — **10.000 fichas** iniciais
- Avatar, tacos com poderes, mesas por cidade
- Modos: Partida Rápida, Carreira, Torneio
- Multiplayer com amigos, salas e apostas (servidor Node)
- Ranking global por vitórias multiplayer

## Controles

- **Botão esquerdo**: clicar na bola branca, afastar o mouse e soltar para tacar
- Touch: arrastar para trás

## Estrutura

```
api/             — API serverless (Vercel)
server/          — API REST + WebSocket + banco (local / Railway)
js/              — Cliente do jogo
```
