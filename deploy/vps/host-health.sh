#!/bin/sh
# Read-only host checks, no requests or changes.
set -eu
df -Pk / | awk 'NR==2 {p=$5;sub(/%/,"",p);printf "root_disk_used_percent=%s\n",p;if(p>=85)exit 2}'
awk '/MemTotal:/ {t=$2} /MemAvailable:/ {a=$2} END {if(t<=0||a<0)exit 1;printf "memory_used_percent=%d\n",100*(t-a)/t;if(a<t*0.15)exit 2}' /proc/meminfo
printf 'load_average='; cut -d' ' -f1-3 /proc/loadavg
