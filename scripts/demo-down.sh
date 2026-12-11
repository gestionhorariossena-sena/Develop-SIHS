#!/usr/bin/env bash
set -euo pipefail

DEMO_DATABASE_URL= \
DEMO_SUPABASE_INTERNAL_URL= \
DEMO_SUPABASE_ANON_KEY= \
DEMO_SUPABASE_SERVICE_ROLE_KEY= \
  docker compose -f compose.demo.yml down --remove-orphans
supabase stop
