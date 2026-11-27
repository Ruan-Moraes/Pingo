#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# fg-ab.sh <label> : limpa dados, concede notificação, onboarding, 5 ciclos HOME→voltar com CPU e hash dos alarmes
cd "$(dirname "$0")"; P=com.hydrotempo.app; L=$1
adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS
maestro --device "$DEVICE" test flows/s0-onboard.yaml >/dev/null 2>&1 || { echo "$L onboarding FAILED"; exit 1; }
sleep 15
PID=$(adb shell pidof $P); ACT=$(adb shell cmd package resolve-activity --brief $P | tail -1)
ah(){ adb shell dumpsys alarm | grep -A2 "$P" | grep -vE "^--$|now|elapsed" | md5 ; }
ac(){ adb shell dumpsys alarm | grep -c "tag=\*walarm\*:expo.modules.notifications" ; }
t(){ adb shell cat /proc/$PID/stat | awk '{print $14+$15}'; }
echo "== $L : alarmes=$(ac)"
for i in 1 2 3 4 5; do
  adb shell input keyevent KEYCODE_HOME; sleep 3; h0=$(ah); a=$(t)
  adb shell am start -n $ACT >/dev/null 2>&1; sleep 4; b=$(t); sleep 4; c=$(t); h1=$(ah)
  [ "$h0" = "$h1" ] && ch=nao || ch=SIM
  echo "ciclo $i: volta=$(( (b-a)*10 ))ms repouso=$(( (c-b)*10 ))ms extra=$(( ((b-a)-(c-b))*10 ))ms alarmes_mudaram=$ch total=$(ac)"
done
