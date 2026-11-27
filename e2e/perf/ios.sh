#!/bin/bash
# ios.sh snap | cpu <segundos> : footprint, threads e CPU do app no simulador iOS (processo no host macOS)
PID=$(pgrep -n -f "CoreSimulator.*/HydroTempo$")
case "$1" in
  snap) fp=$(footprint -p $PID 2>/dev/null | awk '/phys_footprint:/{print $2,$3} /phys_footprint_peak/{print "pico",$2,$3}' | tr '\n' ' '); th=$(top -l 1 -pid $PID -stats th | tail -1); echo "pid=$PID footprint=$fp threads=$th" ;;
  cpu) a=$(ps -o cputime= -p $PID); sleep "$2"; b=$(ps -o cputime= -p $PID); python3 - "$a" "$b" "$2" <<'PY'
import sys
def s(t):
    p=t.strip().split(':'); return sum(float(x)*60**i for i,x in enumerate(reversed(p)))
a,b,w=s(sys.argv[1]),s(sys.argv[2]),float(sys.argv[3]); print(f"cpu_s={b-a:.2f} janela={w}s pct_um_nucleo={(b-a)/w*100:.2f}")
PY
  ;;
  *) echo "uso: ios.sh snap | cpu <segundos>"; exit 1 ;;
esac
