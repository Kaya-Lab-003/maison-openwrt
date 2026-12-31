/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Data collection: one read of the router every few seconds.
 * FR: Collecte : une lecture du routeur toutes les quelques secondes.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
async function lire() {
  const [b, i, n, d, l, r0, r1, r2] = await lireN([
    ["system", "board"],
    ["system", "info"],
    ["network.interface", "dump"],
    ["luci-rpc", "getNetworkDevices"],
    ["luci-rpc", "getDHCPLeases"],
    ["iwinfo", "info", { device: "radio0" }],
    ["iwinfo", "info", { device: "radio1" }],
    ["iwinfo", "info", { device: "radio2" }],
  ]);
  if (!b) throw new Refus();
  const dev = d || {},
    noms = Object.keys(dev).filter((x) => dev[x].wireless),
    t = performance.now();
  const c = noms.flatMap((x) => [
      ["iwinfo", "info", { device: x }],
      ["iwinfo", "assoclist", { device: x }],
    ]),
    veut = page === "trafic" ? 9000 : page === "etat" || page === "carte" ? 19000 : 1e12;
  const besoinCt = t - tct > veut || (!ct && veut < 1e12),
    k = c.length;
  if (besoinCt) c.push(["luci", "getConntrackList"]);
  const kf = c.length,
    bf = !fw || ["regles", "redir", "zones", "nat", "groupes", "wifi", "interfaces", "horaires", "filtre"].includes(page);
  if (bf) c.push(["uci", "get", { config: "firewall" }]);
  const kw = c.length,
    bw = admin && (!wl || page === "wifi");
  if (bw) c.push(["uci", "get", { config: "wireless" }]);
  const kj = c.length,
    bj = page === "journal";
  if (bj) c.push(["log", "read", { lines: 300, stream: false, oneshot: true }]);
  const km = c.length,
    bm = !ma || ["horaires", "vpn", "blocage", "reglages"].includes(page);
  if (bm) c.push(["uci", "get", { config: "maison" }], ["uci", "get", { config: "system" }]);
  const kv = c.length,
    bv = page === "vpn" && admin;
  if (bv)
    c.push(
      ["network", "get_proto_handlers"],
      ["uci", "get", { config: "network" }],
      ["luci.wireguard", "getWgInstances"],
    );
  const ke = c.length,
    extra = admin
      ? {
          appareils: ["uci", "get", { config: "dhcp" }],
          carte: ["uci", "get", { config: "dhcp" }],
          etat: ["uci", "get", { config: "dhcp" }],
          services: ["rc", "list"],
          processus: ["luci", "getProcessList"],
        }[page]
      : null;
  if (extra) c.push(extra);
  const kz = c.length,
    bz = admin && !fuseaux && (page === "reglages" || page === "horaires");
  if (bz) c.push(["luci", "getTimezones"]);
  const kc = c.length,
    cf = admin ? vue(page)[6] || [] : [];
  cf.forEach((q) => c.push(["uci", "get", { config: q }]));
  // EN: E keeps the reason of a failed read, so the screen can say it instead of loading forever.
  // FR : E garde la raison d’une lecture ratée, pour l’afficher au lieu de charger sans fin.
  const y = c.length ? await brut(c) : [],
    x = y.map((z) => (z && z.code === 0 ? z.v : null));
  cf.forEach((q, j) => {
    E[q] = x[kc + j] ? 0 : (y[kc + j] || {}).code || 9;
    if (x[kc + j])
      C[q] = Object.values(x[kc + j].values || {})
        .sort((a, b) => a[".index"] - b[".index"])
        .map(secret);
  });
  if (extra) {
    const v = x[ke];
    E[page] = v ? 0 : (y[ke] || {}).code || 9;
    if (["appareils", "carte", "etat"].includes(page)) dh = v ? Object.values(v.values || {}) : null;
    else if (page === "services") rcs = v;
    else procs = v ? v.result || [] : null;
  }
  if (bz && x[kz]) fuseaux = x[kz].result || x[kz];
  if (besoinCt) {
    ct = (x[k] || {}).result || ct || [];
    tct = t;
  }
  if (bf) fw = Object.values((x[kf] || {}).values || {}).sort((a, b) => a[".index"] - b[".index"]);
  if (bw) wl = Object.values((x[kw] || {}).values || {}).map(({ key, ...z }) => ({ ...z, protege: !!key })); // la clé Wi-Fi n'est pas gardée
  if (bm) {
    ma = x[km] ? Object.values(x[km].values || {}) : [];
    sy = Object.values((x[km + 1] || {}).values || {}).find((z) => z[".type"] === "system") || null;
  }
  if (bv)
    vp = {
      pret: !!(x[kv] || {}).wireguard,
      outil: !!x[kv + 2],
      net: Object.values((x[kv + 1] || {}).values || {}).map(
        ({ private_key, preshared_key, password, ...z }) => z,
      ),
      etat: ((x[kv + 2] || {}).vpn || {}).peers || [],
    }; // les clés privées ne sont pas gardées
  if (bj) journal = (x[kj] || {}).log || [];
  const deb = {};
  for (const [q, z] of Object.entries(dev))
    if (z.stats) {
      const p = prev[q];
      if (p && t > p.t)
        deb[q] = [
          (Math.max(0, z.stats.rx_bytes - p.r) * 8e3) / (t - p.t),
          (Math.max(0, z.stats.tx_bytes - p.x) * 8e3) / (t - p.t),
        ];
      prev[q] = { t, r: z.stats.rx_bytes, x: z.stats.tx_bytes };
    }
  const s = {
    b,
    i: i || {},
    n: ((n || {}).interface || []).filter((z) => z.interface !== "loopback"),
    d: dev,
    l: (l || {}).dhcp_leases || [],
    l6: (l || {}).dhcp6_leases || [],
    deb,
    radios: [
      ["radio0", r0],
      ["radio1", r1],
      ["radio2", r2],
    ].filter((z) => z[1]),
    w: noms.map((q, j) => ({ nom: q, ...(x[2 * j] || {}), sta: (x[2 * j + 1] || {}).results || [] })),
  };
  s.net = s.n.find((z) => z.up && (z.route || []).some((r) => r.target === "0.0.0.0" && r.mask === 0));
  s.dev = s.net && (s.net.l3_device || s.net.device);
  s.src = s.w.find((z) => z.nom === s.dev);
  s.lan = s.n.find((z) => z.interface === "lan");
  s.gw = s.net && s.net.route.find((r) => r.target === "0.0.0.0" && r.mask === 0).nexthop;
  s.ip = (z) => z && (z["ipv4-address"] || [])[0];
  if (s.dev && deb[s.dev]) {
    hist.push({ h: Date.now(), v: deb[s.dev] });
    if (hist.length > 75) hist.shift();
  }
  return s;
}
const zone = (i) => (fw || []).find((z) => z[".type"] === "zone" && liste(z.network).includes(i));
const nomIp = (ip) => {
  const x = S.l.find((z) => z.ipaddr === ip) || S.l6.find((z) => z.ip6addr === ip);
  const f = x && fiche(x.macaddr);
  return f || (x && x.hostname)
    ? (f && f.name) || x.hostname
    : S.n.some((i) =>
          [...(i["ipv4-address"] || []), ...(i["ipv6-address"] || [])].some((a) => a.address === ip),
        )
      ? "Routeur"
      : ip;
};
const nomBloc = (m) => "bloc_" + m.replace(/[^0-9a-f]/gi, "").toLowerCase(),
  bloc = (m) => (fw || []).find((z) => z[".name"] === nomBloc(m) && z.enabled !== "0");
