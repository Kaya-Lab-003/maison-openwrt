/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Icons (drawn for Maison), device names and types, glossary.
 * FR: Icônes (dessinées pour Maison), noms et types d’appareils, lexique.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: One stroke path per icon, on a 24x24 grid. Original drawings, no icon library.
// FR : Un tracé par icône, sur une grille de 24x24. Dessins originaux, sans bibliothèque.
const TRAITS = {
  carte: "M10 3h4v4h-4zM4 17h4v4H4zM16 17h4v4h-4zM12 7v5M6 17v-5h12v5",
  appareils: "M3 5h12v9H3zM6 18h6M17 9h4v10h-4z",
  wifi: "M3 9.5a13 13 0 0 1 18 0M6.5 13a8 8 0 0 1 11 0M10 16.5a3 3 0 0 1 4 0M12 20v.01",
  invites: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3.5 2.5-5 6-5s6 1.5 6 5M18 7v6M15 10h6",
  horaires: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2",
  filtre: "M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  vpn: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2",
  trafic: "M3 20h18M6 20v-8M12 20V5M18 20v-5",
  diag: "M3 12h4l2.5-6 4 12 2.5-6h5",
  redir: "M4 4h9v16H4M9 12h12M17 8l4 4-4 4",
  chercher: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21",
  ecran: "M4 5h16v14H4zM4 9h16",
  internet: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18",
  routeur: "M3 13h18v6H3zM7 16v.01M10.5 16v.01M12 13V9M8.5 6.5a5 5 0 0 1 7 0",
  tel: "M8 3h8v18H8zM11 18h2",
  tablette: "M5 3h14v18H5zM11 18h2",
  portable: "M5 5h14v10H5zM2 19h20",
  pc: "M3 4h18v12H3zM9 20h6M12 16v4",
  tele: "M3 5h18v12H3zM8 21h8",
  imprimante: "M7 8V3h10v5M4 8h16v8h-3M7 16H4M7 13h10v8H7z",
  jeu: "M7 8h10a4 4 0 0 1 4 4v3a3 3 0 0 1-5.5 1.5h-7A3 3 0 0 1 3 15v-3a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M16 12.5v.01",
  son: "M7 3h10v18H7zM12 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 7v.01",
  camera: "M3 8h12v9H3zM15 11l6-3v9l-6-3",
  serveur: "M4 4h16v7H4zM4 13h16v7H4zM8 7.5v.01M8 16.5v.01",
  autre: "M5 5h14v14H5zM9 9h6v6H9z",
};
function ico(n) {
  const s = document.createElementNS(NS, "svg"),
    p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", "ico");
  s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", TRAITS[n] || TRAITS.autre);
  s.append(p);
  return s;
}
// EN: Device types, and the host name clues used to guess one. The user can always correct it.
// FR : Types d’appareils, et les indices dans leur nom pour en deviner un. L’utilisateur peut toujours corriger.
const GENRES = [
    ["tel", "Téléphone"],
    ["tablette", "Tablette"],
    ["portable", "Ordinateur portable"],
    ["pc", "Ordinateur"],
    ["tele", "Télé"],
    ["jeu", "Console de jeu"],
    ["son", "Enceinte"],
    ["camera", "Caméra"],
    ["imprimante", "Imprimante"],
    ["serveur", "Serveur ou NAS"],
    ["autre", "Autre"],
  ],
  INDICES = [
    ["imprimante", /print|imprim|epson|canon|brother|bambu|hp[0-9a-f]{6}/],
    ["camera", /cam(era)?\b|cam-|doorbell|sonnette/],
    ["jeu", /xbox|playstation|\bps[345]\b|nintendo|steam/],
    ["tele", /\btv|tv\b|tele(?!ph)|télé(?!ph)|chromecast|roku|bravia|shield/],
    ["son", /echo|alexa|sonos|homepod|google-home|speaker|enceinte/],
    ["tablette", /ipad|tablet|\btab-/],
    ["tel", /phone|galaxy|pixel|cell|téléphone|redmi|oneplus|android/],
    ["portable", /macbook|laptop|portable|thinkpad|notebook/],
    ["serveur", /\bnas\b|server|serveur|raspberry|openmediavault|debian/],
    ["pc", /\bpc\b|desktop|imac|bureau|windows/],
  ],
  deviner = (n) => (INDICES.find((z) => z[1].test(n.toLowerCase())) || ["autre"])[0];
