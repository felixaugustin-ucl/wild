#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist

find . -mindepth 1 -maxdepth 1 \
  ! -name .git \
  ! -name .github \
  ! -name dist \
  ! -name node_modules \
  ! -name .env \
  ! -name registrations.csv \
  ! -name server.rb \
  ! -name Gemfile \
  ! -name Gemfile.lock \
  -exec cp -R {} dist/ \;
