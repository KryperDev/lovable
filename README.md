# KRYPER DERIV BOT

Painel web inicial para monitoramento e simulação. Esta entrega cobre exclusivamente a Etapa 1: estrutura do projeto, navegação, dashboard e interface responsiva. Não envia ordens e ainda não se conecta à Deriv.

## Requisitos
- Node.js 20 ou superior
- npm

## Executar localmente
```bash
npm install
npm run dev
```
Abra o endereço local exibido pelo Vite.

## Verificações
```bash
npm run typecheck
npm run build
```

## Estrutura
```text
src/
  App.tsx       # dashboard, navegação e componentes de interface
  main.tsx      # entrada React
  styles.css    # tema escuro e layout responsivo
index.html
vite.config.ts
```

## Limites desta etapa
Os dados da conta e do mercado aparecem indisponíveis até existir integração real. Os controles de monitoramento desta tela alteram apenas o estado local da interface; não iniciam streams nem operações. Conta real permanece bloqueada. A lista inclui os 15 mercados identificados no escopo; os dois mercados restantes não foram inventados.
