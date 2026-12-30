#!/bin/sh
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Applies access schedules and the block page redirect, in a separate nftables table.
# FR: Applique les horaires et la redirection vers la page de blocage, dans une table nftables à part.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
# Coupe Internet aux appareils selon /etc/config/maison (sections « horaire »).
# Montre aussi la page de blocage aux appareils refusés par le pare-feu.
# Table nftables à part : le pare-feu d'OpenWrt n'est jamais modifié.
. "${MAISON_LIB:-/lib/functions.sh}"

minutes() { local h="${1%%:*}" m="${1##*:}"; h="${h#0}"; m="${m#0}"; echo $(( ${h:-0} * 60 + ${m:-0} )); }

examiner() {
  local s="$1" on mac jours debut fin a b
  config_get on "$s" enabled 1; [ "$on" = 0 ] && return
  config_get mac "$s" mac; config_get jours "$s" days
  config_get debut "$s" start; config_get fin "$s" stop
  echo "$mac" | grep -qiE '^([0-9a-f]{2}:){5}[0-9a-f]{2}$' || return
  case "$debut$fin" in [0-2][0-9]:[0-5][0-9][0-2][0-9]:[0-5][0-9]) ;; *) return ;; esac
  a="$(minutes "$debut")"; b="$(minutes "$fin")"
  local auj=0 hier=0
  case " $jours " in *" $JOUR "*) auj=1 ;; esac
  case " $jours " in *" $HIER "*) hier=1 ;; esac
  if [ "$a" -lt "$b" ]; then
    [ $auj = 1 ] && [ "$MIN" -ge "$a" ] && [ "$MIN" -lt "$b" ] || return
  else # la coupure passe minuit : elle appartient au jour où elle commence
    { [ $auj = 1 ] && [ "$MIN" -ge "$a" ]; } || { [ $hier = 1 ] && [ "$MIN" -lt "$b" ]; } || return
  fi
  mac="$(echo "$mac" | tr A-F a-f)"
  case " $MACS " in *" $mac "*) ;; *) MACS="${MACS:+$MACS }$mac"; ETAT="$ETAT$mac $fin
" ;; esac
}

virgules() { echo "$*" | sed 's/  */, /g'; }
port80() { # vrai si la liste de ports contient 80, ou si elle est vide
  [ -z "$1" ] && return 0
  local p; for p in $1; do p="$(echo "$p" | tr : -)"; [ "${p%-*}" -le 80 ] 2>/dev/null && [ "${p#*-}" -ge 80 ] 2>/dev/null && return 0; done
  return 1
}

# Suit les règles lan vers wan dans l'ordre : la première qui vise le port 80 décide.
regle() {
  local s="$1" v on src dest cible proto mac sip dip port o c4= ligne suite
  config_get on "$s" enabled 1; [ "$on" = 0 ] && return
  config_get src "$s" src; config_get dest "$s" dest; config_get cible "$s" target DROP
  [ "$src" = lan ] || return; case "$dest" in wan|'*') ;; *) return ;; esac
  # Critères que cette page ne sait pas suivre : on laisse le pare-feu seul.
  for o in ipset src_port mark set_mark limit start_time stop_time start_date stop_date weekdays monthdays helper device icmp_type family; do
    config_get v "$s" "$o"; [ -n "$v" ] && return; done
  config_get proto "$s" proto tcpudp; case " $proto " in *" all "*|*" any "*|*" tcp "*|*tcpudp*|*" 6 "*) ;; *) return ;; esac
  config_get mac "$s" src_mac; config_get sip "$s" src_ip; config_get dip "$s" dest_ip; config_get port "$s" dest_port
  port80 "$port" || return
  echo "$mac$sip$dip" | grep -q '[^0-9A-Fa-f:./ ]' && return
  case "$sip$dip" in *:*) return ;; esac
  ligne=; [ -n "$mac" ] && ligne="ether saddr { $(virgules $mac) } "
  [ -n "$sip" ] && ligne="${ligne}ip saddr { $(virgules $sip) } "
  [ -n "$dip" ] && ligne="${ligne}ip daddr { $(virgules $dip) } "
  case "$cible" in REJECT|DROP|reject|drop) suite="redirect to :8088" ;; ACCEPT|accept) suite=return ;; *) return ;; esac
  PAGE="$PAGE    ${ligne}tcp dport 80 $suite
"
}

appliquer() {
  local tz lan txt coupe= page=; MACS=; ETAT=; PAGE=
  tz="$(uci -q get system.@system[0].timezone)"; export TZ="${tz:-UTC}"
  set -- ${MAISON_DATE:-$(date '+%Y %u %H:%M')}
  JOUR="$2"; HIER=$(( (JOUR + 5) % 7 + 1 )); MIN="$(minutes "$3")"
  # Horloge pas encore réglée après un démarrage : aucun horaire appliqué.
  [ "$1" -ge 2026 ] && { config_load maison; config_foreach examiner horaire; }
  mkdir -p "$RUN"; printf '%s' "$ETAT" > "$RUN/coupes"
  lan="$(uci -q get network.lan.device)"; lan="${lan:-br-lan}"
  if [ "$(uci -q get maison.page.enabled)" != 0 ]; then config_load firewall; config_foreach regle rule; else PAGE=; fi
  if [ -n "$MACS" ]; then
    coupe="  chain horaires {
    type filter hook forward priority -5; policy accept;
    oifname != \"$lan\" oifname != \"br-*\" ether saddr { $(virgules $MACS) } jump refus
  }
  chain refus {
    meta l4proto tcp reject with tcp reset
    reject with icmpx type admin-prohibited
  }
"
    [ "$(uci -q get maison.page.enabled)" != 0 ] && PAGE="    ether saddr { $(virgules $MACS) } tcp dport 80 redirect to :8088
$PAGE"
  fi
  case "$PAGE" in *redirect*) page="  chain page {
    type nat hook prerouting priority -110; policy accept;
    iifname != \"$lan\" return
    fib daddr type local return
$PAGE  }
" ;; esac
  txt="$coupe$page"
  if [ -z "$txt" ]; then nft delete table inet maison 2>/dev/null; AVANT=; return; fi
  [ "$txt" = "$AVANT" ] && nft list table inet maison >/dev/null 2>&1 && return
  printf 'table inet maison\ndelete table inet maison\ntable inet maison {\n%s}\n' "$txt" | nft -f - && AVANT="$txt"
}

RUN="${MAISON_RUN:-/var/run/maison}"
AVANT=
[ "$1" = une-fois ] && { appliquer; exit; }
while :; do appliquer; s="$(date +%S)"; sleep $(( 61 - ${s#0} )); done
