/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Zones, NAT rules and address groups.
 * FR: Zones, règles NAT et groupes d’adresses.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const POL = [
    ["ACCEPT", "Accepter"],
    ["REJECT", "Refuser"],
    ["DROP", "Ignorer"],
  ],
  nomPol = (v) => (POL.find((p) => p[0] === v) || [, v || "—"])[1],
  versDe = (n) =>
    (fw || [])
      .filter((z) => z[".type"] === "forwarding" && z.src === n && z.enabled !== "0")
      .map((z) => z.dest);
function vueZones() {
  const Z = (fw || []).filter((z) => z[".type"] === "zone");
  return [
    gerer({
      lignes: Z,
      config: "firewall",
      nom: (x) => x.name,
      editer: editerZone,
      garde: (x) => ["lan", "wan"].includes(x.name) || creeIci(x.name) || liste(x.network).length,
      cols: [
        ["Zone", (x) => x.name],
        ["Réseaux", (x) => liste(x.network).join(", ") || "Aucun"],
        ["Vers le routeur", (x) => nomPol(x.input)],
        ["Entre ses réseaux", (x) => nomPol(x.forward)],
        ["Peut aller vers", (x) => versDe(x.name).join(", ") || "Nulle part"],
        ["NAT", (x) => ouiNon(x.masq, "0")],
      ],
      vide: "Aucune zone.",
    }),
    h(
      "p",
      "doux",
      "Une zone regroupe des réseaux qui ont les mêmes droits. Retire ses réseaux avant de la supprimer.",
    ),
  ];
}
function editerZone(x) {
  const n = x && x.name,
    av = x ? versDe(n) : [];
  formulaire({
    titre: x ? "Zone « " + n + " »" : "Nouvelle zone",
    config: "firewall",
    type: "zone",
    prefixe: "zone_",
    x: x && { ...x, _v: av },
    champs: [
      ...(x
        ? []
        : [
            {
              k: "name",
              t: "Nom",
              req: 1,
              v: (v) => nomSimple(v) || (ZN().includes(v) ? "Ce nom est déjà pris." : ""),
            },
          ]),
      {
        k: "network",
        t: "Réseaux",
        g: "cases",
        o: () => S.n.map((i) => i.interface).filter((i) => i !== "loopback"),
      },
      { k: "input", t: "Accès au routeur", g: "choix", o: POL, d: "REJECT" },
      { k: "forward", t: "Entre les réseaux de la zone", g: "choix", o: POL, d: "REJECT" },
      { k: "_v", t: "Peut aller vers", g: "cases", o: () => ZN().filter((z) => z !== n) },
      { k: "masq", t: "NAT (masquer les adresses en sortie)", g: "oui" },
    ],
    verifie: (v) =>
      n === "lan" && (v.input !== "ACCEPT" || !v.network.includes("lan"))
        ? "Refusé ici : tu perdrais l’accès au routeur."
        : n === "wan" && v.input === "ACCEPT"
          ? "Refusé ici : le routeur serait ouvert à Internet."
          : n !== "lan" && v.network.includes("lan")
            ? "Le réseau lan doit rester dans la zone lan."
            : "",
    agir: (R, v) => {
      const { _v: vers = [], ...val } = R,
        nom = n || val.name,
        A = [];
      if (x) {
        const ot = ["network"].filter((k) => k in x && !(k in val));
        if (ot.length) A.push(["delete", { section: x[".name"], options: ot }]);
        A.push(["set", { section: x[".name"], values: val }]);
      } else A.push(["add", { type: "zone", name: "zone_" + nom, values: { output: "ACCEPT", ...val } }]);
      liste(val.network).forEach((r) =>
        (fw || [])
          .filter((z) => z[".type"] === "zone" && z !== x && z.name !== n && liste(z.network).includes(r))
          .forEach((z) => {
            const reste = liste(z.network).filter((q) => !liste(val.network).includes(q));
            A.push(
              reste.length
                ? ["set", { section: z[".name"], values: { network: reste } }]
                : ["delete", { section: z[".name"], options: ["network"] }],
            );
          }),
      );
      (fw || [])
        .filter(
          (z) => z[".type"] === "forwarding" && z.src === nom && z.enabled !== "0" && !vers.includes(z.dest),
        )
        .forEach((z) => A.push(["delete", { section: z[".name"] }]));
      vers
        .filter((d) => !av.includes(d))
        .forEach((d) =>
          A.push(["add", { type: "forwarding", name: alea("passage_"), values: { src: nom, dest: d } }]),
        );
      return appliquer("firewall", A, "Zone « " + nom + " » enregistrée.");
    },
  });
}
const vueNat = () => [
  gerer({
    lignes: (fw || []).filter((z) => z[".type"] === "nat"),
    config: "firewall",
    nom: (x) => x.name || "règle NAT",
    editer: editerNat,
    vide: "Aucune règle. Le NAT habituel est déjà actif sur la zone wan.",
    cols: [
      ["Nom", (x) => x.name || "Sans nom"],
      ["Zone de sortie", (x) => x.src || "Toutes"],
      ["Source", (x) => mono(liste(x.src_ip).join(", ") || "Toutes")],
      ["Destination", (x) => mono(liste(x.dest_ip).join(", ") || "Toutes")],
      [
        "Action",
        (x) =>
          ({ MASQUERADE: "Masquer", SNAT: "Remplacer par " + x.snat_ip, ACCEPT: "Ne pas traduire" })[
            x.target
          ] || x.target,
      ],
    ],
  }),
];
const editerNat = (x) =>
  formulaire({
    titre: x ? "Règle NAT" : "Nouvelle règle NAT",
    config: "firewall",
    type: "nat",
    prefixe: "nat_",
    x,
    champs: [
      {
        k: "name",
        t: "Nom",
        req: 1,
        v: (v) => (propre(v) === v ? "" : "Évite les accents et la ponctuation."),
      },
      { k: "src", t: "Zone de sortie", g: "choix", o: () => ZN().map((z) => [z, z]), d: "wan" },
      { k: "src_ip", t: "Adresse source", v: ipm },
      { k: "dest_ip", t: "Adresse de destination", v: ipm },
      {
        k: "target",
        t: "Action",
        g: "choix",
        o: [
          ["MASQUERADE", "Masquer avec l’adresse de sortie"],
          ["SNAT", "Remplacer par une adresse"],
          ["ACCEPT", "Ne pas traduire"],
        ],
        d: "MASQUERADE",
      },
      { k: "snat_ip", t: "Nouvelle adresse", req: 1, si: (v) => v.target === "SNAT", v: ip4 },
    ],
    plus: () => (x ? {} : { proto: ["all"] }),
    fait: "Règle NAT enregistrée.",
  });
