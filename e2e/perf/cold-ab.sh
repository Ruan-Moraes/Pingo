#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# cold-ab.sh <label> : 6 cold starts; TotalTime (am start -W) e processo→Running "main" pelo logcat
cd "$(dirname "$0")"; P=com.hydrotempo.app; L=$1; ACT=$(adb shell cmd package resolve-activity --brief $P | tail -1)
for i in 1 2 3 4 5 6; do
  adb shell am force-stop $P; sleep 3; adb logcat -c
  tt=$(adb shell am start -W -n $ACT | awk '/TotalTime/{print $2}'); sleep 7
  lg=$(adb logcat -d -v epoch)
  p0=$(echo "$lg" | grep -m1 "Process .* created for $P" | awk '{print $1}')
  rm=$(echo "$lg" | grep -m1 'Running "main"' | awk '{print $1}')
  echo "$L #$i TotalTime=${tt}ms proc→main=$(python3 -c "print(round(($rm-$p0)*1000))")ms"
done
