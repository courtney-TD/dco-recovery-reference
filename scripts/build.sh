#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
rm -rf dist
mkdir -p dist/server dist/.openai
cp .openai/hosting.json dist/.openai/
cp -r drizzle dist/.openai/
node scripts/bundle.mjs
