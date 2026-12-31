# Security / Sécurité

## English

**Report a vulnerability privately**, through the repository's **Security** tab ("Report a vulnerability"). Please do not open a public issue for it.

How Maison protects the router:

- It uses OpenWrt's own sessions and access rules (`rpcd`). The page has no rights of its own.
- The `maison` account is limited to the read calls listed in [`src/router/acl.json`](src/router/acl.json).
- Text from the network, such as device names, is always inserted as text, never as HTML.
- Passwords and private keys are never stored in the browser. VPN client keys are shown once.
- Self-update runs only when an administrator asks for it, over HTTPS from this repository. The SHA-256 check catches damaged files; trust rests on this GitHub account, as files are not signed yet.
- The SSH terminal runs only on demand, on a random single-use address, and closes when you leave.

Known limits:

- Traffic is plain HTTP unless you set up HTTPS in OpenWrt. Use the VPN from outside.
- Per-device blocks and schedules rely on MAC addresses, which a user can change.
- The block page cannot appear on HTTPS sites. No router can do that without faking certificates.

## Français

**Signale une faille en privé**, par l'onglet **Security** du dépôt (« Report a vulnerability »). N'ouvre pas de ticket public pour ça.

Comment Maison protège le routeur :

- Elle utilise les sessions et les droits d'OpenWrt (`rpcd`). La page n'a aucun droit propre.
- Le compte `maison` est limité aux lectures listées dans [`src/router/acl.json`](src/router/acl.json).
- Les textes venus du réseau, comme les noms d'appareils, sont toujours insérés comme du texte, jamais comme du HTML.
- Les mots de passe et les clés privées ne sont jamais gardés dans le navigateur. Les clés des appareils VPN ne s'affichent qu'une fois.
- La mise à jour ne se lance que si un administrateur la demande, en HTTPS depuis ce dépôt. Le contrôle SHA-256 repère un fichier abîmé ; la confiance repose sur ce compte GitHub, car les fichiers ne sont pas encore signés.
- Le terminal SSH ne tourne qu'à la demande, sur une adresse aléatoire à usage unique, et se ferme quand tu pars.

Limites connues :

- Les échanges passent en HTTP simple, sauf si tu configures HTTPS dans OpenWrt. De l'extérieur, passe par le VPN.
- Les coupures et les horaires reposent sur l'adresse MAC, qu'un utilisateur peut changer.
- La page de blocage ne peut pas s'afficher sur un site HTTPS. Aucun routeur ne le peut sans fausser les certificats.
