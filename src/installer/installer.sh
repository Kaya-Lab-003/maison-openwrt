#!/bin/sh
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Installer: everything in one file, nothing else to download.
# FR: Installeur : tout est dans ce fichier, rien d’autre à télécharger.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
#
#   sh maison-openwrt.sh              install or update   / installer ou mettre à jour
#   sh maison-openwrt.sh maj          update, no questions (used by the console) / mise à jour sans question
#   sh maison-openwrt.sh uninstall    remove              / désinstaller
#
# Installing changes no network, Wi-Fi or firewall setting, and keeps LuCI.
# L'installation ne change ni le réseau, ni le Wi-Fi, ni le pare-feu, et garde LuCI.
R="${MAISON_RACINE:-}"   # tests only / uniquement pour les tests
WWW="$R/www/maison"; ACL="$R/usr/share/rpcd/acl.d/maison.json"
LIBX="$R/usr/libexec/maison"; INI="$R/etc/init.d/maison"; WEB="$R/usr/share/maison/web"

case "${MAISON_LANG:-$LANG}" in fr*) L=fr ;; en*) L=en ;; *) L= ;; esac
if [ -z "$L" ] && [ -t 0 ]; then printf 'Language / Langue [en/fr] : '; read -r L; fi
[ "$L" = fr ] || L=en
t() { [ "$L" = fr ] && printf '%s' "$1" || printf '%s' "$2"; }
dire() { echo "$(t "$1" "$2")"; }
arret() { echo "$(t "Arrêt : $1" "Stopped: $2")" >&2; exit 1; }
oui() { printf '%s' "$(t "$1 [o/N] " "$2 [y/N] ")"; read -r V; case "$V" in [oOyY]*) return 0 ;; esac; return 1; }
ecrire() { arret "écriture impossible." "cannot write to storage."; }
# apk depuis OpenWrt 25.12, opkg avant.
if command -v apk >/dev/null 2>&1; then paquets() { apk update && apk add "$@"; }
elif command -v opkg >/dev/null 2>&1; then paquets() { opkg update && opkg install "$@"; }
else paquets() { return 1; }; fi

case "$1" in desinstaller|uninstall)
  [ -x "$INI" ] && { "$INI" stop; "$INI" disable; }
  rm -f "$INI" "$LIBX/horaires" "$LIBX/terminal" "$LIBX/maj" "$WEB/p/bloque" "$R/etc/config/maison" "$R/etc/config/maison_ssh"
  rm -f "$WWW/index.html" "$ACL"
  rmdir "$LIBX" "$WWW" "$WEB/p" "$WEB" "${WEB%/*}" 2>/dev/null
  uci -q delete rpcd.maison && uci commit rpcd
  /etc/init.d/rpcd restart
  dire "Maison est retirée. Les règles, redirections, VLAN et VPN créés avec elle restent dans LuCI." "Maison is removed. Rules, port forwards, VLANs and the VPN created with it remain in LuCI."
  exit 0 ;;
esac

[ "$(id -u)" = 0 ] || arret "connecte-toi en root." "sign in as root."
[ -n "$(uci -q get uhttpd.main.ubus_prefix)" ] || arret "LuCI n'est pas installé, ou l'accès ubus de uhttpd est désactivé (uhttpd-mod-ubus)." "LuCI is not installed, or uhttpd's ubus access is disabled (uhttpd-mod-ubus)."
command -v nft >/dev/null 2>&1 || arret "OpenWrt 22.03 ou plus récent est nécessaire (nftables)." "OpenWrt 22.03 or later is required (nftables)."
for o in luci-rpc luci; do
  ubus list "$o" >/dev/null 2>&1 || arret "le module $o manque (rpcd-mod-luci, livré avec LuCI)." "module $o is missing (rpcd-mod-luci, shipped with LuCI)."
done

# Mise à jour : le mot de passe déjà choisi est gardé.
H="$(uci -q get rpcd.maison.password)"
if [ -n "$H" ]; then
  dire "Mise à jour : le mot de passe du compte « maison » ne change pas." "Update: the password of the 'maison' account does not change."
