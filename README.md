# Pingo

Pingo é um app de foco, hidratação e treino para Android e iOS. Os recursos principais funcionam offline e dispensam cadastro.

- **Foco** com timer Pomodoro, tarefas, pausas configuráveis e histórico de sessões.
- **Hidratação** com metas, registro de consumo, lembretes e widgets.
- **Treino** com intervalos, Tabata, EMOM, AMRAP e cronômetro.
- **Dados locais** em SQLite, com exportação e restauração de backups.

O app usa React Native, Expo e TypeScript e segue a arquitetura Feature-Sliced Design.

## Rodar localmente

Com Node.js e pnpm instalados, rode os comandos abaixo. Use um build de desenvolvimento para testar os recursos nativos.

```sh
pnpm install --frozen-lockfile
pnpm android # ou pnpm ios
```

```sh
pnpm lint
pnpm typecheck
pnpm test --runInBand
```

[Documentação do projeto](docs/README.md) · [Licença MIT](LICENSE)
