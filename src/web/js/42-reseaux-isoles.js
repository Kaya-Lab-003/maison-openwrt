/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Isolated networks: bridge, DHCP and firewall in one step.
 * FR: Réseaux isolés : pont, DHCP et pare-feu en une étape.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const creeIci = (n) => conf("network").some((z) => z[".name"] === "pont_" + n);
function nouveauReseau() {
  formulaire({
    titre: "Nouveau réseau isolé",
    bouton: "Créer le réseau",
    champs: [
      {
        k: "n",
        t: "Nom",
        req: 1,
        p: "invites",
        v: (v) =>
          nomSimple(v) ||
          (S.n.some((i) => i.interface === v) || ZN().includes(v) ? "Ce nom est déjà pris." : ""),
      },
      { k: "ip", t: "Adresse du routeur sur ce réseau", req: 1, d: libre24(), v: ipReseau },
      { k: "web", t: "Accès à Internet", g: "oui", vrai: 1 },
    ],
    note: "Pour des invités ou des objets connectés. Ils n’auront accès ni à ton réseau local, ni au routeur, ni au réseau de ta source. Choisis ensuite ce réseau en ajoutant un Wi-Fi.",
    agir: (v) =>
      appliquer(
        "network",
        [
          [
            "add",
            {
              type: "device",
              name: "pont_" + v.n,
              values: { type: "bridge", name: "br-" + v.n, bridge_empty: "1" },
            },
          ],
          ...reseauNeuf(v.n, v.ip, "br-" + v.n, v.web === "1"),
        ],
        "Réseau « " + v.n + " » créé.",
      ),
  });
}
const ipReseau = (v) =>
  ip4(v) ||
  (!prive(v) || /^100\./.test(v)
    ? "Choisis une adresse privée, comme 192.168.30.1."
    : !/\.1$/.test(v)
      ? "L’adresse doit finir par .1"
      : S.n.some((i) => (i["ipv4-address"] || []).some((a) => memeRes(a.address, v, Math.min(24, a.mask))))
        ? "Cette plage est déjà utilisée."
        : "");
// Adresse, DHCP et pare-feu d'un réseau séparé, posé sur un pont ou un VLAN.
const reseauNeuf = (n, ip, device, web, adm) => [
  [
    "add",
    { type: "interface", name: n, values: { proto: "static", device, ipaddr: ip, netmask: "255.255.255.0" } },
  ],
  [
    "add",
    {
      config: "dhcp",
      type: "dhcp",
      name: n,
      values: { interface: n, start: "100", limit: "100", leasetime: "2h" },
    },
  ],
  [
    "add",
    {
      config: "firewall",
      type: "zone",
      name: "zone_" + n,
      values: { name: n, input: "REJECT", output: "ACCEPT", forward: "REJECT", network: [n] },
    },
  ],
  [
    "add",
    {
      config: "firewall",
      type: "rule",
      name: "dhcp_" + n,
      values: { name: "DHCP " + n, src: n, proto: ["udp"], dest_port: "67", target: "ACCEPT" },
    },
  ],
  [
    "add",
    {
      config: "firewall",
      type: "rule",
      name: "dns_" + n,
      values: { name: "DNS " + n, src: n, proto: ["tcp", "udp"], dest_port: "53", target: "ACCEPT" },
    },
  ],
  ...(web
    ? [
        [
          "add",
          {
            config: "firewall",
            type: "rule",
            name: "prive_" + n,
            values: {
              name: (langue === "fr" ? "Reseaux prives " : "Private networks ") + n,
              src: n,
              dest: "wan",
              proto: ["all"],
              dest_ip: ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"],
              target: "REJECT",
            },
          },
        ],
        [
          "add",
          { config: "firewall", type: "forwarding", name: "net_" + n, values: { src: n, dest: "wan" } },
        ],
      ]
    : []),
  ...(adm
    ? [["add", { config: "firewall", type: "forwarding", name: "adm_" + n, values: { src: "lan", dest: n } }]]
    : []),
];
const libre24 = () => {
  for (let k = 30; k < 250; k += 10)
    if (
      !S.n.some((i) =>
        (i["ipv4-address"] || []).some((a) =>
          memeRes(a.address, "192.168." + k + ".1", Math.min(24, a.mask)),
        ),
      )
    )
      return "192.168." + k + ".1";
  return "";
};
async function menageReseau(n) {
  const X = await lireN(
    ["network", "dhcp", "firewall", "wireless"].map((c) => ["uci", "get", { config: c }]),
  );
  if (X.some((q) => !q)) {
    dire("Configuration illisible.");
    return null;
  }
  const [N, D, F, Wi] = X.map((q) => q.values),
    A = [];
  for (const k of ["pont_" + n, n]) if (N[k]) A.push(["delete", { section: k }]);
  if (D[n]) A.push(["delete", { config: "dhcp", section: n }]);
  for (const [k, z] of Object.entries(F))
    if (
      ["zone_", "dhcp_", "dns_", "prive_", "net_"].some((p) => k === p + n) ||
      (z[".type"] !== "zone" && (z.src === n || z.dest === n))
    )
      A.push(["delete", { config: "firewall", section: k }]);
  for (const [k, z] of Object.entries(Wi))
    if (z[".type"] === "wifi-iface" && liste(z.network).join() === n)
      A.push(["delete", { config: "wireless", section: k }]);
  return A;
}
function supprimerReseau(n) {
  panneau(
    "Supprimer le réseau « " + n + " » ?",
    [h("p", "", "Ses règles de pare-feu et ses Wi-Fi seront supprimés aussi.")],
    "Supprimer",
    async () => {
      const A = await menageReseau(n);
      if (A) return appliquer("network", A, "Réseau « " + n + " » supprimé.");
    },
    true,
  );
}
