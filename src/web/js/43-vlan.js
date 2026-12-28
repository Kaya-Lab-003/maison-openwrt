/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: VLANs per port, like a managed switch.
 * FR: VLAN par prise, comme un commutateur administrable.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const PONT = () => {
  const l = conf("network").find((z) => z[".name"] === "lan" && z[".type"] === "interface"),
    b = l && String(l.device || "").replace(/\.\d+$/, ""),
    d = conf("network").find((z) => z[".type"] === "device" && z.name === b && z.type === "bridge");
  return d ? { l, b, d, ports: liste(d.ports), lanVid: +(/\.(\d+)$/.exec(l.device) || [0, 0])[1] } : null;
};
const BV = () => {
  const p = PONT();
  return p
    ? conf("network")
        .filter((z) => z[".type"] === "bridge-vlan" && z.device === p.b)
        .sort((a, b) => a.vlan - b.vlan)
    : [];
};
const lirePort = (v, q) => {
  const e = liste(v.ports).find((x) => x.split(":")[0] === q);
  if (!e) return null;
  return /t/.test(e.split(":")[1] || "") ? "t" : "u";
};
const reseauVlan = (vid) => {
    const p = PONT();
    return conf("network").find((z) => z[".type"] === "interface" && z.device === p.b + "." + vid);
  },
  nomVlan = (vid) => (reseauVlan(vid) || {})[".name"] || "sans réseau",
  etatPort = (q) => ({
    u: (BV().find((v) => lirePort(v, q) === "u") || {}).vlan || "",
    t: BV()
      .filter((v) => lirePort(v, q) === "t")
      .map((v) => v.vlan),
  });
const appliquerVlan = (A, m) => appliquer("network", A, m, null, 60);
function vueVlan(s) {
  const c = charge("network");
  if (c) return c;
  const p = PONT();
  if (!p)
    return h(
      "p",
      "",
      "Le réseau lan de ce routeur n’utilise pas de pont : règle les VLAN dans LuCI avancé, Réseau, Interfaces.",
    );
  const lien = (q) => {
    const l = (s.d[q] || {}).link || {};
    return et(
      l.carrier ? true : null,
      l.carrier ? (l.speed > 0 ? l.speed + " Mbit/s" : "Branchée") : "Libre",
    );
  };
  if (!BV().length)
    return [
      h(
        "div",
        "bloc",
        h("h2", "", "Tes prises sont toutes dans le même réseau"),
        h(
          "p",
          "",
          "Les VLAN permettent de les séparer : une prise pour des invités, une autre vers un switch qui transporte plusieurs réseaux.",
        ),
        h(
          "p",
          "",
          "L’activation ne change rien au départ : tout reste dans le VLAN 1, celui de ton réseau lan. Les prises et le Wi-Fi coupent quelques secondes.",
        ),
        bt("Activer les VLAN", "va", activerVlan, 1),
      ),
      T(
        ["Prise", "État"],
        p.ports.map((q) => tr("", q.toUpperCase(), lien(q))),
        "Aucune prise.",
      ),
    ];
  return [
    partie(
      "VLAN",
      null,
      T(
        ["VLAN", "Réseau", "Adresse du routeur", "Prises directes", "Prises étiquetées", ""],
        BV().map((v) => {
          const n = (reseauVlan(v.vlan) || {})[".name"],
            i = s.n.find((z) => z.interface === n),
            a = s.ip(i),
            L = (t) =>
              p.ports
                .filter((q) => lirePort(v, q) === t)
                .map((q) => q.toUpperCase())
                .join(", ") || "—";
          return tr(
            "",
            mono(v.vlan),
            n || "Transport seulement",
            mono(a ? a.address + "/" + a.mask : "—"),
            L("u"),
            L("t"),
            +v.vlan === p.lanVid
              ? "Réseau principal"
              : bt("Supprimer", "sv" + v.vlan, () => supprimerVlan(v)),
          );
        }),
        "Aucun VLAN.",
      ),
    ),
    partie(
      "Prises",
      null,
      T(
        ["Prise", "État", "VLAN direct (accès)", "VLAN étiquetés (trunk)", ""],
        p.ports.map((q) => {
          const e = etatPort(q);
          return tr(
            "",
            q.toUpperCase(),
            lien(q),
            e.u ? e.u + " (" + nomVlan(e.u) + ")" : "Aucun",
            e.t.map((v) => v + " (" + nomVlan(v) + ")").join(", ") || "—",
            bt("Modifier", "pv" + q, () => editerPort(q)),
          );
        }),
        "Aucune prise.",
      ),
    ),
    h("p", "doux", "Pour mettre un Wi-Fi dans un VLAN, choisis son réseau dans l’écran Wi-Fi."),
    BV().length === 1 ? h("p", "", bt("Désactiver les VLAN", "vd", desactiverVlan)) : null,
  ].filter(Boolean);
}
function activerVlan() {
  const p = PONT();
  panneau(
    "Activer les VLAN ?",
    [
      h(
        "p",
        "",
        "Toutes les prises passent dans le VLAN 1, sans étiquette. Rien ne change pour les appareils branchés.",
      ),
      h(
        "p",
        "doux",
        "Le réseau coupe quelques secondes. Si la page ne retrouve pas le routeur, il revient à l’ancien réglage en une minute : attends sans rien débrancher.",
      ),
    ],
    "Activer les VLAN",
    () =>
      appliquerVlan(
        [
          [
            "add",
            {
              type: "bridge-vlan",
              name: "vlan_lan",
              values: { device: p.b, vlan: "1", ports: p.ports.map((q) => q + ":u*") },
            },
          ],
          ["set", { section: "lan", values: { device: p.b + ".1" } }],
        ],
        "VLAN activés.",
      ),
  );
}
function desactiverVlan() {
  const p = PONT();
  panneau(
    "Désactiver les VLAN ?",
    [h("p", "", "Toutes les prises reviennent dans un seul réseau. Le réseau coupe quelques secondes.")],
    "Désactiver",
    () =>
      appliquerVlan(
        [
          ...BV().map((v) => ["delete", { section: v[".name"] }]),
          ["set", { section: "lan", values: { device: p.b } }],
        ],
        "VLAN désactivés.",
      ),
    true,
  );
}
// Réécrit la liste des prises de chaque VLAN pour qu'une prise n'ait jamais deux VLAN directs.
function placerPort(q, u, t, base) {
  const L = base || BV().map((v) => ({ s: v[".name"], vid: v.vlan, a: liste(v.ports) }));
  L.forEach((v) => {
    const r = v.a.filter((x) => x.split(":")[0] !== q);
    if (v.vid === u) r.push(q + ":u*");
    else if (t.includes(v.vid)) r.push(q + ":t");
    v.a = r;
  });
  return L;
}
const ecrirePorts = (L) =>
  L.flatMap((v) => {
    const av = liste((BV().find((z) => z[".name"] === v.s) || {}).ports);
    return av.join() === v.a.join()
      ? []
      : [
          v.a.length
            ? ["set", { section: v.s, values: { ports: v.a } }]
            : ["delete", { section: v.s, options: ["ports"] }],
        ];
  });
