#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist

find . -mindepth 1 -maxdepth 1 \
  ! -name .git \
  ! -name .github \
  ! -name .wrangler \
  ! -name dist \
  ! -name node_modules \
  ! -name .env \
  ! -name src \
  ! -name package.json \
  ! -name wrangler.toml \
  ! -name registrations.csv \
  ! -name server.rb \
  ! -name Gemfile \
  ! -name Gemfile.lock \
  ! -name functions \
  ! -name schema.sql \
  -exec cp -R {} dist/ \;

cp dist/calculation.js dist/calculation-fixed-costs.js
