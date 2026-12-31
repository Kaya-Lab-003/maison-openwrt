/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Screens and navigation table.
 * FR: Écrans et table de navigation.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const W = (t, c, ...k) => h("section", "w " + c, h("h2", "", t), h("div", "", ...k)),
  DL = (p) =>
    h(
      "dl",
      {},
      p.filter(Boolean).flatMap(([a, b]) => [h("dt", "", a, aide(a)), h("dd", "num", b)]),
    );
function T(cols, lignes, vide) {
  const q = $("q").value.trim().toLowerCase();
  if (q) lignes = lignes.filter((r) => r.classList.contains("gr") || r.textContent.toLowerCase().includes(q));
  return h(
    "div",
    "tab",
    h(
      "table",
      {},
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          cols.map((c) => h("th", { scope: "col" }, c, aide(c))),
        ),
      ),
      h(
        "tbody",
        {},
        lignes.some((r) => !r.classList.contains("gr"))
          ? lignes
          : h(
              "tr",
              {},
              h("td", { colspan: cols.length, class: "doux" }, q ? "Aucun résultat pour ce filtre." : vide),
            ),
      ),
    ),
  );
}
const tr = (c, ...k) =>
    h(
      "tr",
      c,
      k.map((x) => (x instanceof HTMLTableCellElement ? x : h("td", {}, x))),
    ),
  gr = (t, n) => h("tr", "gr", h("td", { colspan: n }, t)),
  mono = (x) => h("td", "mono", x);
const inter = (k, on, nom, f) =>
  h("button", {
    class: "inter",
    role: "switch",
    "aria-checked": on ? "true" : "false",
    "aria-label": nom,
    "data-k": k,
    disabled: !admin,
    title: admin ? "" : "Connecte-toi avec root pour modifier",
    on: f,
  });