else
  [ "$1" = maj ] && arret "Maison n'est pas installée." "Maison is not installed."
  dire "Choisis un mot de passe pour le compte « maison » (lecture seule)." "Choose a password for the 'maison' account (read only)."
  dire "Prends-en un différent de celui de root. 8 caractères minimum." "Make it different from root's. 8 characters minimum."
  printf '%s' "$(t "Mot de passe : " "Password: ")"; read -r -s P; echo
  printf '%s' "$(t "Encore une fois : " "Once more: ")"; read -r -s P2; echo
  [ "$P" = "$P2" ] || arret "les deux mots de passe diffèrent. Rien n'a été installé." "the passwords do not match. Nothing was installed."
  [ "${#P}" -ge 8 ] || arret "mot de passe trop court. Rien n'a été installé." "password too short. Nothing was installed."
  H="$(uhttpd -m "$P")"; P=; P2=
  case "$H" in '$'*) ;; *) arret "impossible de chiffrer le mot de passe. Rien n'a été installé." "the password could not be hashed. Nothing was installed." ;; esac
fi

mkdir -p "$WWW" "${ACL%/*}" "$LIBX" "$WEB/p" "${INI%/*}" "$R/etc/config" || ecrire
for c in maison maison_ssh; do [ -f "$R/etc/config/$c" ] || : > "$R/etc/config/$c"; done
chmod 600 "$R/etc/config/maison_ssh"
@FICHIERS@
chmod 755 "$LIBX/horaires" "$LIBX/terminal" "$LIBX/maj" "$INI" "$WEB/p/bloque"
chmod 644 "$ACL" "$WWW/index.html"

uci -q delete rpcd.maison
uci set rpcd.maison=login
uci set rpcd.maison.username=maison
uci set rpcd.maison.password="$H"
uci add_list rpcd.maison.read=maison
uci commit rpcd
"$INI" enable; "$INI" restart

# EN: Update started from the console: nothing to ask. FR : Mise à jour lancée depuis la console : rien à demander.
if [ "$1" = maj ]; then /etc/init.d/rpcd restart; exit 0; fi

VPN=
if ! command -v wg >/dev/null 2>&1 && oui "Installer aussi le VPN WireGuard ? Il faut Internet et un redémarrage." "Also install the WireGuard VPN? Needs internet and a restart."; then
  if paquets luci-proto-wireguard; then VPN=1; else dire "WireGuard n'a pas pu être installé. Le reste de la console fonctionne." "WireGuard could not be installed. The rest of the console works."; fi
fi
if [ ! -x /usr/bin/ttyd ] && oui "Installer aussi le terminal SSH (ttyd et OpenSSH, environ 3 à 4 Mo) ?" "Also install the SSH terminal (ttyd and OpenSSH, about 3 to 4 MB)?"; then
  if paquets ttyd openssh-client; then
    # Maison lance ttyd à la demande : le service d'origine, ouvert en permanence, est arrêté.
    /etc/init.d/ttyd stop; /etc/init.d/ttyd disable
  else dire "Le terminal n'a pas pu être installé. Le reste de la console fonctionne." "The terminal could not be installed. The rest of the console works."; fi
fi

/etc/init.d/rpcd restart
IP="$(uci -q get network.lan.ipaddr)"; IP="${IP%% *}"
dire "C'est prêt : http://${IP%%/*}/maison/  (compte : maison en lecture, root pour modifier)" "Ready: http://${IP%%/*}/maison/  (account: maison to view, root to make changes)"
dire "LuCI peut te redemander de te connecter, c'est normal." "LuCI may ask you to sign in again, that is normal."
if [ "$VPN" = 1 ]; then
  if oui "Redémarrer maintenant pour activer le VPN ? Internet coupe environ 2 minutes." "Restart now to activate the VPN? The internet drops for about 2 minutes."; then reboot
  else dire "Pense à redémarrer avant de créer le VPN." "Remember to restart before you create the VPN."; fi
fi
exit 0
