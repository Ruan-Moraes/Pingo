#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# tab-ab.sh <label> : 3x (reinicia o app, abre Hoje, mede a 1ª abertura da aba Treinos: CPU por thread, frames, views)
cd "$(dirname "$0")"; P=com.hydrotempo.app; L=$1
for r in 1 2 3; do
  adb shell am force-stop $P; sleep 2; adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 8
  maestro --device "$DEVICE" test flows/to-today.yaml >/dev/null 2>&1; sleep 3
  PID=$(adb shell pidof $P)
  snap(){ adb shell "for t in /proc/$PID/task/*; do s=\$(cat \$t/stat 2>/dev/null); [ -n \"\$s\" ] && echo \"\$(basename \$t) \$(cat \$t/comm | tr ' ' '_') \$(echo \$s | awk '{print \$14+\$15}')\"; done"; }
  v0=$(adb shell dumpsys meminfo $P | awk '/^ *Views:/{print $2; exit}')
  A=$(mktemp); B=$(mktemp); adb shell dumpsys gfxinfo $P reset >/dev/null; snap > $A
  adb shell input tap 405 2290; sleep 3
  snap > $B; v1=$(adb shell dumpsys meminfo $P | awk '/^ *Views:/{print $2; exit}')
  fr=$(adb shell dumpsys gfxinfo $P | awk '/Total frames rendered/{print $4}')
  join <(sort $A) <(sort $B) | awk -v L="$L" -v r=$r -v v0=$v0 -v v1=$v1 -v fr=$fr '{d=$5-$3; if(d>0){s[$2]+=d;t+=d}} END{printf "%s rodada %d: JS=%d UI=%d total=%d ticks, frames=%s, views %s→%s\n", L, r, s["mqt_v_js"], s[".hydrotempo.app"], t, fr, v0, v1}'
done
