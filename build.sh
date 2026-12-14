#!/usr/bin/env bash

set -Eeuo pipefail

# Transpile to javascript
tsc -p tsconfig.json
tsc -p tsconfig.browser.json

# Remove tests
find ./dist \
    -type f \
    -name '*.js' \
    -print0 |
while IFS= read -r -d '' file; do
    # Make tests undefined
    perl -pi \
        -e 's/\Qawait import\E/undefined/g' \
        "$file"
    perl -pi \
        -e 's/\Qimport.meta.vitest\E/undefined/g' \
        "$file"
    # Remove tests from javascript
    terser "$file" \
        --compress 'defaults=false,evaluate=true,conditionals=true,dead_code=true' \
        --format beautify \
        --comments all \
        --output "$file.tmp"
    mv "$file.tmp" "$file"
done