function editerPort(q) {
  const e = etatPort(q),
    p = PONT(),
    V = BV().map((v) => String(v.vlan)),
    autres = p.ports.filter((z) => z !== q);
  formulaire({
    titre: "Prise " + q.toUpperCase(),
    x: { u: e.u, t: e.t },
    champs: [
      {
        k: "u",
        t: "VLAN direct (accès)",
        g: "choix",
        o: () => [...V.map((v) => [v, v + " (" + nomVlan(v) + ")"]), ["", "Aucun, trunk seulement"]],
        a: "Pour un appareil ordinaire : PC, imprimante, caméra.",
      },
      {
        k: "t",
        t: "VLAN étiquetés (trunk)",
        g: "cases",
        o: () => V,
        a: "Pour un switch ou une borne qui comprend les VLAN.",
      },
    ],
    note: "Si tu es branché sur cette prise et que la page perd le contact, le routeur revient à l’ancien réglage en une minute.",
    verifie: (v) =>
      v.u && v.t.includes(v.u)
        ? "Le VLAN " + v.u + " ne peut pas être à la fois direct et étiqueté."
        : !v.u && !v.t.length
          ? "Choisis au moins un VLAN, sinon la prise ne servira à rien."
          : "",
    agir: (_, v) => {
      const A = ecrirePorts(placerPort(q, v.u, v.t));
      if (!A.length) return dire("Aucun changement à enregistrer.");
      const garde = placerPort(q, v.u, v.t).find((z) => +z.vid === p.lanVid),
        go = () => appliquerVlan(A, "Prise " + q.toUpperCase() + " réglée.");
      if (garde && !garde.a.some((x) => /:u/.test(x)))
        return panneau(
          "Plus aucune prise directe dans ton réseau ?",
          [
            h(
              "p",
              "",
              "Tu ne pourras plus joindre le routeur en branchant simplement un PC, seulement par le Wi-Fi ou un switch réglé pour les VLAN.",
            ),
            h(
              "p",
              "doux",
              "Prises concernées : " + [q, ...autres].map((z) => z.toUpperCase()).join(", ") + ".",
            ),
          ],
          "Continuer quand même",
          go,
          true,
        );
      return go();
    },
  });
}
function nouveauVlan() {
  const p = PONT(),
    pris = BV().map((v) => +v.vlan);
  let k = 10;
  while (pris.includes(k)) k += 10;
  formulaire({
    titre: "Nouveau VLAN",
    bouton: "Créer le VLAN",
    champs: [
      {
        k: "vid",
        t: "Numéro",
        g: "num",
        d: String(k),
        req: 1,
        v: (v) =>
          !/^\d+$/.test(v) || +v < 2 || +v > 4094
            ? "Le numéro doit être entre 2 et 4094."
            : pris.includes(+v)
              ? "Ce VLAN existe déjà."
              : "",
      },
      {
        k: "l3",
        t: "Créer un réseau sur ce VLAN",
        g: "oui",
        vrai: 1,
        a: "Avec une adresse, le DHCP et le pare-feu. Sans, le routeur transporte seulement le VLAN entre les prises.",
      },
      {
        k: "n",
        t: "Nom du réseau",
        req: 1,
        d: "vlan" + k,
        si: (v) => v.l3 === "1",
        v: (v) =>
          nomSimple(v) ||
          (S.n.some((i) => i.interface === v) || ZN().includes(v) ? "Ce nom est déjà pris." : ""),
      },
      { k: "ip", t: "Adresse du routeur", req: 1, d: libre24(), si: (v) => v.l3 === "1", v: ipReseau },
      { k: "web", t: "Accès à Internet", g: "oui", vrai: 1, si: (v) => v.l3 === "1" },
      {
        k: "adm",
        t: "Accessible depuis ton réseau lan",
        g: "oui",
        si: (v) => v.l3 === "1",
        a: "Pour gérer des équipements ou des caméras de ce VLAN. L’inverse reste bloqué.",
      },
      {
        k: "u",
        t: "Prises directes (accès)",
        g: "cases",
        o: () => p.ports,
        a: "Elles quittent leur VLAN actuel.",
      },
      { k: "t", t: "Prises étiquetées (trunk)", g: "cases", o: () => p.ports },
    ],
    verifie: (v) =>
      v.u.some((q) => v.t.includes(q))
        ? "Une prise ne peut pas être à la fois directe et étiquetée."
        : v.l3 !== "1" && v.u.length + v.t.length < 2
          ? "Sans réseau, choisis au moins deux prises."
          : !p.ports.some((q) => etatPort(q).u == p.lanVid && !v.u.includes(q)) &&
              v.u.some((q) => etatPort(q).u == p.lanVid)
            ? "Garde au moins une prise directe dans le VLAN " +
              p.lanVid +
              " pour ne pas perdre l’accès par câble."
            : "",
    note: "Le réseau coupe quelques secondes. Si la page perd le contact, le routeur revient à l’ancien réglage en une minute.",
    agir: (_, v) => {
      const L = BV().map((z) => ({
        s: z[".name"],
        vid: z.vlan,
        a: liste(z.ports).filter((x) => !v.u.includes(x.split(":")[0]) || /:.*t/.test(x)),
      }));
      return appliquerVlan(
        [
          ...ecrirePorts(L),
          [
            "add",
            {
              type: "bridge-vlan",
              name: "vlan_" + v.vid,
              values: {
                device: p.b,
                vlan: String(+v.vid),
                ...(v.u.length + v.t.length
                  ? { ports: [...v.u.map((q) => q + ":u*"), ...v.t.map((q) => q + ":t")] }
                  : {}),
              },
            },
          ],
          ...(v.l3 === "1" ? reseauNeuf(v.n, v.ip, p.b + "." + +v.vid, v.web === "1", v.adm === "1") : []),
        ],
        "VLAN " + v.vid + " créé.",
      );
    },
  });
}
function supprimerVlan(v) {
  const p = PONT(),
    n = (reseauVlan(v.vlan) || {})[".name"],
    directs = p.ports.filter((q) => lirePort(v, q) === "u");
  panneau(
    "Supprimer le VLAN " + v.vlan + " ?",
    [
      n ? h("p", "", "Le réseau « " + n + " », ses règles et ses Wi-Fi seront supprimés aussi.") : null,
      directs.length
        ? h(
            "p",
            "",
            "Prises qui reviennent dans ton réseau lan : " +
              directs.map((q) => q.toUpperCase()).join(", ") +
              ".",
          )
        : null,
      h("p", "doux", "Le réseau coupe quelques secondes."),
    ].filter(Boolean),
    "Supprimer",
    async () => {
      const A = n ? await menageReseau(n) : [];
      if (!A) return;
      const L = BV()
        .filter((z) => z !== v)
        .map((z) => ({
          s: z[".name"],
          vid: z.vlan,
          a: [
            ...liste(z.ports),
            ...(+z.vlan === p.lanVid
              ? directs
                  .filter((q) => !liste(z.ports).some((x) => x.split(":")[0] === q))
                  .map((q) => q + ":u*")
              : []),
          ].map((x) =>
            +z.vlan === p.lanVid && directs.includes(x.split(":")[0]) ? x.split(":")[0] + ":u*" : x,
          ),
        }));
      return appliquerVlan(
        [...ecrirePorts(L), ["delete", { section: v[".name"] }], ...A],
        "VLAN " + v.vlan + " supprimé.",
      );
    },
    true,
  );
}
