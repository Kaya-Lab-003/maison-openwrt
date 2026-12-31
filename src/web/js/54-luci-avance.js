/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: OpenWrt’s original LuCI pages, grouped apart.
 * FR: Pages LuCI d’origine, regroupées à part.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const TR = {
    Overview: "Vue d’ensemble",
    Routing: "Routage",
    Firewall: "Pare-feu",
    "System Log": "Journal système",
    "Kernel Log": "Journal du noyau",
    Processes: "Processus",
    "Channel Analysis": "Analyse des canaux",
    "Realtime Graphs": "Graphiques",
    Load: "Charge",
    Bandwidth: "Débit",
    Wireless: "Wi-Fi",
    Connections: "Connexions",
    System: "Système",
    Administration: "Administration",
    "Router Password": "Mot de passe",
    "SSH Access": "Accès SSH",
    "SSH-Keys": "Clés SSH",
    "HTTP(S) Access": "Accès HTTP(S)",
    "Repo Public Keys": "Clés des dépôts",
    Software: "Logiciels",
    Startup: "Démarrage",
    "Scheduled Tasks": "Tâches planifiées",
    "LED Configuration": "Voyants",
    "Backup / Flash Firmware": "Sauvegarde et mise à jour",
    Reboot: "Redémarrage",
    "Attended Sysupgrade": "Mise à jour assistée",
    Configuration: "Configuration",
    Network: "Réseau",
    Interfaces: "Interfaces",
    Diagnostics: "Diagnostic",
    "General Settings": "Zones",
    "Port Forwards": "Redirections",
    "Traffic Rules": "Règles de trafic",
    "NAT Rules": "Règles NAT",
    "IP Sets": "Groupes d’adresses",
    Status: "État",
    Services: "Services",
    Statistics: "Statistiques",
    "Mount Points": "Points de montage",
  },
  tl = (t) => (langue === "fr" && TR[t]) || t;
function lireMenu(j) {
  const C = [],
    tri = (n) =>
      Object.entries((n || {}).children || {})
        .filter(([, v]) => v.title && v.satisfied !== false)
        .sort((a, b) => (a[1].order || 1e3) - (b[1].order || 1e3));
  for (const [k, v] of tri(j && j.children && j.children.admin ? j.children.admin : null)) {
    if (k === "status") continue;
    const L = [];
    (function p(n, c, av) {
      for (const [q, z] of tri(n)) {
        const t = av ? av + " : " + tl(z.title) : tl(z.title),
          a = (z.action || {}).type;
        if (!["alias", "firstchild", "function", "rewrite"].includes(a) && a) L.push([c + "/" + q, t]);
        p(z, c + "/" + q, t);
      }
    })(v, "admin/" + k, "");
    if (L.length) C.push([tl(v.title), L]);
  }
  return C;
}
async function chargerMenu() {
  if (!admin || demo) return;
  try {
    const x = await fetch("/cgi-bin/luci/admin/menu", { cache: "no-store" });
    luciMenu = x.ok ? lireMenu(await x.json()) : null;
  } catch (e) {
    luciMenu = null;
  }
  menu();
}
// Le lien LuCI en haut de page s'ouvre sans redemander le mot de passe, qui est ensuite oublié.
async function ouvrirLuci(u, p) {
  try {
    await fetch("/cgi-bin/luci/", {
      method: "POST",
      body: new URLSearchParams({ luci_username: u, luci_password: p }),
      cache: "no-store",
    });
  } catch (e) {}
}
const habillage = (c) => {
  const g = (n) => c.getPropertyValue(n).trim();
  return (
    ":root,:root[data-darkmode]{--primary-color-high:" +
    g("--act") +
    ";--primary-color-medium:" +
    g("--act") +
    ";--primary-color-low:" +
    g("--act") +
    ";--font-sans:'Segoe UI',system-ui,sans-serif}h2,h3,legend{font-family:Bahnschrift,'DIN Alternate','Segoe UI',sans-serif!important}"
  );
};
function vueLuci(p) {
  const f = h("iframe", { src: "/cgi-bin/luci/" + p, title: "LuCI" });
  f.onload = () => {
    try {
      const d = f.contentDocument,
        sombre = RACINE.hasAttribute("data-sombre"),
        c = getComputedStyle(document.documentElement),
        st = d.createElement("style");
      st.textContent =
        "" +
        habillage(c) +
        "header .brand,#topmenu,footer{display:none!important}header{min-height:0!important;padding:.3rem 1rem!important;background:" +
        c.getPropertyValue("--barre") +
        "!important}header:not(:has(#indicators>*)){display:none!important}#maincontent{width:auto!important;max-width:none!important;padding:1rem!important}body{padding-top:0!important}";
      d.head.append(st);
      d.documentElement.setAttribute("data-darkmode", String(sombre));
    } catch (e) {}
  };
  return f;
}
const vue = (k) =>
  k.startsWith("luci/")
    ? [
        "LuCI avancé",
        ((luciMenu || []).flatMap((z) => z[1]).find((z) => z[0] === k.slice(5)) || [0, "LuCI"])[1],
        () => vueLuci(k.slice(5)),
        0,
        null,
        1,
      ]
    : V[k];
