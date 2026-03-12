#!/bin/sh
set -e

host="${DB_HOST:-db}"
port="${DB_PORT:-3306}"

until nc -z "$host" "$port"; do
  echo "等待数据库启动: $host:$port"
  sleep 2
done

echo "数据库已就绪"