const vueGroupes = () => [
  gerer({
    lignes: (fw || []).filter((z) => z[".type"] === "ipset"),
    config: "firewall",
    nom: (x) => x.name,
    editer: editerGroupe,
    garde: (x) => (fw || []).some((z) => String(z.ipset || "").split(" ")[0] === x.name),
    vide: "Aucun groupe. Un groupe rassemble des adresses à bloquer ou à autoriser d’un coup.",
    cols: [
      ["Nom", (x) => x.name],
      ["Contenu", (x) => liste(x.entry).length + " adresse" + (liste(x.entry).length > 1 ? "s" : "")],
      [
        "Règle",
        (x) => {
          const r = (fw || []).find((z) => String(z.ipset || "").split(" ")[0] === x.name);
          return r
            ? r.name
            : h(
                "td",
                "",
                bt("Bloquer ces adresses", "g" + x[".name"], () =>
                  appliquer(
                    "firewall",
                    [
                      [
                        "add",
                        {
                          type: "rule",
                          name: alea("regle_"),
                          values: {
                            name: (langue === "fr" ? "Bloc groupe " : "Block group ") + x.name,
                            src: "lan",
                            dest: "wan",
                            proto: ["all"],
                            ipset: x.name + " dest",
                            target: "REJECT",
                            enabled: "1",
                          },
                        },
                      ],
                    ],
                    "Ces adresses sont bloquées pour lan.",
                  ),
                ),
              );
        },
      ],
    ],
  }),
  h("p", "doux", "Pour supprimer un groupe utilisé, supprime d’abord sa règle dans Règles de pare-feu."),
];
const editerGroupe = (x) =>
  formulaire({
    titre: x ? "Groupe « " + x.name + " »" : "Nouveau groupe d’adresses",
    config: "firewall",
    type: "ipset",
    prefixe: "groupe_",
    x,
    champs: [
      ...(x
        ? []
        : [
            {
              k: "name",
              t: "Nom",
              req: 1,
              v: (v) =>
                nomSimple(v) ||
                ((fw || []).some((z) => z[".type"] === "ipset" && z.name === v)
                  ? "Ce nom est déjà pris."
                  : ""),
            },
          ]),
      { k: "entry", t: "Adresses", g: "liste", req: 1, p: "203.0.113.0/24, 198.51.100.7", v: ipm },
    ],
    plus: () => (x ? {} : { family: "ipv4", match: ["dest_net"] }),
    fait: "Groupe enregistré.",
  });
