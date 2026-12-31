#!/bin/sh
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Updates Maison from its GitHub repository, only when asked from the console.
# FR: Met Maison à jour depuis son dépôt GitHub, seulement à la demande depuis la console.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
#   maj verifier              what is published / ce qui est publié (JSON)
#   maj installer VERSION fr  install it, in the background / l'installer, en arrière-plan
#   maj etat                  progress / avancement
VERSION="@VERSION@"
SOURCE="${MAISON_SOURCE:-@SOURCE@}"
RUN="${MAISON_RUN:-/var/run/maison}"
export PATH=/usr/sbin:/usr/bin:/sbin:/bin${MAISON_CHEMIN:+:$MAISON_CHEMIN}

etat() { printf '{"etape":"%s","code":"%s"}\n' "$1" "$2" > "$RUN/maj.tmp" && mv "$RUN/maj.tmp" "$RUN/maj"; }
rate() { rm -rf "$D"; etat erreur "$1"; exit 1; }
# EN: HTTPS only, and the certificate is checked. FR : HTTPS seulement, et le certificat est vérifié.
command -v uclient-fetch >/dev/null 2>&1 && OUTIL=uclient-fetch || OUTIL=wget
# EN: Both tools return 8 when the server answers with an error, such as 404. FR : Les deux outils rendent 8 quand le serveur répond par une erreur, comme 404.
prendre() { $OUTIL -q -T 15 -O "$2" "$SOURCE/$1" 2>/dev/null ; P=$?; [ $P = 0 ] && [ -s "$2" ]; }
panne() { [ "$P" = 8 ] && echo absent || echo reseau; }
champ() { jsonfilter -i "$1" -e "@.$2" 2>/dev/null; }
version_ok() { echo "$1" | grep -qE '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'; }
# EN: true if $1 is newer than $2. FR : vrai si $1 est plus récente que $2.
plus_recente() { echo "$1 $2" | awk '{ split($1, a, "."); split($2, b, "."); for (i = 1; i <= 3; i++) { if (a[i] + 0 > b[i] + 0) exit 0; if (a[i] + 0 < b[i] + 0) exit 1 } exit 1 }'; }
en_cours() { case "$(cat "$RUN/maj" 2>/dev/null)" in *fini*|*erreur*) return 1 ;; esac; [ -s "$RUN/maj.pid" ] && kill -0 "$(cat "$RUN/maj.pid")" 2>/dev/null; }

# EN: Everything is inside a function: the shell reads it whole before the installer replaces this very file.
# FR : Tout est dans une fonction : le shell la lit en entier avant que l'installateur remplace ce fichier même.
principal() {
  umask 077; mkdir -p "$RUN"; D=
  case "$1" in
    verifier)
      D="$(mktemp -d /tmp/maison.XXXXXX)" || exit 1
      if prendre version.json "$D/v" && version_ok "$(champ "$D/v" version)"; then cat "$D/v"; else echo "{\"erreur\":\"$(panne)\"}"; fi
      rm -rf "$D" ;;
    etat) cat "$RUN/maj" 2>/dev/null || echo '{"etape":""}' ;;
    installer)
      version_ok "$2" || { echo '{"erreur":"version"}'; return; }
      en_cours && { echo '{"ok":1}'; return; }
      etat telechargement
      # EN: Detached, because the installer restarts rpcd, which launched us. FR : Détaché, car l'installateur redémarre rpcd, qui nous a lancés.
      start-stop-daemon -S -b -m -p "$RUN/maj.pid" -x "$0" -- travailler "$2" "$3" >/dev/null 2>&1 || { etat erreur lancement; echo '{"erreur":"lancement"}'; return; }
      echo '{"ok":1}' ;;
    travailler)
      D="$(mktemp -d /tmp/maison.XXXXXX)" || rate place
      prendre version.json "$D/v" || rate "$(panne)"
      N="$(champ "$D/v" version)"; SOMME="$(champ "$D/v" sha256)"
      [ "$N" = "$2" ] || rate version
      plus_recente "$N" "$VERSION" || rate ancienne
      echo "$SOMME" | grep -qE '^[0-9a-f]{64}$' || rate somme
      # EN: The page and its scripts need about 400 KB. FR : La page et ses scripts prennent environ 400 Ko.
      LIBRE="$(df -k "${MAISON_RACINE:-/}" | awk 'NR > 1 { l = $(NF - 2) } END { print l + 0 }')"
      [ "$LIBRE" -ge 500 ] || rate place
      prendre maison-openwrt.sh "$D/i" || rate "$(panne)"
      etat verification
      [ "$(sha256sum "$D/i" | cut -d' ' -f1)" = "$SOMME" ] || rate somme
      sh -n "$D/i" 2>/dev/null || rate somme
      etat installation
      case "$3" in fr) L=fr ;; *) L=en ;; esac
      umask 022
      MAISON_LANG="$L" sh "$D/i" maj > "$RUN/maj.log" 2>&1 </dev/null || rate installation
      rm -rf "$D"; etat fini ;;
    *) echo '{"erreur":"action"}' ;;
  esac
}
principal "$@"; exit
