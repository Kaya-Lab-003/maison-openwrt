/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: DHCP, DNS and static routes.
 * FR: DHCP, DNS et routes statiques.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
function vueDns() {
  const c = charge("dhcp");
  if (c) return c;
  const d = de("dhcp", "dnsmasq")[0] || {},
    H = de("dhcp", "host"),
    N = de("dhcp", "domain");
  return [
    partie(
      "Serveur DNS",
      bt("Modifier", "dn", () =>
        formulaire({
          titre: "Serveur DNS",
          config: "dhcp",
          x: d,
          champs: [
            {
              k: "server",
              t: "Serveurs DNS",
              g: "liste",
              p: "1.1.1.1, 9.9.9.9",
              a: "Vide : ceux de ta source Internet.",
              v: (v) =>
                v4(v) ||
                /^\/[a-z0-9.-]+\/(\d{1,3}(\.\d{1,3}){3})?$/i.test(v) ||
                (/^[0-9a-f:]+$/i.test(v) && v.includes(":"))
                  ? ""
                  : "Serveur invalide. Exemples : 1.1.1.1 ou /bureau.local/10.0.0.1",
            },
            { k: "noresolv", t: "Utiliser seulement ces serveurs", g: "oui" },
            { k: "domain", t: "Domaine local", d: "lan", v: hote },
            {
              k: "rebind_protection",
              t: "Bloquer les réponses DNS suspectes",
              g: "oui",
              vrai: 1,
              a: "Protège contre le DNS rebinding.",
            },
            {
              k: "filter_aaaa",
              t: "Masquer les adresses IPv6",
              g: "oui",
              a: "Utile si ta connexion n’a pas d’IPv6.",
            },
            { k: "logqueries", t: "Noter les requêtes dans le journal", g: "oui" },
          ],
          verifie: (v) =>
            v.noresolv === "1" && !v.server.some((q) => q[0] !== "/")
              ? "Ajoute au moins un serveur, sinon plus aucun site ne s’ouvrira."
              : "",
          fait: "Serveur DNS réglé.",
        }),
      ),
      h(
        "div",
        "w",
        h(
          "div",
          "",
          DL([
            ["Serveurs", liste(d.server).join(", ") || "Ceux de la source Internet"],
            ["Domaine local", d.domain || "lan"],
            ["Protection contre le rebinding", ouiNon(d.rebind_protection, "1")],
            ["IPv6 masqué", ouiNon(d.filter_aaaa, "0")],
            ["Requêtes dans le journal", ouiNon(d.logqueries, "0")],
          ]),
        ),
      ),
    ),
    partie(
      "Adresses fixes",
      bt("Ajouter", "ah", () => editerHote()),
      gerer({
        lignes: H,
        config: "dhcp",
        nom: (x) => x.name || x.ip,
        editer: editerHote,
        vide: "Aucune adresse fixe. Tu peux aussi en créer depuis Appareils.",
        cols: [
          ["Nom", (x) => x.name || "Sans nom"],
          ["Adresse", (x) => mono(x.ip || "—")],
          ["Adresse MAC", (x) => mono(liste(x.mac).join(", "))],
        ],
      }),
    ),
    partie(
      "Noms locaux",
      bt("Ajouter", "an", () => editerNom()),
      gerer({
        lignes: N,
        config: "dhcp",
        nom: (x) => x.name,
        editer: editerNom,
        vide: "Aucun nom. Exemple : nas.lan vers 192.168.1.20.",
        cols: [
          ["Nom", (x) => x.name],
          ["Adresse", (x) => mono(x.ip)],
        ],
      }),
    ),
  ];
}
const macOk = (v) =>
    /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(v) ? "" : "Adresse MAC invalide. Exemple : AA:BB:CC:00:11:22",
  editerHote = (x) =>
    formulaire({
      titre: x ? "Adresse fixe" : "Nouvelle adresse fixe",
      config: "dhcp",
      type: "host",
      prefixe: "hote_",
      x,
      champs: [
        {
          k: "name",
          t: "Nom",
          v: (v) =>
            /^[a-z0-9-]+$/i.test(v) ? "" : "Utilise des lettres sans accent, des chiffres et des tirets.",
        },
        { k: "mac", t: "Adresse MAC", g: "liste", req: 1, v: macOk },
        {
          k: "ip",
          t: "Adresse",
          req: 1,
          v: (v) =>
            ip4(v) ||
            (de("dhcp", "host").some((z) => z !== x && z.ip === v) ? "Cette adresse est déjà réservée." : ""),
        },
      ],
      fait: "Adresse fixe enregistrée.",
    }),
  editerNom = (x) =>
    formulaire({
      titre: x ? "Nom local" : "Nouveau nom local",
      config: "dhcp",
      type: "domain",
      prefixe: "nom_",
      x,
      champs: [
        { k: "name", t: "Nom", req: 1, p: "nas.lan", v: hote },
        { k: "ip", t: "Adresse", req: 1, v: ip4 },
      ],
      fait: "Nom local enregistré.",
    });
const editerRoute = (x) =>
  formulaire({
    titre: x ? "Route statique" : "Nouvelle route",
    config: "network",
    type: "route",
    prefixe: "route_",
    x,
    champs: [
      {
        k: "target",
        t: "Destination",
        req: 1,
        p: "10.20.0.0/24",
        v: (v) => ipm(v) || (/\/0$/.test(v) ? "La route par défaut vient de ta source Internet." : ""),
      },
      {
        k: "interface",
        t: "Interface",
        g: "choix",
        o: () => S.n.map((i) => [i.interface, i.interface]),
        d: "lan",
      },
      { k: "gateway", t: "Passerelle", p: "192.168.1.254", v: ip4 },
      { k: "metric", t: "Métrique", g: "num", v: (v) => (/^\d{1,6}$/.test(v) ? "" : "Métrique invalide.") },
    ],
    fait: "Route enregistrée.",
  });
