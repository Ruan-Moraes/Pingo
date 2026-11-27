#!/bin/bash
DEVICE=${DEVICE:-emulator-5554}; export ANDROID_SERIAL=${ANDROID_SERIAL:-$DEVICE}
# cpuwin.sh <seconds> : CPU% of app process over window from /proc/pid/stat (utime+stime, CLK_TCK=100)
PID=$(adb shell pidof com.hydrotempo.app)
a=$(adb shell cat /proc/$PID/stat | awk '{print $14+$15}')
sleep $1
b=$(adb shell cat /proc/$PID/stat | awk '{print $14+$15}')
echo "cpu_ticks=$((b-a)) window=${1}s cpu_pct_one_core=$(python3 -c "print(round(($b-$a)/($1*100)*100,2))")"
adb shell ls /proc/$PID/task | wc -l | xargs echo threads=
