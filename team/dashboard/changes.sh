#!/bin/sh
# Leader: prints one line when the dashboard data changed, at most once every 4 minutes
cd "$(dirname "$0")/.." ; last=""
while true; do
  now=$(cat chat.jsonl tasks.json status/*.json 2>/dev/null | cksum)
  [ "$now" != "$last" ] && [ -n "$last" ] && echo "dashboard changed: $(tail -1 chat.jsonl | cut -c1-160)"
  last="$now"; sleep 240
done