// EN: Is this address outside every network and route of the router? "10.0.0.5" or "10.0.0.0/24", IPv4 only.
// FR : Cette adresse est-elle hors de tous les réseaux et routes du routeur ? « 10.0.0.5 » ou « 10.0.0.0/24 », IPv4 seulement.
function horsReseau(s, x) {
  const [a, m = "32"] = String(x || "").split("/");
  if (!v4(a) || !/^\d+$/.test(m)) return false;
  return !s.n.some((i) =>
    [
      ...(i["ipv4-address"] || []).map((z) => [z.address, z.mask]),
      ...(i.route || []).filter((z) => z.mask > 0 && v4(z.target)).map((z) => [z.target, z.mask]),
    ].some(([b, n]) => memeRes(a, b, Math.min(+m, n))),
  );
}
// EN: Settings left behind after the network changed address: static addresses, rules and port forwards.
// FR : Réglages oubliés après un changement d’adresse du réseau : adresses fixes, règles et redirections.
function perimes(s) {
  // EN: A network that is down has no address here, so we could be wrong: say nothing. FR : Un réseau arrêté n’a pas d’adresse ici, on pourrait se tromper : ne rien dire.
  if (!s.lan || s.n.some((i) => i.proto === "static" && !(i["ipv4-address"] || []).length)) return [];
  const local = (z) => z && z !== "*" && !(fw || []).some((q) => q[".type"] === "zone" && q.name === z && q.masq === "1"),
    faux = (l) => liste(l).find((x) => horsReseau(s, x)),
    H = (dh || [])
      .filter((z) => z[".type"] === "host" && horsReseau(s, z.ip))
      .map((z) => [
        "Adresse fixe hors du réseau",
        "« " + (z.name || liste(z.mac)[0] || "?") + " » est réservé en " + z.ip + ", hors de tes réseaux. Corrige-le dans DHCP et DNS.",
      ]),
    R = (fw || [])
      .filter((z) => /^(rule|redirect)$/.test(z[".type"]) && z.enabled !== "0")
      .map((z) => [
        z,
        z[".type"] === "redirect"
          ? z.target !== "SNAT" && faux(z.dest_ip)
          : (local(z.src) && faux(z.src_ip)) || (local(z.dest) && faux(z.dest_ip)),
      ])
      .filter((z) => z[1])
      .map(([z, ip]) => [
        z[".type"] === "redirect" ? "Redirection sans effet" : "Règle sans effet",
        "« " + (z.name || "Sans nom") + " » vise " + ip + ", hors de tes réseaux. Corrige-la ou supprime-la dans Politiques.",
      ]);
  return [...H.slice(0, 3), ...R.slice(0, 3)];
}
function conseils(s) {
  const a = [],
    A = (t, x) => a.push(h("li", {}, h("b", {}, t), x)),
    me = s.i.memory || {},
    ap = s.w.filter((z) => z.mode === "Master" && z.ssid),
    v = parseFloat((s.b.release || {}).version),
    wi = s.ip(s.net),
    li = s.ip(s.lan);
  if (!s.net) A("Pas d’Internet", "Branche le câble WAN ou rejoins un Wi-Fi source dans LuCI.");
  ap.filter((z) => z.encryption && z.encryption.enabled === false).forEach((z) =>
    A(
      "Wi-Fi sans mot de passe",
      "« " + z.ssid + " » est ouvert à tous. Ajoute un mot de passe dans la page Wi-Fi.",
    ),
  );
  ap.filter((z) => z.encryption && (z.encryption.wpa || []).includes(3) && sansWpa3Phy(z.phy)).forEach((z) =>
    A("WPA3 non pris en charge", "« " + z.ssid + " » risque de refuser les connexions. Choisis « WPA2 seulement » dans Wi-Fi."),
  );
  if (!ap.length && s.radios.length) A("Aucun Wi-Fi diffusé", "Ajoute un réseau dans la page Wi-Fi.");
  if (v && v < 25.12)
    A("Système à mettre à jour", "OpenWrt " + s.b.release.version + " ne reçoit plus de correctifs.");
  if (wi && li) {
    const m = 2 ** (32 - Math.min(wi.mask, li.mask));
    if (Math.floor(ipn(wi.address) / m) === Math.floor(ipn(li.address) / m))
      A("Adresses en conflit", "La source et ton réseau utilisent la même plage.");
  }
  if (s.src && s.src.signal < -70)
    A("Signal source faible", s.src.signal + " dBm. Rapproche le routeur de la source.");
  if (me.total && (me.available || me.free) < 12582912)
    A("Mémoire presque pleine", "Évite d’ajouter des paquets.");
  perimes(s).forEach((z) => A(...z));
  return a;
}
function classer(champ) {
  const m = {};
  for (const c of ct || []) {
    const k = c[champ];
    if (!k) continue;
    (m[k] = m[k] || { k, o: 0, n: 0 }).o += c.bytes || 0;
    m[k].n++;
  }
  return Object.values(m).sort((a, b) => b.o - a.o);
}
function barres(l, n) {
  l = l.slice(0, n);
  if (!l.length) return h("p", "doux", "Aucune connexion ouverte.");
  const M = l[0].o || 1;
  return h(
    "div",
    "barh",
    l.flatMap((x) => [
      h("span", { title: x.k }, nomIp(x.k)),
      h(
        "div",
        {},
        (() => {
          const i = h("i");
          i.style.width = Math.max(1, (x.o / M) * 100) + "%";
          return i;
        })(),
      ),
      h("span", "num", oct(x.o)),
    ]),
  );
}
function graphe() {
  const box = h("div", { id: "gr" }),
    L = 720,
    H = 170,
    g = 76,
    b = 20;
  if (hist.length < 2) {
    box.append(h("p", "doux", "Mesure en cours…"));
    return box;
  }
  const M0 = Math.max(1e5, ...hist.flatMap((p) => p.v)),
    e = 10 ** Math.floor(Math.log10(M0)),
    M = [1, 2, 5, 10].map((z) => z * e).find((z) => z >= M0),
    s = document.createElementNS(NS, "svg"),
    X = (i) => g + ((L - g - 6) * i) / (hist.length - 1),
    Y = (v) => 8 + (H - b - 8) * (1 - v / M);
  const E = (t, a, x) => {
    const n = document.createElementNS(NS, t);
    for (const [k, v] of Object.entries(a)) n.setAttribute(k, v);
    if (x != null) n.textContent = x;
    s.append(n);
    return n;
  };
  s.setAttribute("viewBox", `0 0 ${L} ${H}`);
  s.setAttribute("preserveAspectRatio", "none");
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", _("Débit Internet des 5 dernières minutes"));
  [0, 0.5, 1].forEach((z) =>
    E("line", {
      x1: g,
      x2: L - 6,
      y1: Y(M * z),
      y2: Y(M * z),
      stroke: "var(--trait)",
      "vector-effect": "non-scaling-stroke",
    }),
  );
  [0, 1].forEach((j) =>
    E("polyline", {
      points: hist.map((p, i) => X(i).toFixed(1) + "," + Y(p.v[j]).toFixed(1)).join(" "),
      fill: "none",
      stroke: j ? "var(--s2)" : "var(--s1)",
      "stroke-width": 2,
      "vector-effect": "non-scaling-stroke",
      "stroke-linejoin": "round",
    }),
  );
  const cur = E("line", {
      y1: 8,
      y2: H - b,
      stroke: "var(--doux)",
      "vector-effect": "non-scaling-stroke",
      visibility: "hidden",
    }),
    bu = h("div", { id: "bulle", hidden: true });
  // libellés en HTML pour ne pas être étirés avec le SVG
  const lab = (t, st) => {
      const x = h("span", "doux num", t);
      x.style.cssText = "position:absolute;font-size:12px;" + st;
      return x;
    },
    pas = hist[hist.length - 1].h - hist[0].h;
  box.append(
    s,
    ...[1, 0.5].map((z) => lab(bit(M * z), `left:0;top:${Y(M * z)}px`)),
    lab(
      "Il y a " + (pas >= 60000 ? nb(pas / 6e4) + " min" : nb(pas / 1e3) + " s"),
      `left:${(g / L) * 100}%;top:${H - b + 2}px`,
    ),
    lab("Maintenant", `right:0;top:${H - b + 2}px`),
    bu,
  );
  s.onpointermove = (ev) => {
    const r = s.getBoundingClientRect(),
      i = Math.max(
        0,
        Math.min(
          hist.length - 1,
          Math.round(((((ev.clientX - r.left) / r.width) * L - g) / (L - g - 6)) * (hist.length - 1)),
        ),
      ),
      p = hist[i];
    cur.setAttribute("x1", X(i));
    cur.setAttribute("x2", X(i));
    cur.setAttribute("visibility", "visible");
    bu.hidden = false;
    bu.replaceChildren(
      new Date(p.h).toLocaleTimeString(LOC()),
      h("br"),
      "Réception " + bit(p.v[0]),
      h("br"),
      "Envoi " + bit(p.v[1]),
    );
    const x = (X(i) / L) * r.width;
    bu.style.left = (x > r.width / 2 ? x - bu.offsetWidth - 10 : x + 10) + "px";
  };
  s.onpointerleave = () => {
    bu.hidden = true;
    cur.setAttribute("visibility", "hidden");
  };
  return box;
}
const tunnel = (s, d) => s.n.some((i) => i.proto === "wireguard" && (i.l3_device || i.device || i.interface) === d);
const prises = (s) =>
  h(
    "div",
    "ports",
    Object.keys(s.d)
      .filter((x) => /^(wan|lan\d*)$/.test(x))
      .sort((a, b) => (b === "wan") - (a === "wan") || a.localeCompare(b))
      .map((x) => {
        const l = s.d[x].link || {},
          on = !!l.carrier;
        return h(
          "div",
          { class: "port" + (on ? " on" : ""), role: "img", "aria-label": x + (on ? " branchée" : " libre") },
          h("i"),
          x.toUpperCase(),
          h("br"),
          on
            ? l.speed >= 1000
              ? l.speed / 1000 + " Gbit/s"
              : l.speed > 0
                ? l.speed + " Mbit/s"
                : "Branchée"
            : "Libre",
        );
      }),
  );
