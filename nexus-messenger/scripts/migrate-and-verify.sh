#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../backend"
npx prisma generate
npx prisma migrate deploy
npm run build
echo "Prisma migration and build verified."