// EN: The name and type chosen by the user, kept on the router in /etc/config/maison.
// FR : Le nom et le type choisis par l’utilisateur, gardés sur le routeur dans /etc/config/maison.
const fiche = (m) => m && (ma || []).find((z) => z[".type"] === "appareil" && mac(z.mac) === mac(m));
// EN: Every device we can see: DHCP leases, Wi-Fi clients, and fixed addresses spotted in the traffic.
// FR : Tous les appareils visibles : baux DHCP, clients Wi-Fi et adresses fixes repérées dans le trafic.
function parc(s) {
  const sf = {},
    v = {},
    L = [],
    deja = new Set();
  s.w.filter((w) => w.mode === "Master").forEach((w) => w.sta.forEach((y) => (sf[mac(y.mac)] = [w, y])));
  classer("src").forEach((x) => (v[x.k] = x));
  const mettre = (m, ip, hote) => {
    const f = fiche(m),
      w = sf[mac(m)],
      nom = (f && f.name) || hote || (m ? "Appareil sans nom" : ip);
    deja.add(m ? mac(m) : ip).add(ip);
    L.push({
      macaddr: m,
      ipaddr: ip,
      hostname: hote,
      nom,
      genre: (f && f.genre) || deviner(nom + " " + hote),
      w,
      lien: w ? "Wi-Fi " + bande(w[0].frequency) : v[ip] ? "Câble" : "Sans activité récente",
      trafic: v[ip],
    });
  };
  [...s.l].sort((a, b) => ipn(a.ipaddr) - ipn(b.ipaddr)).forEach((x) => mettre(x.macaddr, x.ipaddr, x.hostname || ""));
  Object.keys(sf).forEach((m) => deja.has(m) || mettre(m, "", ""));
  const R = s.n.filter((i) => i !== s.net && i.proto === "static").flatMap((i) => i["ipv4-address"] || []);
  Object.keys(v).forEach(
    (ip) =>
      !deja.has(ip) &&
      v4(ip) &&
      R.some((a) => memeRes(a.address, ip, a.mask) && a.address !== ip) &&
      mettre("", ip, ""),
  );
  return L;
}
// EN: Name and icon of a device. Nothing is sent to the device itself.
// FR : Nom et icône d’un appareil. Rien n’est envoyé à l’appareil lui-même.
function renommer(d) {
  const f = fiche(d.macaddr),
    n = txt((f && f.name) || d.hostname, { maxlength: 40, required: true, placeholder: "Télé du salon" }),
    g = choix(GENRES, d.genre),
    net = () =>
      n.value
        .replace(/[^\p{L}\p{N} ._-]/gu, "")
        .trim()
        .slice(0, 40),
    go = () => {
      const values = { name: net(), genre: g.value, mac: mac(d.macaddr) };
      return appliquer(
        "maison",
        [
          f
            ? ["set", { section: f[".name"], values }]
            : ["add", { type: "appareil", name: "app_" + nomBloc(d.macaddr).slice(5), values }],
        ],
        "Appareil renommé : " + values.name + ".",
      );
    };
  go.verifie = () => (net() ? "" : "Donne un nom à l’appareil.");
  panneau(
    "Nommer l’appareil",
    [
      champ("Nom", n),
      champ("Type", g),
      h("p", "doux", "Ce nom reste dans Maison. L’appareil et LuCI gardent le leur."),
    ],
    "Enregistrer",
    go,
  );
}
// EN: Side panel of one device, with its everyday actions.
// FR : Panneau latéral d’un appareil, avec ses actions courantes.
function voirAppareil(d) {
  const b = d.macaddr && bloc(d.macaddr),
    H = d.macaddr && (ma || []).find((z) => z[".type"] === "horaire" && mac(z.mac) === mac(d.macaddr)),
    B = (t, f, fort) =>
      h(
        "button",
        {
          class: "b" + (fort ? "" : " sec"),
          type: "button",
          disabled: !admin,
          title: admin ? "" : "Connecte-toi avec root pour modifier",
          on: () => {
            $("dlg").close();
            f();
          },
        },
        t,
      );
  $("dlg").replaceChildren(
    h(
      "form",
      { method: "dialog" },
      h("h2", { id: "dt", class: "avecico" }, ico(d.genre), d.nom),
      DL([
        ["Connexion", d.lien + (d.w ? ", " + qual(d.w[1].signal) : "")],
        ["Accès Internet", et(!b, b ? "En pause" : "Autorisé")],
        ["Adresse", d.ipaddr || "—"],
        ["Adresse MAC", d.macaddr ? mac(d.macaddr) : "Inconnue"],
        ["Connexions ouvertes", d.trafic ? d.trafic.n + " (" + oct(d.trafic.o) + ")" : "Aucune"],
        H && ["Horaire", H.start + " à " + H.stop],
      ]),
      d.macaddr
        ? h(
            "div",
            "pile",
            B(b ? "Rétablir Internet" : "Mettre Internet en pause", () => couper(d, d.nom, !!b), 1),
            B(H ? "Modifier l’horaire" : "Fixer un horaire", () => editerHoraire(H || null, d.macaddr)),
            B("Nom et type", () => renommer(d)),
            d.ipaddr ? B(bail(d.macaddr) ? "Adresse fixe" : "Fixer l’adresse", () => fixerAdresse(d)) : null,
          )
        : h("p", "doux", "Cet appareil a une adresse réglée à la main : son adresse MAC n’est pas connue ici."),
      h("div", "act", h("button", "b sec", "Fermer")),
    ),
  );
  $("dlg").showModal();
}
// EN: Glossary: a "?" appears next to these words in tables, cards and forms. Add a word here and it shows everywhere.
// FR : Lexique : un « ? » apparaît à côté de ces mots dans les tableaux, les fiches et les formulaires. Un mot ajouté ici s’affiche partout.
const LEXIQUE = {
  Zone: "Un groupe de réseaux qui partagent les mêmes règles. « lan » est ta maison, « wan » est Internet.",
  NAT: "Tous tes appareils sortent sur Internet avec une seule adresse, celle du routeur.",
  Métrique: "Quand deux routes mènent au même endroit, la plus petite valeur gagne.",
  Passerelle: "L’équipement suivant sur le chemin vers Internet, souvent la box de ton fournisseur.",
  "Adresse MAC": "L’identifiant de la carte réseau de l’appareil. Certains téléphones en changent pour la vie privée.",
  "Accès Internet": "Coupé, l’appareil garde l’accès au réseau de la maison, mais plus à Internet.",
  "Port externe": "Le numéro frappé depuis Internet. Le routeur l’envoie vers l’appareil choisi.",
  "Port interne": "Le numéro où le service écoute vraiment sur ton appareil.",
  "Serveurs DNS": "Ils traduisent un nom de site en adresse. Un serveur filtrant peut bloquer les pubs.",
  "Bloquer les réponses DNS suspectes": "Empêche un site web de se faire passer pour un appareil de ta maison.",
  Canal: "La fréquence utilisée. Si beaucoup de voisins sont sur le même, change-le.",
  "Largeur de canal": "Comme le nombre de voies d’une route : plus large va plus vite, mais gêne davantage.",
  "Isoler les appareils entre eux": "Les appareils de ce Wi-Fi ont Internet, mais ne se voient pas entre eux.",
  Sécurité: "WPA3 est le plus récent. WPA2 reste correct avec un mot de passe long.",
  Signal: "Plus le nombre est proche de zéro, mieux c’est : -50 dBm est excellent, -80 dBm est faible.",
  "Charge (1 min)": "Le travail du processeur. Au-dessus du nombre de cœurs, le routeur peine.",
  "Connexions ouvertes": "Le nombre d’échanges en cours. Une seule page web peut en ouvrir plusieurs dizaines.",
};
// EN: The "?" is drawn in CSS, so it never mixes with the label text. In a dialog the bubble must live inside it to stay on top.
// FR : Le « ? » est dessiné en CSS, il ne se mêle donc pas au texte. Dans un panneau, la bulle doit y être placée pour rester au-dessus.
function aide(t) {
  return Object.hasOwn(LEXIQUE, t)
    ? h("button", {
        class: "aide",
        type: "button",
        "aria-label": "Aide : " + t,
        on: (e) => {
          e.preventDefault();
          e.stopPropagation();
          const v = $("bulleaide"),
            c = e.currentTarget,
            r = c.getBoundingClientRect();
          if (v && v.dataset.de === t) return v.remove();
          if (v) v.remove();
          const n = h("div", { id: "bulleaide", role: "status", "data-de": t }, h("b", "", t), LEXIQUE[t]);
          (c.closest("dialog") || document.body).append(n);
          n.style.left = Math.max(8, Math.min(r.left, innerWidth - n.offsetWidth - 8)) + "px";
          n.style.top =
            (r.bottom + n.offsetHeight + 12 > innerHeight ? r.top - n.offsetHeight - 6 : r.bottom + 6) + "px";
        },
      })
    : null;
}
const finAide = () => $("bulleaide") && $("bulleaide").remove();
document.addEventListener("click", finAide);
document.addEventListener("scroll", finAide, true);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("bulleaide")) {
    e.preventDefault();
    finAide();
  }
});