const V = {
  etat: [
    "Système",
    "État",
    (s) => {
      const me = s.i.memory || {},
        ro = s.i.root || {},
        lib = me.available || me.free || 0,
        a = conseils(s),
        d = s.deb[s.dev],
        J = (t, u, m) => {
          const i = h("i");
          i.style.width = (m ? (u / m) * 100 : 0) + "%";
          return [
            h(
              "div",
              {},
              t + " ",
              h("b", "num", nb(m ? (u / m) * 100 : 0) + " %"),
              " ",
              h("span", "doux", "de " + oct(m)),
            ),
            h("div", "jauge", i),
          ];
        };
      return h(
        "div",
        "grille",
        W(
          "Système",
          "",
          DL([
            ["Nom", s.b.hostname || "?"],
            ["Modèle", s.b.model || "?"],
            ["OpenWrt", (s.b.release || {}).version || "?"],
            ["Noyau", s.b.kernel || "?"],
            ["Allumé depuis", dur(s.i.uptime || 0)],
          ]),
        ),
        W(
          "Internet",
          "",
          DL([
            ["État", et(!!s.net, s.net ? "Connecté à la source" : "Déconnecté")],
            ["Source", s.src ? "Wi-Fi « " + (s.src.ssid || "?") + " »" : s.net ? "Prise WAN" : "Aucune"],
            s.src && ["Signal", qual(s.src.signal) + ", " + s.src.signal + " dBm"],
            ["Adresse", (s.ip(s.net) || {}).address || "—"],
            ["Passerelle", s.gw || "—"],
          ]),
        ),
        W(
          "Ressources",
          "",
          ...J("Mémoire utilisée", (me.total || 0) - lib, me.total || 0),
          ...J("Stockage utilisé", (ro.total - (ro.avail ?? ro.free) || 0) * 1024, (ro.total || 0) * 1024),
          DL([
            ["Charge (1 min)", s.i.load ? nb(s.i.load[0] / 65536, 2) : "—"],
            ["Connexions ouvertes", ct ? nb(ct.length) : "…"],
          ]),
        ),
        W(
          "Débit Internet",
          "w8",
          h(
            "div",
            "leg num",
            ...[
              ["var(--s1)", "Réception", 0],
              ["var(--s2)", "Envoi", 1],
            ].map(([c, t, j]) => {
              const i = h("i");
              i.style.background = c;
              return h("span", {}, i, t + " ", h("b", {}, d ? bit(d[j]) : "…"));
            }),
          ),
          graphe(),
        ),
        W("À regarder", "", a.length ? h("ul", "avis", a) : h("p", "doux", "Rien à signaler.")),
        W("Prises", "w6", prises(s)),
        W(
          "Plus gros utilisateurs",
          "w6",
          barres(
            classer("src").filter((x) => s.l.some((z) => z.ipaddr === x.k)),
            5,
          ),
        ),
      );
    },
  ],
  trafic: [
    "Au quotidien",
    "Trafic",
    () =>
      h(
        "div",
        "grille",
        W("Par source", "w6", barres(classer("src"), 8)),
        W("Par destination", "w6", barres(classer("dst"), 8)),
        h(
          "div",
          { class: "w12" },
          T(
            ["Source", "Destination", "Service", "Volume", "Expire dans"],
            [...(ct || [])]
              .sort((a, b) => b.bytes - a.bytes)
              .slice(0, 150)
              .map((c) =>
                tr(
                  "",
                  nomIp(c.src),
                  mono(nomIp(c.dst)),
                  mono(String(c.layer4 || "").toUpperCase() + (c.dport ? " " + c.dport : "")),
                  mono(oct(c.bytes || 0)),
                  mono(nb(c.timeout || 0) + " s"),
                ),
              ),
            "Aucune connexion ouverte.",
          ),
          h("p", "doux", "Volumes des connexions encore ouvertes, 150 plus grosses au maximum."),
        ),
      ),
    1,
  ],
  interfaces: [
    "Réseau",
    "Interfaces",
    (s) =>
      T(
        ["Nom", "État", "Type", "Adresse", "Zone", "Réception", "Envoi", ""],
        [
          gr("Réseaux", 8),
          ...s.n.map((i) => {
            const d = s.deb[i.l3_device] || [],
              a = s.ip(i),
              z = zone(i.interface);
            return tr(
              i.up ? "" : "off",
              i.interface,
              et(i.up ? true : null, i.up ? "Actif" : "Inactif"),
              { static: "Adresse fixe", dhcp: "DHCP", dhcpv6: "DHCPv6", wireguard: "WireGuard", pppoe: "PPPoE" }[i.proto] || i.proto,
              mono(a ? a.address + "/" + a.mask : "—"),
              z ? z.name : "—",
              mono(d.length ? bit(d[0]) : "—"),
              mono(d.length ? bit(d[1]) : "—"),
              modif(i),
            );
          }),
          gr("Ports et radios", 8),
          ...Object.values(s.d)
            .filter((x) => x.name !== "lo")
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((x) => {
              const l = x.link || {},
                d = s.deb[x.name] || [];
              return tr(
                l.carrier ? "" : "off",
                x.name,
                et(l.carrier ? true : null, l.carrier ? "Branché" : "Libre"),
                x.wireless ? "Wi-Fi" : tunnel(s, x.name) ? "WireGuard" : x.bridge ? "Pont" : l.speed > 0 ? l.speed + " Mbit/s" : "Ethernet",
                mono((x.ipaddrs || []).map((y) => y.address).join(", ") || "—"),
                x.master || "—",
                mono(d.length ? bit(d[0]) : "—"),
                mono(d.length ? bit(d[1]) : "—"),
                "",
              );
            }),
        ],
        "Aucune interface.",
      ),
    1,
    () => bt("Nouveau réseau isolé", "ni", nouveauReseau, 1),
    0,
    ["network"],
  ],
  wifi: ["Au quotidien", "Wi-Fi", vueWifi, 1],
  vlan: [
    "Réseau",
    "VLAN et prises",
    (s) => (admin ? vueVlan(s) : racine()),
    0,
    () => (C.network && BV().length ? bt("Nouveau VLAN", "nvl", nouveauVlan, 1) : null),
    0,
    ["network"],
  ],
  routes: [
    "Réseau",
    "Routes",
    (s) => [
      partie(
        "Routes statiques",
        null,
        admin
          ? charge("network") ||
              gerer({
                lignes: de("network", "route"),
                config: "network",
                nom: (x) => x.target,
                editer: editerRoute,
                vide: "Aucune route statique.",
                cols: [
                  ["Destination", (x) => mono(x.target + (x.netmask ? " / " + x.netmask : ""))],
                  ["Passerelle", (x) => mono(x.gateway || "—")],
                  ["Interface", (x) => x.interface],
                  ["Métrique", (x) => x.metric || "0"],
                ],
              })
          : h("p", "doux", "Connecte-toi avec root pour les voir."),
      ),
      partie(
        "Routes actives",
        null,
        T(
          ["Destination", "Passerelle", "Interface", "Origine"],
          [
            ...s.n
              .filter((i) => i.up)
              .flatMap((i) => [
                ...(i.route || [])
                  .filter((r) => r.target.includes("."))
                  .map((r) =>
                    tr(
                      "",
                      mono(r.target + "/" + r.mask + (r.mask === 0 ? " (Internet)" : "")),
                      mono(r.nexthop),
                      i.interface,
                      i.proto === "static" ? "Statique" : "Automatique",
                    ),
                  ),
                ...(i["ipv4-address"] || []).map((a) => {
                  const m = 2 ** (32 - a.mask),
                    n = Math.floor(ipn(a.address) / m) * m;
                  return tr(
                    "",
                    mono([24, 16, 8, 0].map((q) => Math.floor(n / 2 ** q) % 256).join(".") + "/" + a.mask),
                    "—",
                    i.interface,
                    "Connectée",
                  );
                }),
              ]),
          ],
          "Aucune route.",
        ),
      ),
    ],
    1,
    () => bt("Nouvelle route", "nt", () => editerRoute(), 1),
    0,
    ["network"],
  ],
  dns: ["Réseau", "DHCP et DNS", () => (admin ? vueDns() : racine()), 0, 0, 0, ["dhcp"]],
  regles: [
    "Politiques",
    "Règles de pare-feu",
    () => {
      const g = {},
        zs = (fw || []).filter((z) => z[".type"] === "zone"),
        nat = (d) => zs.some((z) => z.name === d && z.masq === "1");
      (fw || [])
        .filter((r) => r[".type"] === "rule" || r[".type"] === "forwarding")
        .forEach((r) => {
          const a = r.src === "*" ? "toutes" : r.src || "routeur",
            b = r.dest === "*" ? "toutes" : r.dest || "routeur";
          (g[a + " vers " + b] = g[a + " vers " + b] || []).push(r);
        });
      let n = 0;
      const L = [];
      for (const [p, R] of Object.entries(g)) {
        L.push(gr(p, 9));
        R.sort((a, b) => (a[".type"] === "forwarding") - (b[".type"] === "forwarding")).forEach((r) => {
          n++;
          const fo = r[".type"] === "forwarding",
            on = r.enabled !== "0",
            nom = r.name || (fo ? "Accès général" : "Sans nom"),
            ac = fo ? "ACCEPT" : r.target || "DROP",
            pr = liste(r.proto)
              .map((x) => x.toUpperCase())
              .join(", ");
          L.push(
            tr(
              on ? "" : "off",
              mono(n),
              nom,
              liste(r.src_mac).concat(liste(r.src_ip)).join(", ") || "Tous",
              liste(r.dest_ip).join(", ") || "Toutes",
              fo || pr === "ALL"
                ? "Tous"
                : (pr || "TCP, UDP") + (r.dest_port ? " " + liste(r.dest_port).join(", ") : ""),
              et(ac === "ACCEPT", ac === "ACCEPT" ? "Accepter" : "Refuser"),
              nat(r.dest) ? "Oui" : "Non",
              inter("r" + r[".name"], on, "Activer la règle " + nom, () => basculer(r, nom, on, fo)),
              /^regle_/.test(r[".name"])
                ? h(
                    "td",
                    "mono",
                    r.ipset ? null : bt("Modifier", "e" + r[".name"], () => editerRegle(r)),
                    bt("Supprimer", "s" + r[".name"], () =>
                      supprimer("firewall", r[".name"], "la règle « " + nom + " »"),
                    ),
                  )
                : "",
            ),
          );
        });
      }
      L.push(
        gr("Tout le reste", 9),
        tr(
          "",
          mono(n + 1),
          "Refus implicite",
          "Tous",
          "Toutes",
          "Tous",
          et(false, "Refuser"),
          "Non",
          "Toujours active",
          "",
        ),
      );
      return T(
        ["N°", "Nom", "Source", "Destination", "Service", "Action", "NAT", "Active", ""],
        L,
        "Pare-feu illisible.",
      );
    },
    1,
    () => bt("Nouvelle règle", "nr", () => editerRegle(), 1),
  ],
  redir: [
    "Politiques",
    "Redirections de ports",
    () => {
      const R = (fw || []).filter((z) => z[".type"] === "redirect" && z[".name"] !== "dns_force" && (z.target || "DNAT") === "DNAT");
      return [
        T(
          ["Nom", "Service", "Port externe", "Vers l’appareil", "Port interne", "Active", ""],
          R.map((x) => {
            const on = x.enabled !== "0",
              nom = x.name || "Sans nom",
              k = x[".name"];
            return tr(
              on ? "" : "off",
              nom,
              liste(x.proto)
                .map((q) => q.toUpperCase())
                .join(", ") || "TCP, UDP",
              mono(x.src_dport || "Tous"),
              mono(
                x.dest_ip
                  ? nomIp(x.dest_ip) + (nomIp(x.dest_ip) !== x.dest_ip ? " (" + x.dest_ip + ")" : "")
                  : "—",
              ),
              mono(x.dest_port || x.src_dport || "—"),
              inter("d" + k, on, "Activer la redirection " + nom, () => basculer(x, nom, on, false)),
              /^redir_/.test(k)
                ? h(
                    "td",
                    "mono",
                    bt("Modifier", "e" + k, () => editerRedir(x)),
                    bt("Supprimer", "s" + k, () =>
                      supprimer("firewall", k, "la redirection « " + nom + " »"),
                    ),
                  )
                : "",
            );
          }),
          "Aucune redirection.",
        ),
        derriere("ce port"),
      ];
    },
    1,
    () => bt("Nouvelle redirection", "nd", () => editerRedir(), 1),
  ],
  zones: ["Politiques", "Zones", vueZones, 0, () => bt("Nouvelle zone", "nz", () => editerZone(), 1)],
  nat: [
    "Politiques",
    "Règles NAT",
    () => vueNat(),
    0,
    () => bt("Nouvelle règle NAT", "nn", () => editerNat(), 1),
  ],
  groupes: [
    "Politiques",
    "Groupes d’adresses",
    () => vueGroupes(),
    0,
    () => bt("Nouveau groupe", "ng", () => editerGroupe(), 1),
  ],
  vpn: [
    "Au quotidien",
    "VPN",
    vueVpn,
    0,
    () => vp && vp.net.some((z) => z[".name"] === "vpn") && bt("Ajouter un appareil", "na", ajouterPair, 1),
  ],
  appareils: [
    "Au quotidien",
    "Appareils",
    (s) => [
      T(
        ["Nom", "Adresse", "Connexion", "Connexions ouvertes", "Accès Internet", ""],
        parc(s).map((d) => {
          const b = d.macaddr && bloc(d.macaddr);
          return tr(
            "",
            h(
              "td",
              {},
              h(
                "button",
                { class: "l avecico", type: "button", "data-k": "o" + (d.macaddr || d.ipaddr), on: () => voirAppareil(d) },
                ico(d.genre),
                d.nom,
              ),
              d.macaddr ? h("span", "sous", d.macaddr) : null,
            ),
            mono(d.ipaddr || "—"),
            d.lien + (d.w ? ", " + qual(d.w[1].signal) : ""),
            mono(d.trafic ? d.trafic.n : "—"),
            d.macaddr
              ? h(
                  "td",
                  "mono",
                  inter("a" + d.macaddr, !b, "Accès Internet de " + d.nom, () => couper(d, d.nom, !!b)),
                  " ",
                  b ? "Coupé" : "Autorisé",
                )
              : "—",
            h(
              "td",
              "mono",
              d.macaddr ? bt("Renommer", "n" + d.macaddr, () => renommer(d)) : null,
              d.macaddr && d.ipaddr
                ? bt(bail(d.macaddr) ? "Adresse fixe" : "Fixer l’adresse", "f" + d.macaddr, () => fixerAdresse(d))
                : null,
            ),
          );
        }),
        "Aucun appareil n’a reçu d’adresse.",
      ),
      h("p", "doux", "Un appareil éteint depuis peu peut encore apparaître."),
    ],
    1,
  ],
  horaires: [
    "Appareils",
    "Horaires d’accès",
    (s) => {
      const H = (ma || []).filter((z) => z[".type"] === "horaire"),
        c = horloge(),
        L = ma
          ? H.map((x) => {
              const on = x.enabled !== "0",
                k = x[".name"],
                a = s.l.find((z) => mac(z.macaddr) === mac(x.mac)),
                nom = x.name || (a && a.hostname) || x.mac,
                act = on && c && coupeMaintenant(x, c);
              return tr(
                on ? "" : "off",
                h("td", {}, nom, h("span", "sous", mac(x.mac))),
                mono(x.start + " à " + x.stop),
                joursTxt(liste(x.days)),
                !on ? "Horaire inactif" : !c ? "—" : et(!act, act ? "Internet coupé" : "Internet autorisé"),
                inter("h" + k, on, "Activer l’horaire de " + nom, () =>
                  appliquer(
                    "maison",
                    [["set", { section: k, values: { enabled: on ? "0" : "1" } }]],
                    "Horaire " + (on ? "désactivé." : "activé."),
                  ),
                ),
                h(
                  "td",
                  "mono",
                  bt("Modifier", "e" + k, () => editerHoraire(x)),
                  bt("Supprimer", "s" + k, () => supprimer("maison", k, "l’horaire de « " + nom + " »")),
                ),
              );
            })
          : [];
      return [
        sy && (!sy.timezone || /^(UTC|GMT0)$/.test(sy.timezone))
          ? h(
              "div",
              "bloc",
              h("h2", "", "Le routeur est à l’heure UTC"),
              h("p", "", "Les horaires seraient décalés de plusieurs heures. Règle l’heure d’abord."),
              bt(
                "Utiliser l’heure de " + zoneNav().replace(/.*\//, "").replace(/_/g, " "),
                "tz",
                () => changerFuseau(zoneNav()),
                1,
              ),
            )
          : h(
              "p",
              "doux",
              c
                ? "Heure du routeur : " + c.txt
                : "Heure du routeur dans un autre fuseau, à vérifier dans LuCI.",
            ),
        h("br"),
        T(
          ["Appareil", "Internet coupé de", "Jours", "En ce moment", "Actif", ""],
          L,
          ma ? "Aucun horaire. Ajoutes-en un pour couper Internet à heures fixes." : "Chargement…",
        ),
        h(
          "p",
          "doux",
          "Le réseau local reste accessible. Un appareil qui change d’adresse MAC échappe à son horaire : désactive l’adresse privée dans ses réglages Wi-Fi.",
        ),
      ];
    },
    1,
    () => bt("Nouvel horaire", "nh", () => editerHoraire(), 1),
  ],
  blocage: [
    "Politiques",
    "Page de blocage",
    () => {
      if (!ma) return h("p", "doux", "Chargement…");
      const p = pageCfg(),
        on = p.enabled !== "0";
      return h(
        "div",
        "grille",
        W(
          "Réglages",
          "w6",
          DL([
            [
              "Page affichée",
              inter("pb", on, "Afficher la page de blocage", () =>
                ecrirePage(
                  { enabled: on ? "0" : "1" },
                  on ? "Page désactivée. Les blocages restent en place." : "Page activée.",
                ),
              ),
            ],
            ["Titre", p.titre || PT],
            ["Message", p.message || PM],
          ]),
          h("br"),
          bt("Changer le texte", "pt", editerPage),
          " ",
          on
            ? h(
                "a",
                { href: "http://" + location.hostname + ":8088/", target: "_blank", rel: "noopener" },
                "Voir la page",
              )
            : null,
        ),
        W(
          "Ce que voit l’appareil bloqué",
          "w6",
          h(
            "ul",
            "avis",
            h(
              "li",
              {},
              h("b", "", "Téléphone ou PC"),
              "Une fenêtre « Se connecter au réseau » s’ouvre avec ton message, souvent à la reconnexion au Wi-Fi.",
            ),
            h("li", {}, h("b", "", "Site en http"), "La page s’affiche à la place du site."),
            h(
              "li",
              {},
              h("b", "", "Site en https ou application"),
              "Une erreur de connexion. Aucun routeur ne peut y mettre sa page sans fausser le certificat du site.",
            ),
          ),
        ),
        h(
          "p",
          { class: "w12 doux" },
          "La page suit les horaires, les accès coupés dans Appareils et les règles de lan vers wan qui refusent le web. Pour un horaire, elle indique l’heure de retour d’Internet.",
        ),
      );
    },
  ],
  terminal: [
    "Outils",
    "Terminal SSH",
    () => (admin ? vueTerm() : racine()),
    0,
    () => X.term && X.term.ttyd && bt("Nouvelle session", "ns", () => editerSession(), 1),
    0,
    ["maison_ssh"],
  ],
  diag: ["Outils", "Diagnostic", vueDiag, 0, null, 1],
  journal: [
    "Journaux",
    "Événements système",
    () =>
      T(
        ["Heure", "Niveau", "Programme", "Message"],
        [...(journal || [])].reverse().map((e) => {
          const n = e.priority & 7,
            m = /^([^:\s]{1,40}):\s*([\s\S]*)$/.exec(e.msg || "") || [0, "noyau", e.msg || ""];
          return tr(
            "",
            mono(new Date(e.time).toLocaleString(LOC())),
            et(
              n <= 3 ? false : null,
              ["Urgence", "Alerte", "Critique", "Erreur", "Avertissement", "Avis", "Info", "Détail"][n],
            ),
            m[1],
            m[2],
          );
        }),
        journal ? "Journal vide." : "Chargement…",
      ),
    1,
  ],
  noyau: [
    "Journaux",
    "Journal du noyau",
    () => (admin ? vueNoyau() : racine()),
    1,
    () => bt("Actualiser", "ny", () => chargerPage()),
  ],
  reglages: [
    "Système",
    "Réglages",
    (s) =>
      !admin
        ? racine()
        : h(
            "div",
            "grille",
            W(
              "Identité",
              "w6",
              DL([
                ["Nom du routeur", s.b.hostname || "?"],
                ["Fuseau horaire", sy ? (sy.zonename || sy.timezone || "UTC").replace(/_/g, " ") : "…"],
                ["Heure du routeur", (horloge() || {}).txt || "—"],
              ]),
              h("br"),
              bt("Modifier", "ri", editerIdentite),
            ),
            W(
              "Mot de passe de root",
              "w6",
              h("p", "", "Il ouvre cette console en administrateur, LuCI et SSH."),
              h("br"),
              bt("Changer le mot de passe", "rm", changerMdp),
            ),
            W(
              "Sauvegarde",
              "w6",
              h(
                "p",
                "",
                "Télécharge toute la configuration du routeur. Le fichier contient des mots de passe et des clés : garde-le en lieu sûr.",
              ),
              h("br"),
              bt("Télécharger la sauvegarde", "rs", sauvegarder),
              " ",
              bt("Restaurer", "re", restaurer),
            ),
            W(
              "Redémarrage",
              "w6",
              h("p", "", "Internet coupe pendant deux minutes environ."),
              h("br"),
              bt("Redémarrer le routeur", "rr", redemarrer),
            ),
            W(
              "Mise à jour d’OpenWrt",
              "w6",
              h(
                "p",
                "",
                "Version installée : " +
                  ((s.b.release || {}).version || "?") +
                  ". L’image est vérifiée avant l’installation.",
              ),
              h("br"),
              bt("Installer une image", "mj", majSysteme),
            ),
            W(
              "Remise à zéro",
              "w6",
              h("p", "", "Efface tous les réglages et revient à la configuration d’usine d’OpenWrt."),
              h("br"),
              bt("Remettre à zéro", "us", usine),
            ),
          ),
  ],
  services: [
    "Système",
    "Services",
    () =>
      !admin
        ? racine()
        : T(
            ["Service", "État", "Au démarrage", ""],
            Object.entries(rcs || {})
              .filter(([, v]) => "running" in v)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) =>
                tr(
                  "",
                  h("td", {}, k, SV[k] ? h("span", "sous", SV[k]) : null),
                  et(v.running ? true : null, v.running ? "En marche" : "À l’arrêt ou ponctuel"),
                  ESS.has(k)
                    ? "Essentiel"
                    : inter("v" + k, !!v.enabled, "Démarrer " + k + " avec le routeur", () =>
                        service(
                          k,
                          v.enabled ? "disable" : "enable",
                          k +
                            (v.enabled
                              ? " ne démarrera plus avec le routeur."
                              : " démarrera avec le routeur."),
                        ),
                      ),
                  bt("Redémarrer", "w" + k, () =>
                    panneau(
                      "Redémarrer « " + k + " » ?",
                      [
                        h(
                          "p",
                          "",
                          ESS.has(k)
                            ? "Ce service est essentiel : la connexion ou cette page peut couper un moment."
                            : "Le service s’arrête puis repart.",
                        ),
                      ],
                      "Redémarrer",
                      () => service(k, "restart", k + " a redémarré."),
                    ),
                  ),
                ),
              ),
            rcs ? "Aucun service." : raison("services"),
          ),
    1,
  ],
  logiciels: [
    "Système",
    "Logiciels",
    () => (admin ? vueLogiciels() : racine()),
    1,
    () =>
      admin &&
      h(
        "div",
        "act",
        bt("Chercher dans le catalogue", "cp", chercherPk, 1),
        bt("Mettre à jour la liste", "up", () => paquet("update", null, "La liste est à jour.")),
      ),
  ],
  taches: ["Système", "Tâches planifiées", () => (admin ? vueTaches() : racine())],
  ssh: ["Système", "Accès SSH", () => (admin ? vueSsh() : racine()), 0, 0, 0, ["dropbear"]],
  voyants: [
    "Système",
    "Voyants",
    () => (admin ? vueVoyants() : racine()),
    0,
    () => bt("Nouveau réglage", "nv", () => editerLed(), 1),
    0,
    ["system"],
  ],
  processus: [
    "Système",
    "Processus",
    () =>
      !admin
        ? racine()
        : T(
            ["PID", "Utilisateur", "Processeur", "Mémoire", "Commande"],
            (procs || [])
              .map((p) => [parseFloat(p["%CPU"]) || 0, p])
              .sort((a, b) => b[0] - a[0] || (+b[1].VSZ || 0) - (+a[1].VSZ || 0))
              .map(([, p]) => tr("", mono(p.PID), p.USER, mono(p["%CPU"]), mono(p["%MEM"]), p.COMMAND)),
            procs ? "Aucun processus." : raison("processus"),
          ),
    1,
  ],
  apropos: ["Système", "À propos", () => vueApropos()],
};
