#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# water-ab.sh <label> : limpa dados, onboarding, mede CPU por thread durante 10 copos (s2-water) + 5 s
cd "$(dirname "$0")"; P=com.hydrotempo.app; L=$1
adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS
maestro --device "$DEVICE" test flows/s0-onboard.yaml >/dev/null 2>&1 || { echo "$L onboarding FAILED"; exit 1; }
sleep 15; PID=$(adb shell pidof $P)
snap(){ adb shell "for t in /proc/$PID/task/*; do s=\$(cat \$t/stat 2>/dev/null); [ -n \"\$s\" ] && echo \"\$(basename \$t) \$(cat \$t/comm | tr ' ' '_') \$(echo \$s | awk '{print \$14+\$15}')\"; done"; }
for r in 1 2 3; do
  A=$(mktemp); B=$(mktemp); snap > $A
  maestro --device "$DEVICE" test flows/s2-water.yaml >/dev/null 2>&1 || echo "s2 FAILED"
  sleep 5; snap > $B
  join <(sort $A) <(sort $B) | awk -v r=$r -v L="$L" '{d=$5-$3; if(d>0){s[$2]+=d;t+=d}} END{printf "%s rodada %d: JS(mqt_v_js)=%d ticks, UI=%d, total=%d\n", L, r, s["mqt_v_js"], s[".hydrotempo.app"], t}'
done
