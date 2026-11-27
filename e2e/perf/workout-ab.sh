#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# workout-ab.sh <label> [flow] : limpa dados, onboarding, inicia o treino do fluxo, espera 20 s, mede 60 s, captura a tela
cd "$(dirname "$0")"; P=com.hydrotempo.app; L=$1; FLOW=${2:-s4-workout-start.yaml}
adb shell pm clear $P >/dev/null
maestro --device "$DEVICE" test flows/s0-onboard.yaml >/dev/null 2>&1 || { echo "$L onboarding FAILED"; exit 1; }
maestro --device "$DEVICE" test flows/$FLOW >/dev/null 2>&1 || { sleep 3; adb shell dumpsys activity activities | grep -q hydrotempo || { echo "$L start FAILED"; exit 1; }; }
PID=$(adb shell pidof $P); sleep 20
snap(){ adb shell "for t in /proc/$PID/task/*; do s=\$(cat \$t/stat 2>/dev/null); [ -n \"\$s\" ] && echo \"\$(basename \$t) \$(cat \$t/comm | tr ' ' '_') \$(echo \$s | awk '{print \$14+\$15}')\"; done"; }
A=$(mktemp); B=$(mktemp); adb shell dumpsys gfxinfo $P reset >/dev/null; snap > $A; sleep 60; snap > $B
echo "== $L [$FLOW] (60 s de treino)"
join <(sort $A) <(sort $B) | awk '{d=$5-$3; if(d>0) {s[$2]+=d; t+=d}} END{for(k in s) print s[k], k; print t, "TOTAL"}' | sort -rn | head -6
adb shell dumpsys gfxinfo $P | grep -E "Total frames rendered|Janky frames:"
adb shell dumpsys power | grep -m1 -E "mWakefulness=" | tr -d ' '
adb exec-out screencap -p > "${OUT:-${TMPDIR:-/tmp}}/shot-$(echo "$L" | tr -c 'A-Za-z0-9' '_').png"
