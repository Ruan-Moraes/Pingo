#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# Usage: measure.sh <cmd> ; app com.hydrotempo.app
P=com.hydrotempo.app
ACT=$(adb shell cmd package resolve-activity --brief $P | tail -1)
case "$1" in
  cold) for i in 1 2 3 4 5 6; do adb shell am force-stop $P; sleep 2; adb shell am start -W -n $ACT | grep -E "TotalTime|WaitTime" | tr '\n' ' '; echo; sleep 6; done ;;
  warm) for i in 1 2 3 4 5 6; do adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am start -W -n $ACT | grep -E "TotalTime|LaunchState" | tr '\n' ' '; echo; sleep 3; done ;;
  mem) adb shell dumpsys meminfo $P | grep -E "TOTAL PSS|TOTAL RSS|Java Heap|Native Heap|Graphics|Code:|Stack:|Private Other|System:|TOTAL:|Views:|Activities" ;;
  gfxreset) adb shell dumpsys gfxinfo $P reset >/dev/null ;;
  gfx) adb shell dumpsys gfxinfo $P | grep -E "Total frames rendered|Janky frames|50th|90th|95th|99th|Number Missed Vsync|Number High input|Number Slow UI|Number Slow bitmap|Number Slow issue|Number Frame deadline" | head -12 ;;
  cpu) PID=$(adb shell pidof $P); for i in $(seq 1 ${2:-20}); do adb shell top -b -n 1 -p $PID -o %CPU,RES | tail -1; sleep ${3:-3}; done ;;
  pid) adb shell pidof $P ;;
esac
