#!/usr/bin/env bash
# Taille d'une base Supabase et de ses cinq plus grosses tables, pour `db-size-watch.yml`.
# Usage : DB_URL_BRUTE=<adresse> bash scripts/ci/db-size-read.sh <fichier de sortie>
# Lecture seule. L'adresse passe par l'environnement et n'est jamais affichée.
set -euo pipefail
out="$1"
url="$(node "$(dirname "$0")/db-size.mjs" --print-url DB_URL_BRUTE)"
[ -z "${GITHUB_ACTIONS:-}" ] || echo "::add-mask::${url}"
psql "${url}" -qtA -v ON_ERROR_STOP=1 \
  -c "begin transaction read only" \
  -c "select 'total|' || sum(pg_database_size(datname))::bigint from pg_database" \
  -c "select 'table|' || n.nspname || '.' || c.relname || '|' || pg_total_relation_size(c.oid)
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where c.relkind in ('r', 'm') and n.nspname not in ('pg_catalog', 'pg_toast')
       order by pg_total_relation_size(c.oid) desc limit 5" \
  -c "commit" > "${out}"
grep -E '^total\|[0-9]+$' "${out}" >/dev/null || { echo "::error::Aucune taille lue : lecture suspecte."; exit 1; }
