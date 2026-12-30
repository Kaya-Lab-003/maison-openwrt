#!/bin/sh
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Opens one on-demand SSH terminal per session, on a secret single-use address.
# FR: Ouvre un terminal SSH à la demande, sur une adresse secrète à usage unique.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
# Ouvre un terminal SSH dans le navigateur : un ttyd par session, adresse secrète, une seule connexion.
#   terminal ouvrir HOTE PORT UTILISATEUR ANCIEN(0|1) LANGUE(fr|en)
#   terminal fermer PORT_LOCAL
#   terminal oublier HOTE PORT
export HOME=/root PATH=/usr/sbin:/usr/bin:/sbin:/bin
RUN="${MAISON_RUN:-/var/run/maison}"; TTYD="${MAISON_TTYD:-/usr/bin/ttyd}"
rate() { echo "{\"erreur\":\"$1\"}"; exit 0; }
hote_ok() { case "$1" in ''|-*|*[!A-Za-z0-9.:-]*) return 1 ;; esac; [ "${#1}" -le 253 ]; }
port_ok() { case "$1" in ''|*[!0-9]*) return 1 ;; esac; [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }
vivant() { [ -s "$RUN/term.$1" ] && kill -0 "$(cat "$RUN/term.$1")" 2>/dev/null; }

case "$1" in
  ouvrir)
    H="$2"; P="$3"; U="$4"; A="$5"; MAISON_LANGUE="${6:-en}"; export MAISON_LANGUE
    [ -x "$TTYD" ] || rate "ttyd n'est pas installé"
    hote_ok "$H" || rate "hôte invalide"; port_ok "$P" || rate "port invalide"
    case "$U" in ''|-*|*[!A-Za-z0-9._@\\-]*) rate "utilisateur invalide" ;; esac
    mkdir -p "$RUN"; L=
    for L in 7691 7692 7693 fin; do [ "$L" = fin ] && rate "trois terminaux sont déjà ouverts"; vivant "$L" || break; done
    S="$(head -c 32 /dev/urandom | sha256sum | cut -c1-40)"; [ "${#S}" = 40 ] || rate "pas de secret"
    rm -f "$RUN/term.$L"
    start-stop-daemon -S -b -m -p "$RUN/term.$L" -x "$TTYD" -- -p "$L" -b "/$S" -W -O -o -m 1 -P 20 \
      -t 'theme={"background":"#0a1f24","foreground":"#e2eceb","cursor":"#f2b705","selectionBackground":"#2f555c"}' \
      -t fontSize=14 -t disableLeaveAlert=true -t disableReconnect=true -t "titleFixed=$H" \
      "$0" client "$H" "$P" "$U" "$A" >/dev/null 2>&1 || rate "le terminal n'a pas démarré"
    # Personne ne s'est connecté en 60 secondes : on ferme.
    ( sleep 60; command -v netstat >/dev/null || exit; netstat -tn 2>/dev/null | grep ESTABLISHED | grep -q ":$L " || "$0" fermer "$L" ) >/dev/null 2>&1 </dev/null &
    echo "{\"port\":$L,\"chemin\":\"$S\"}" ;;
  fermer)
    case "$2" in 7691|7692|7693) ;; *) rate "port invalide" ;; esac
    vivant "$2" && kill "$(cat "$RUN/term.$2")" 2>/dev/null; rm -f "$RUN/term.$2"; echo '{"ok":1}' ;;
  oublier)
    hote_ok "$2" && port_ok "$3" || rate "hôte invalide"
    K="$HOME/.ssh/known_hosts"; [ "$3" = 22 ] && N="$2" || N="[$2]:$3"
    [ -f "$K" ] && awk -v n="$N" '{ k = 1; c = split($1, a, ","); for (i = 1; i <= c; i++) if (a[i] == n) k = 0; if (k) print }' "$K" > "$K.maison" && cat "$K.maison" > "$K"
    rm -f "$K.maison"; echo '{"ok":1}' ;;
  client)
    case "$MAISON_LANGUE" in fr) M1="Connexion à" M2="Session terminée. Appuie sur Entrée pour fermer." ;; *) M1="Connecting to" M2="Session ended. Press Enter to close." ;; esac
    H="$2"; P="$3"; U="$4"; A="$5"
    mkdir -p "$HOME/.ssh" && chmod 700 "$HOME/.ssh"
    printf '\033[33m%s %s@%s, port %s…\033[0m\n' "$M1" "$U" "$H" "$P"
    if ssh -V 2>&1 | grep -q OpenSSH; then
      set -- -p "$P" -o ServerAliveInterval=30 -o ConnectTimeout=15 -o HashKnownHosts=no
      # Anciens équipements réseau : algorithmes que OpenSSH refuse par défaut.
      [ "$A" = 1 ] && set -- "$@" -o KexAlgorithms=+diffie-hellman-group14-sha1,diffie-hellman-group-exchange-sha1,diffie-hellman-group1-sha1 \
        -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa -o Ciphers=+aes128-cbc,aes256-cbc,3des-cbc -o MACs=+hmac-sha1 -o RequiredRSASize=1024
      ssh "$@" -l "$U" -- "$H"
    else
      dbclient -p "$P" -K 30 "$U@$H"
    fi
    printf '\n\033[33m%s\033[0m' "$M2"; read -r _ ;;
  *) rate "action inconnue" ;;
esac
