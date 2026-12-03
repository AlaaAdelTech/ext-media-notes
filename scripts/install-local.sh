#!/usr/bin/env bash
# نسخ ملفات الإضافة المبنية إلى خزنة Obsidian للتجربة المحلية.
set -euo pipefail
vault="${1:?Usage: $0 /path/to/vault}"
dest="$vault/.obsidian/plugins/ext-media-notes"
mkdir -p "$dest"
cp main.js manifest.json styles.css "$dest/"
echo "Installed to $dest"
