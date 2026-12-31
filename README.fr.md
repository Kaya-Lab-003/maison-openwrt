# Maison

**Une console web claire et conviviale pour les routeurs OpenWrt.** Créée par **Adnen Yakoubi**, **Kaya Lab**.

[English](README.md) · [Installer](#installer) · [VPN](#rejoindre-la-maison-en-vpn) · [Démo en ligne](https://kaya-lab-003.github.io/maison-openwrt/) · [Architecture](docs/architecture.md)

**[Essayer la démo en ligne](https://kaya-lab-003.github.io/maison-openwrt/)** : pas besoin de routeur. Elle tourne dans ton navigateur avec des données inventées, tu peux donc cliquer partout sans risque.

[![Carte du réseau](docs/images/map-fr.png)](https://kaya-lab-003.github.io/maison-openwrt/)

Maison met les tâches courantes à un clic : voir ce qui se passe, couper un appareil, ouvrir un port, séparer ton réseau, rejoindre la maison en VPN depuis ton téléphone. Elle est organisée comme la console d'un pare-feu d'entreprise, mais avec des mots simples, en français et en anglais.

C'est une seule page, servie par le routeur lui-même. Pas de cloud, pas de compte, pas de pistage.

## Ce qu'elle fait

| Domaine | Fonctions |
|---|---|
| **Au quotidien** | Carte du réseau en direct, noms d'appareils, pause et horaires, Wi-Fi invités avec code QR, blocage des pubs, vérification de la connexion |
| **Tableau de bord** | État d'Internet, débit en direct, prises, mémoire, alertes, plus gros utilisateurs |
| **Réseau** | Interfaces, Wi-Fi (réseaux, radios, changement de source), VLAN par prise, réseaux invités isolés, DHCP, DNS, routes statiques |
| **Politiques** | Règles de pare-feu par paire de zones, redirections de ports, zones, NAT, groupes d'adresses, VPN WireGuard avec codes QR |
| **Appareils** | Coupure d'Internet par appareil, horaires d'accès, adresses fixes, page de blocage |
| **Outils** | Terminal SSH dans le navigateur, ping, traceroute, résolution DNS |
| **Système** | Logiciels, services, tâches planifiées, clés SSH, voyants, sauvegarde, restauration, mise à jour d'OpenWrt |

**Recherche rapide :** `Ctrl+K`, puis un mot de tous les jours, comme « pub » ou « invité ». **Aide :** un « ? » explique les mots techniques là où ils apparaissent.

![Blocage des pubs](docs/images/adblock-fr.png)
![Contrôle parental](docs/images/parental-fr.png)
![Règles de pare-feu](docs/images/firewall-fr.png)
![VLAN et prises](docs/images/vlan-fr.png)

Cinq thèmes de couleur, dont un sombre et neutre appelé Nuit, avec une luminosité automatique, claire ou sombre, sur ordinateur et téléphone.

![Thèmes](docs/images/themes.png)

## Avant de commencer

1. **Vérifie que ton routeur est pris en charge** dans la [liste du matériel](https://openwrt.org/toh/start).
2. **Installe OpenWrt.** Suis la page de ton modèle, puis ces guides officiels (en anglais) :
   - [Première installation](https://openwrt.org/docs/guide-quick-start/factory_installation)
   - [Firmware Selector](https://firmware-selector.openwrt.org/), pour télécharger la bonne image
   - [Toutes les méthodes d'installation](https://openwrt.org/docs/guide-user/installation/generic.flashing)
   - [Mode de secours, remise à zéro et récupération](https://openwrt.org/docs/guide-user/troubleshooting/failsafe_and_factory_reset), à lire **avant** d'en avoir besoin
3. **Choisis un mot de passe root** et vérifie que LuCI s'ouvre sur `http://192.168.1.1`.
4. **Fais une sauvegarde** dans LuCI : System > Backup / Flash Firmware.

> Flasher un routeur peut le rendre inutilisable. Prends l'image de ton modèle exact et de sa version matérielle.

## Installer

Télécharge [`dist/maison-openwrt.sh`](dist/maison-openwrt.sh), puis depuis ton ordinateur (PowerShell sous Windows, macOS ou Linux) :

```sh
scp -O maison-openwrt.sh root@192.168.1.1:/tmp/
ssh -t root@192.168.1.1 "sh /tmp/maison-openwrt.sh"
```

Ouvre **http://192.168.1.1/maison/**.

| Compte | Droits |
|---|---|
| `maison` | Consultation seulement. Tu choisis son mot de passe à l'installation |
| `root` | Consultation et modification. Même mot de passe que LuCI et SSH |

L'installeur ne change ni le réseau, ni le Wi-Fi, ni le pare-feu, et garde LuCI. Il propose deux ajouts facultatifs : le VPN WireGuard et le terminal SSH.

**Mettre à jour :** avec `root`, ouvre **Système > À propos**, puis **Vérifier les mises à jour** (à partir de la version 1.2). Le routeur contacte GitHub seulement quand tu appuies sur ce bouton, et vérifie le fichier (SHA-256) avant de l'installer. Depuis une version plus ancienne, relance les deux mêmes commandes avec le nouveau fichier. **Désinstaller :** `sh /tmp/maison-openwrt.sh desinstaller`.

Après une mise à jour d'OpenWrt, relance l'installeur.

## Rejoindre la maison en VPN

Le VPN relie ton téléphone ou ton portable à la maison par un tunnel chiffré [WireGuard](https://www.wireguard.com). Tu retrouves ton NAS, tes caméras et la console elle-même, sans rien exposer d'autre sur Internet. Maison crée les clés, l'interface et la règle de pare-feu à ta place.

![VPN avec deux appareils](docs/images/vpn-fr.png)

**Il te faut**

- WireGuard sur le routeur. L'installeur le propose ; sinon, l'écran VPN affiche la commande à lancer.
- Une adresse publique, ou un nom de [DNS dynamique](https://openwrt.org/docs/guide-user/services/ddns/client) (guide en anglais) si elle change souvent.
- L'[application WireGuard](https://www.wireguard.com/install/) sur l'appareil à connecter.

**Les étapes**

1. Connecte-toi à Maison avec `root`, puis ouvre **VPN**.
2. Clique sur **Créer le VPN**, écris ton adresse publique ou ton nom de domaine, et garde le port UDP 51820.
3. Clique sur **Ajouter un appareil**, donne-lui un nom et choisis ce qui passe par le VPN :
   - **Tout Internet et la maison**, utile sur un Wi-Fi public ;
   - **Seulement la maison**, le reste garde sa connexion normale.
4. Dans l'application WireGuard, touche **+**, puis **Scanner un code QR**. Pour un ordinateur, copie plutôt la configuration en texte affichée sous le code.
5. Teste **depuis l'extérieur** : coupe le Wi-Fi du téléphone, active le tunnel, puis ouvre `http://192.168.1.1/maison/`. L'appareil passe à « Connecté » dans la liste.

<img src="docs/images/vpn-qr-fr.png" alt="Code QR à scanner avec WireGuard" width="360">

*Code de démonstration. Le tien contient une clé secrète et n'est affiché qu'une fois : ne le partage pas et ne le publie pas.*

**Si ça ne se connecte pas**

- **Ton routeur est derrière un autre routeur**, celui du fournisseur par exemple : redirige aussi le port UDP 51820 de cet autre routeur vers le tien. L'écran VPN t'indique les deux adresses.
- **Ton fournisseur partage une adresse publique entre plusieurs clients** (CGNAT) : une connexion entrante est impossible sans lui demander une adresse publique.
- **L'adresse a changé** : corrige-la avec **Changer l'adresse**. Les appareils déjà ajoutés gardent l'ancienne, modifie-la aussi dans leur application ou ajoute-les de nouveau.

Appareil perdu ou vendu ? Clique sur **Supprimer** à côté de son nom : son accès est retiré.

## Compatibilité

| Besoin | Détail |
|---|---|
| OpenWrt | 25.12 conseillé. 22.03 à 24.10 devraient marcher, non testé |
| LuCI | Obligatoire, Maison utilise ses modules |
| Stockage | Environ 300 Ko. Le terminal SSH ajoute 3 à 4 Mo |

| Appareil | OpenWrt | État |
|---|---|---|
| TP-Link Archer AX23 v1 | 25.12.7 | Utilisé au quotidien par l'auteur. Les VLAN, les réseaux invités et les écrans les plus récents restent à confirmer sur le terrain |
| Netgear R8000 | 25.12.7 | S'installe et s'affiche. Wi-Fi en WPA2 seulement (puce Broadcom), le reste est à confirmer |

Tu l'as essayée sur un autre routeur ? [Dis-le-nous](CONTRIBUTING.md), que ça marche ou non.

## Sécurité

- **Retour arrière automatique.** Si la page perd le contact après un changement, le routeur revient aux anciens réglages en 30 à 60 secondes.
- **Les réglages risqués sont refusés**, comme se bloquer soi-même ou tout accepter depuis Internet.
- **Compte en lecture seule** qui ne voit pas les secrets du Wi-Fi et du VPN.
- **HTTP simple par défaut**, comme LuCI. N'expose pas la console sur Internet : passe par le VPN.

Détails et signalement d'un problème : [SECURITY.md](SECURITY.md).

## Assembler depuis les sources

```sh
python3 build.py              # écrit dans dist/
python3 tests/test_console.py # routeur simulé, vrai navigateur
```

Python 3 suffit. Si [esbuild](https://esbuild.github.io/) est installé, la page est aussi réduite.

## Crédits

**Maison est créée et maintenue par Adnen Yakoubi, Kaya Lab** (impression 3D et formation), Québec, Canada.

Développée avec l'aide de [Claude](https://claude.com), l'assistant IA d'Anthropic.

YouTube [@Kaya_Lab_003](https://www.youtube.com/@Kaya_Lab_003) · Instagram [@kaya_lab003](https://www.instagram.com/kaya_lab003) · TikTok [@kaya.lab](https://www.tiktok.com/@kaya.lab)

Maison s'appuie sur le travail des communautés [OpenWrt](https://openwrt.org) et [LuCI](https://github.com/openwrt/luci). Ajouts facultatifs : [WireGuard](https://www.wireguard.com), [ttyd](https://github.com/tsl0922/ttyd) et OpenSSH. C'est un projet indépendant, ni affilié à eux, ni approuvé par eux.

## Licence

[MIT](LICENSE) © 2026 Adnen Yakoubi (Kaya Lab)
