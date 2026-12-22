#!/bin/sh
set -e

echo "Syncing database schema with Prisma contract..."
npx prisma db migrate

echo "Starting application..."
exec node dist/main.js
