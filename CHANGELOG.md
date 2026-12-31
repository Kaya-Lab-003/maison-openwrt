# Changelog / Journal des versions

## 1.2.1 (2026-12-30)

**EN** New: Maison warns you when a static address, a rule or a port forward still points to an old network. The kernel log shows real dates. Fixed: port panel and icon colours in dark themes, WireGuard shown as Ethernet, example addresses now follow your own network, and a clearer message when no update is published.

**FR** Nouveau : Maison t'avertit quand une adresse fixe, une règle ou une redirection vise encore un ancien réseau. Le journal du noyau affiche de vraies dates. Corrigé : couleurs du panneau des prises et des icônes dans les thèmes sombres, WireGuard affiché comme Ethernet, adresses d'exemple qui suivent ton réseau, et message plus clair quand aucune mise à jour n'est publiée.

## 1.2.0 (2026-12-30)

**EN** Thanks to the first testers on the OpenWrt forum. New: update Maison from the About page, brightness setting (automatic, light, dark) and a Night theme, the menu and the page scroll separately. Fixed: the SSH access page no longer loads forever on routers without Dropbear, and other pages now say why they cannot load. "2.4 GHz" is written with a point in English, and dates and numbers follow the region of the browser. Wi-Fi is also listed under Network, and About is the last entry under System.

**FR** Merci aux premiers testeurs du forum OpenWrt. Nouveau : mise à jour de Maison depuis la page À propos, réglage de la luminosité (automatique, clair, sombre) et thème Nuit, menu et page qui défilent séparément. Corrigé : la page Accès SSH ne charge plus sans fin sur les routeurs sans Dropbear, et les autres pages disent maintenant pourquoi elles ne peuvent pas charger. « 2.4 GHz » s'écrit avec un point en anglais, et les dates et nombres suivent la région du navigateur. Le Wi-Fi est aussi dans Réseau, et À propos est la dernière entrée de Système.

## 1.1.1 (2026-12-29)

**EN** Fixed: in the menu, the group of the current screen (and "Advanced LuCI") could not be folded.

**FR** Corrigé : dans le menu, le groupe de l'écran affiché (et « LuCI avancé ») ne pouvait pas être replié.

## 1.1.0 (2026-12-29)

**EN** New home page with a live network map, a two-level menu (everyday tasks first, advanced settings folded), quick search with Ctrl+K, a "?" next to technical words. New: ad blocking in one click, guest Wi-Fi with a QR code, device names and icons, parental controls on one page, a step-by-step connection check. Fixed: WPA3 is no longer offered on Broadcom Wi-Fi such as the Netgear R8000, where it prevented devices from connecting. One version for every router: WPA3 stays the default wherever the chip supports it. Checked on a simulated router, reports from real ones are welcome. `docs/index.html` is an online demo for GitHub Pages.

**FR** Nouvel accueil avec une carte du réseau en direct, menu à deux niveaux (le quotidien d'abord, les réglages avancés repliés), recherche rapide avec Ctrl+K, un « ? » à côté des mots techniques. Nouveau : blocage des pubs en un clic, Wi-Fi invités avec code QR, noms et icônes d'appareils, contrôle parental sur une seule page, vérification de la connexion étape par étape. Corrigé : WPA3 n'est plus proposé sur les Wi-Fi Broadcom comme le Netgear R8000, où il empêchait les appareils de se connecter. Une seule version pour tous les routeurs : WPA3 reste le choix par défaut partout où la puce le permet. Vérifié sur un routeur simulé, les retours d'essai sur de vrais routeurs sont bienvenus. `docs/index.html` est une démo en ligne pour GitHub Pages.

## 1.0.0 (2026-12-28)

**EN** First public release: dashboard, Wi-Fi, VLANs, isolated networks, firewall, port forwards, WireGuard VPN, access schedules, block page, SSH terminal, packages, backup and upgrade. English and French, four themes.

**FR** Première version publique : tableau de bord, Wi-Fi, VLAN, réseaux isolés, pare-feu, redirections de ports, VPN WireGuard, horaires d'accès, page de blocage, terminal SSH, logiciels, sauvegarde et mise à jour. Français et anglais, quatre thèmes.
