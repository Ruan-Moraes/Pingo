# Medições de performance (HydroTempo)

Scripts e fluxos usados na auditoria de performance ([docs/auditoria-performance](../../docs/auditoria-performance/)). Servem para medir **antes e depois** de uma mudança, no mesmo aparelho e na mesma sessão. Não são testes de aprovação/reprovação, exceto `pnpm perf:budget`.

## Pré-requisitos

- Build **release** instalado: `npx expo run:android --variant release --no-bundler`.
- `adb` e [Maestro](https://maestro.mobile.dev) no PATH.
- Dispositivo: `DEVICE` (padrão `emulator-5554`). Os scripts exportam `ANDROID_SERIAL` com o mesmo valor.

## Checagem de orçamento (sem dispositivo)

```bash
pnpm perf:budget
```

Exporta o bundle Android e compara com `budgets.json`: tamanho do bundle Hermes, participação de cada pacote no código do bundle e módulos que devem ficar fora do boot (o módulo de backup, com `zod`, só pode ser importado via `loadBackupModule()`). Sai com código 1 se algum limite for excedido, então pode entrar direto num pipeline de CI.

## Scripts de medição (Android)

| Script | O que mede |
|---|---|
| `cold-ab.sh <rótulo>` | 6 cold starts: `TotalTime` (`am start -W`) e processo → `Running "main"` (logcat) |
| `measure.sh cold\|warm\|mem\|gfxreset\|gfx\|cpu` | utilitários avulsos (memória, frames, CPU) |
| `cpuwin.sh <segundos>` | CPU do processo numa janela (`/proc/<pid>/stat`) |
| `workout-ab.sh <rótulo> [fluxo]` | limpa dados, onboarding, inicia um treino (`s4-workout-start.yaml` ou `s4-long.yaml`), mede 60 s: CPU por thread e frames, e salva uma captura de tela em `$OUT` (padrão: pasta temporária) |
| `fg-ab.sh <rótulo>` | 5 voltas ao app (HOME → voltar): CPU extra e se os alarmes de lembrete foram recriados |
| `water-ab.sh <rótulo>` | CPU por thread durante 10 registros de água (3 rodadas) |
| `tab-ab.sh <rótulo>` | 1ª abertura da aba Treinos: CPU, frames e views. **O toque usa coordenadas fixas (1080×2400)**; ajuste para outro aparelho |

## iOS (simulador)

`ios.sh snap` (footprint e threads) e `ios.sh cpu <s>` (CPU do processo no host). Rode os fluxos com `maestro --device <UDID> test flows/...`; se o driver XCTest der timeout, use `MAESTRO_DRIVER_STARTUP_TIMEOUT=240000`. Os números do simulador usam a CPU do Mac e não equivalem a um iPhone.

Os fluxos Maestro ficam em `flows/` (`s3-sheets-ios.yaml` fecha a sheet pelo scrim, porque o iOS não tem botão voltar).

## Regras para medições confiáveis

1. **Sempre A/B na mesma sessão** do emulador ou aparelho. Uma sessão nova do emulador pode mudar o modo de renderização (o API 37 força GLES por software), e isso muda CPU e frames por completo.
2. **Reinstale o build alvo logo antes de cada bloco** e confira se é ele: `unzip -p app-release.apk assets/index.android.bundle | LC_ALL=C grep -c -a "<string nova>"` (`strings` não funciona no bytecode Hermes).
3. **Confira a captura de tela** que os scripts salvam: um treino interrompido pode ser retomado e trocar o cenário.
4. **Mesmos dados** antes e depois (os scripts com `pm clear` + onboarding garantem isso).
5. **Mediana de várias execuções**. O cold start varia até 150 ms entre execuções no emulador.
