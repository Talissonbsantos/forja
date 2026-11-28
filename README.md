# Forja

App pessoal de treino para iPhone: uma PWA que funciona sem internet, com os dados guardados no próprio telemóvel.

## Instalar no iPhone

1. Abre https://talissonbsantos.github.io/forja/ no Safari.
2. Toca em Partilhar e depois em "Adicionar ao ecrã principal".
3. A partir daí, abre a Forja pelo ícone; funciona em modo avião.

Os dados só existem no iPhone. Em Perfil, exporta de vez em quando uma cópia de segurança para o iCloud Drive.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes
npm run build    # versão de produção em dist/
npm run icons    # regenera os PNG do ícone a partir de public/icon.svg (precisa do Playwright)
```

Cada push para `main` publica a app no GitHub Pages (`.github/workflows/pages.yml`).

O vocabulário do domínio (Programa, Rotina, Bloco, Sessão, Série…) está em [GLOSSARY.md](GLOSSARY.md).
