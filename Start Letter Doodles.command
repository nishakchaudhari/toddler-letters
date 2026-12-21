#!/bin/bash
# Double-click to start Letter Doodles for a phone or iPad on this Wi-Fi.
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  exec python3 tools/serve.py
fi
echo "Python 3 is needed. Install it from https://www.python.org/downloads/ and double-click this file again."
read -r -p "Press Enter to close."
