#!/bin/bash
# Double-click to install. It only runs install.sh, which sits beside it.
cd "$(dirname "$0")" || exit 1
bash ./install.sh
echo
read -r -p "Press Return to finish. "
