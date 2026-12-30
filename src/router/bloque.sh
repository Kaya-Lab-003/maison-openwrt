#!/bin/sh
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Block page shown to devices without internet access.
# FR: Page montrée aux appareils dont Internet est coupé.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
# Page montrée aux appareils dont Internet est coupé (port 8088, réseau local seulement).
PORT=8088
echapper() { sed 's/&/\&amp;/g;s/</\&lt;/g;s/>/\&gt;/g;s/"/\&quot;/g'; }
# Langue du navigateur de l'appareil : français ou anglais.
case "$HTTP_ACCEPT_LANGUAGE" in fr*|FR*) L=fr ;; *) L=en ;; esac
t() { [ "$L" = fr ] && printf '%s' "$1" || printf '%s' "$2"; }
LAN="$(uci -q get network.lan.ipaddr)"; LAN="${LAN%% *}"; LAN="${LAN%%/*}"

if [ -n "$LAN" ] && [ "$HTTP_HOST" != "$LAN:$PORT" ]; then
  # Une redirection, et pas la page elle-même : le téléphone reconnaît alors un portail.
  printf 'Status: 302 Found\r\nLocation: http://%s:%s/\r\nCache-Control: no-store\r\nContent-Type: text/plain\r\n\r\nNo internet / Internet est coupé\n' "$LAN" "$PORT"
  exit 0
fi

T="$(uci -q get maison.page.titre | echapper)"; M="$(uci -q get maison.page.message | echapper)"
IP="${REMOTE_ADDR#::ffff:}"; FIN=
MAC="$(awk -v ip="$IP" '$1 == ip { print tolower($4); exit }' "${MAISON_ARP:-/proc/net/arp}" 2>/dev/null)"
[ -n "$MAC" ] && FIN="$(awk -v m="$MAC" '$1 == m { print $2; exit }' "${MAISON_ETAT:-/var/run/maison/coupes}" 2>/dev/null)"
case "$FIN" in [0-2][0-9]:[0-5][0-9]) FIN="<p class=\"h\">$(t "Internet revient à" "The internet comes back at") <b>$(t "${FIN%:*} h ${FIN#*:}" "$FIN")</b>.</p>" ;; *) FIN= ;; esac

printf 'Status: 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n\r\n'
cat <<FIN_HTML
<!DOCTYPE html><html lang="$L"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>$(t "Internet est coupé" "No internet access")</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f2f36;color:#eaf3f2;font:18px/1.5 system-ui,"Segoe UI",sans-serif}main{max-width:30rem;padding:2rem}h1{font-size:1.9rem;line-height:1.2;margin:1.6rem 0 .8rem;overflow-wrap:anywhere}p{margin:0 0 1rem;overflow-wrap:anywhere}.h{border-left:4px solid #f2b705;padding-left:.9rem}.f{display:flex;align-items:center}.f i{height:8px;width:5rem;background:#f2b705}.f i+i{margin-left:1.6rem;opacity:.35}</style></head>
<body><main><div class="f" aria-hidden="true"><i></i><i></i></div><h1>${T:-$(t "Internet n’est pas autorisé" "Internet access is not allowed")}</h1><p>${M:-$(t "L’accès à Internet est coupé pour cet appareil. Adresse-toi à l’administrateur du réseau." "Internet access is cut off for this device. Contact the network administrator.")}</p>$FIN</main></body></html>
FIN_HTML
