/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Frame: menu, sign-in, refresh loop, demo mode.
 * FR: Cadre : menu, connexion, boucle de rafraîchissement, mode démo.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Everyday screens, always visible in the menu, in this order. Every other screen goes under Advanced settings.
// FR : Écrans du quotidien, toujours visibles dans le menu, dans cet ordre. Tous les autres vont sous Réglages avancés.
const QUOTIDIEN = ["carte", "appareils", "wifi", "invites", "horaires", "filtre", "vpn", "trafic", "diag"],
  ICONE = Object.fromEntries(QUOTIDIEN.map((k) => [k, k])),
  INTRO = {
    carte: "Ton réseau en direct : la source, le routeur et chaque appareil.",
    appareils: "Tout ce qui est sur ton réseau. Clique sur un nom pour voir les détails.",
    wifi: "Tes réseaux Wi-Fi, leurs mots de passe et leurs canaux.",
    invites: "Internet pour tes visiteurs, sans accès à tes appareils.",
    horaires: "Mets Internet en pause, ou coupe-le à heures fixes.",
    filtre: "Un seul réglage pour toute la maison, télés et téléphones compris.",
    vpn: "Retrouve ta maison de n’importe où, par un tunnel chiffré.",
    trafic: "Qui parle à qui en ce moment, et combien de données passent.",
    diag: "Trouve d’où vient une panne, puis va plus loin avec les outils réseau.",
    etat: "La santé du routeur : mémoire, stockage, débit et prises.",
    interfaces: "Les réseaux du routeur et leurs adresses.",
    vlan: "Sépare tes prises en réseaux distincts.",
    routes: "Les chemins que prend le trafic.",
    dns: "Les adresses données aux appareils et la traduction des noms.",
    regles: "Ce qui a le droit de passer, et dans quel sens.",
    redir: "Rends un appareil de la maison joignable depuis Internet.",
    zones: "Des groupes de réseaux qui partagent les mêmes règles.",
    nat: "Change l’adresse de sortie d’un trafic précis.",
    groupes: "Une liste d’adresses réutilisable dans tes règles.",
    blocage: "Le message affiché quand Internet est coupé.",
    terminal: "Ouvre une session SSH sans quitter la page.",
    reglages: "Nom, mot de passe, sauvegarde, redémarrage et mise à jour.",
  },
  // EN: Everyday screens that people also look for in an advanced group: a second entry, after the given screen.
  // FR : Écrans du quotidien que l’on cherche aussi dans un groupe avancé : une deuxième entrée, après l’écran indiqué.
  AUSSI = { interfaces: "wifi" },
  ouverts = (() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("maison-menu") || "[]"));
    } catch (e) {
      return new Set();
    }
  })();
// EN: Two-level menu. Open groups are remembered in this browser. Going to a screen opens its group (entree), but any group can be folded, even that one.
// FR : Menu à deux niveaux. Les groupes ouverts sont retenus dans ce navigateur. Aller à un écran ouvre son groupe (entree), mais chacun peut être replié, même celui-là.
function menu(entree) {
  const b = (k, n, sansIcone) =>
      h(
        "button",
        { type: "button", "aria-current": k === page ? "page" : null, on: () => aller(k) },
        ICONE[k] && !sansIcone ? ico(ICONE[k]) : null,
        n,
      ),
    g = {};
  for (const [k, v] of Object.entries(V))
    if (!ICONE[k]) (g[v[0]] = g[v[0]] || []).push(k, ...(AUSSI[k] ? [AUSSI[k]] : []));
  if (entree) for (const [t, l] of Object.entries(g)) if (l.includes(page) && !ICONE[page]) ouverts.add(t);
  const groupe = ([t, l]) => {
    const on = ouverts.has(t);
    return [
      h(
        "button",
        {
          class: "grp" + (!on && l.includes(page) && !ICONE[page] ? " ici" : ""),
          type: "button",
          "aria-expanded": String(on),
          on: () => {
            ouverts[on ? "delete" : "add"](t);
            try {
              localStorage.setItem("maison-menu", JSON.stringify([...ouverts]));
            } catch (e) {}
            menu();
            const z = [...document.querySelectorAll("#nl .grp")].find((x) => x.textContent === _(t));
            if (z) z.focus();
          },
        },
        t,
      ),
      ...(on ? l.map((k) => b(k, V[k][1], 1)) : []),
    ];
  };
  const dl = document.querySelector("#nl details"),
    dansLuci = page.startsWith("luci/"),
    ouvert = dansLuci && entree ? true : dl ? dl.open : dansLuci,
    L = luciMenu || [];
  $("nav").replaceChildren(
    h(
      "div",
      { id: "nl" },
      h("h2", "", "Au quotidien"),
      QUOTIDIEN.map((k) => b(k, V[k][1])),
      h("h2", "", "Réglages avancés"),
      Object.entries(g).flatMap(groupe),
      L.length
        ? h(
            "details",
            { open: ouvert },
            h("summary", "", "LuCI avancé"),
            h("p", { class: "note" }, "Les menus d’origine d’OpenWrt."),
            ...L.flatMap(([t, l]) => [h("h2", "", t), ...l.map(([p, n]) => b("luci/" + p, n))]),
          )
        : null,
    ),
  );
}
function aller(k) {
  page = k;
  $("q").value = "";
  $("nav").classList.remove("ouvert");
  $("burger").setAttribute("aria-expanded", "false");
  menu(true);
  document.querySelector("#app > main").scrollTop = 0;
  dessiner();
  boucle();
  if (admin) chargerPage();
}
function dessiner() {
  if (!S) return;
  const v = vue(page);
  if (v[5] && rendu === page) return;
  rendu = page;
  $("terms").hidden = page !== "terminal" || !TERMS.length;
  const f = document.activeElement && document.activeElement.dataset.k,
    sc = document.querySelector("#vue .tab"),
    x = sc ? sc.scrollLeft : 0;
  $("h").textContent = _(v[1]);
  $("intro").textContent = _(INTRO[page] || "");
  $("q").hidden = !v[3];
  $("actions").replaceChildren(...[v[4] && v[4]()].filter(Boolean));
  $("vue").replaceChildren(...[v[2](S)].flat().filter((z) => z != null));
  const n = document.querySelector("#vue .tab");
  if (n) n.scrollLeft = x;
  if (f) {
    const e = [...document.querySelectorAll("[data-k]")].find((z) => z.dataset.k === f);
    if (e) e.focus();
  }
}
function sortir(m) {
  [...TERMS].forEach(fermerTerm);
  gen++;
  clearTimeout(timer);
  if (sid && !demo) {
    brut([["session", "destroy", {}]]).catch(() => {});
    if (admin) fetch("/cgi-bin/luci/admin/logout", { cache: "no-store" }).catch(() => {});
  }
  sid = "";
  demo = null;
  admin = false;
  S = ct = fw = wl = journal = ma = sy = vp = dh = rcs = procs = null;
  C = {};
  X = {};
  E = {};
  luciMenu = null;
  rendu = "";
  prev = {};
  hist = [];
  tct = 0;
  page = "carte";
  try {
    sessionStorage.removeItem("maison-sid");
  } catch (e) {}
  if ($("dlg").open) $("dlg").close();
  if ($("pal").open) $("pal").close();
  $("app").hidden = true;
  $("entree").hidden = false;
  $("msg").textContent = _(m || "");
}
async function boucle() {
  clearTimeout(timer);
  if (occupe) return;
  const moi = ++gen,
    neuf = $("app").hidden;
  if (!document.hidden || neuf)
    try {
      if (neuf) {
        const [a] = await lireN([
          ["session", "access", { scope: "uci", object: "firewall", function: "write" }],
        ]);
        admin = !!(a && a.access);
      }
      const s = await lire();
      if (moi !== gen) return;
      S = s;
      $("nom").textContent = (s.b.hostname || "Routeur") + ", " + (s.b.model || "");
      $("frais").textContent = _(
        demo ? "Démo, données fictives" : "À jour à " + new Date().toLocaleTimeString(LOC()),
      );
      $("net").textContent = _(s.net ? "Internet connecté" : "Pas d’Internet");
      $("net").className = "pastille" + (s.net ? "" : " mal");
      $("role").textContent = _(admin ? "Administrateur" : "Lecture seule");
      $("role").className = "role" + (admin ? " adm" : "");
      $("entree").hidden = true;
      $("app").hidden = false;
      if (neuf) {
        menu();
        chargerMenu();
      }
      dessiner();
    } catch (e) {
      if (moi !== gen) return;
      if (e instanceof Refus) return sortir("Session expirée. Reconnecte-toi.");
      console.error(e);
      if (neuf) return sortir("Le routeur ne répond pas. Vérifie que tu es sur son réseau.");
      $("frais").textContent = _("Le routeur ne répond pas, nouvel essai…");
    }
  if (moi === gen) timer = setTimeout(boucle, page.startsWith("luci/") ? 20000 : 4000);
}
$("f").onsubmit = async (e) => {
  e.preventDefault();
  $("msg").textContent = "";
  try {
    const [r] = await lireN([
        ["session", "login", { username: $("u").value.trim(), password: $("p").value }, NUL],
      ]),
      mdp = $("p").value;
    $("p").value = "";
    if (!r || !r.ubus_rpc_session) {
      $("msg").textContent = _("Compte ou mot de passe incorrect.");
      return;
    }
    sid = r.ubus_rpc_session;
    try {
      sessionStorage.setItem("maison-sid", sid);
    } catch (x) {}
    const [a] = await lireN([["session", "access", { scope: "uci", object: "firewall", function: "write" }]]);
    if (a && a.access) await ouvrirLuci($("u").value.trim(), mdp);
    boucle();
  } catch (x) {
    $("msg").textContent = _("Le routeur ne répond pas. Vérifie que tu es sur son réseau.");
  }
};
$("out").onclick = () => sortir();
$("bt").onclick = themes;
document.querySelectorAll(".lg").forEach(
  (b) =>
    (b.onclick = () => {
      try {
        localStorage.setItem("maison-langue", langue === "fr" ? "en" : "fr");
      } catch (e) {}
      location.reload();
    }),
);
document.documentElement.lang = langue;
document.title = _(document.title);
if (langue !== "fr") {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());)
    if (n.parentElement.tagName !== "SCRIPT" && n.data.trim())
      n.data = n.data.replace(n.data.trim(), _(n.data.trim()));
  document
    .querySelectorAll("[placeholder],[aria-label]")
    .forEach((e) =>
      ["placeholder", "aria-label"].forEach(
        (a) => e.hasAttribute(a) && e.setAttribute(a, _(e.getAttribute(a))),
      ),
    );
  document.querySelectorAll(".lg").forEach((b) => {
    b.textContent = "Français";
    b.lang = "fr";
  });
}
$("q").oninput = dessiner;
$("burger").onclick = () => $("burger").setAttribute("aria-expanded", $("nav").classList.toggle("ouvert"));
$("demo").onclick = () => {
  sortir();
  demo = faux();
  boucle();
};
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("app").hidden) boucle();
});
function faux() {
  const cle = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  let r = 5e8,
    x = 9e7;
  const A = (v) => ({ code: 0, v }),
    F = [
      { ".type": "zone", name: "lan", network: ["lan"] },
      { ".type": "zone", name: "wan", masq: "1", network: ["wan", "wwan"] },
      { ".type": "forwarding", src: "lan", dest: "wan" },
      { ".type": "rule", name: "Allow-Ping", src: "wan", proto: "icmp", target: "ACCEPT" },
      {
        ".type": "rule",
        name: "Allow-DHCP-Renew",
        src: "wan",
        proto: "udp",
        dest_port: "68",
        target: "ACCEPT",
      },
      {
        ".type": "rule",
        name: "Allow-ISAKMP",
        src: "wan",
        dest: "lan",
        proto: "udp",
        dest_port: "500",
        target: "ACCEPT",
      },
    ].map((z, i) => ({ ".name": "cfg0" + i, ".index": i, ...z })),
    R = [
      { ".name": "radio0", ".type": "wifi-device", band: "2g" },
      { ".name": "radio1", ".type": "wifi-device", band: "5g" },
      {
        ".name": "default_radio1",
        ".type": "wifi-iface",
        device: "radio1",
        mode: "ap",
        ssid: "Maison",
        network: "lan",
        encryption: "sae-mixed",
      },
    ],
    C = {
      maison_ssh: [
        {
          ".name": "s1",
          ".type": "session",
          name: "Switch du bureau",
          host: "192.168.1.2",
          port: "22",
          user: "admin",
          legacy: "1",
        },
      ],
      dropbear: [{ ".name": "d", ".type": "dropbear", Port: "22" }],
      firewall: F,
      wireless: R,
      network: [
        { ".name": "wan", ".type": "interface", proto: "dhcp", device: "wan" },
        { ".name": "wwan", ".type": "interface", proto: "dhcp" },
        {
          ".name": "pt",
          ".type": "device",
          name: "br-lan",
          type: "bridge",
          ports: ["lan1", "lan2", "lan3", "lan4"],
        },
        { ".name": "lan", ".type": "interface", proto: "static", device: "br-lan.1", ipaddr: "192.168.1.1" },
        {
          ".name": "vlan_lan",
          ".type": "bridge-vlan",
          device: "br-lan",
          vlan: "1",
          ports: ["lan2:u*", "lan3:u*", "lan4:u*"],
        },
        {
          ".name": "vlan_10",
          ".type": "bridge-vlan",
          device: "br-lan",
          vlan: "10",
          ports: ["lan1:u*", "lan4:t"],
        },
        {
          ".name": "cameras",
          ".type": "interface",
          proto: "static",
          device: "br-lan.10",
          ipaddr: "192.168.10.1",
        },
      ],
      dhcp: [
        { ".name": "cfgdns", ".type": "dnsmasq", domain: "lan" },
        { ".name": "lan", ".type": "dhcp", start: "100", limit: "150", leasetime: "12h" },
      ],
      system: [
        {
          ".name": "sys",
          ".type": "system",
          zonename: "America/Toronto",
          timezone: "EST5EDT,M3.2.0,M11.1.0",
        },
      ],
      maison: [
        {
          ".name": "horaire_d",
          ".type": "horaire",
          name: "Tablette",
          mac: "02:00:00:00:00:03",
          start: "20:30",
          stop: "07:00",
          days: ["1", "2", "3", "4", "5", "6", "7"],
        },
      ],
    },
    N = C.network,
    on = () => R[1].disabled !== "1";
  return ([o, m, a]) => {
    a = a || {};
    const k = o + "." + m,
      d = a.device,
      c = C[a.config];
    if (o === "uci") {
      if (!c) return A({});
      if (m === "get")
        return A(
          a.section
            ? { values: c.find((z) => z[".name"] === a.section) }
            : { values: Object.fromEntries(c.map((z) => [z[".name"], { ...z }])) },
        );
      if (m === "set")
        Object.assign(
          c.find((z) => z[".name"] === a.section),
          a.values,
        );
      if (m === "add") c.push({ ".name": a.name, ".type": a.type, ".index": 99, ...a.values });
      if (m === "delete" && a.options)
        a.options.forEach((q) => delete c.find((z) => z[".name"] === a.section)[q]);
      else if (m === "delete")
        c.splice(
          c.findIndex((z) => z[".name"] === a.section),
          1,
        );
      return A({});
    }
    const p = (n, c, e) => [n, { name: n, link: { carrier: c, speed: c ? 1000 : -1 }, ...e }],
      W = {
        "phy0-sta0": {
          phy: "phy0",
          ssid: "Box-du-salon",
          mode: "Client",
          frequency: 2437,
          channel: 6,
          signal: -53,
          encryption: { enabled: true, wpa: [2] },
        },
        "phy1-ap0": {
          phy: "phy1",
          ssid: R[2].ssid,
          mode: "Master",
          frequency: 5180,
          channel: 36,
          encryption: { enabled: true, wpa: [2, 3] },
        },
      };
    switch (k) {
      case "iwinfo.freqlist":
        return A({
          results: (d === "radio0" ? [1, 6, 11] : [36, 40, 44, 48, 149]).map((q) => ({
            channel: q,
            mhz: d === "radio0" ? 2407 + 5 * q : 5000 + 5 * q,
          })),
        });
      case "iwinfo.txpowerlist":
        return A({ results: [5, 10, 15, 20, 23].map((q) => ({ dbm: q })) });
      case "iwinfo.scan":
        return A({
          results: [
            { ssid: "Box-du-salon", channel: 6, signal: -53, encryption: { enabled: true, wpa: [2] } },
            { ssid: "Voisin", channel: 11, signal: -74, encryption: { enabled: true, wpa: [2, 3] } },
          ],
        });
      case "luci.getLEDs":
        return A({ "green:lan": {}, "green:wan": {} });
      case "file.read":
        return A({
          data: a.path.includes("rc.local")
            ? "exit 0\n"
            : a.path.includes("cron")
              ? "0 4 * * 1 reboot\n"
              : "",
        });
      case "file.write":
        return A({});
      case "rc.list":
        return A({
          cron: { enabled: true, running: false },
          dnsmasq: { enabled: true, running: true },
          dropbear: { enabled: true, running: true },
          maison: { enabled: true, running: true },
        });
      case "rc.init":
      case "luci.setPassword":
      case "system.reboot":
        return A({ result: true });
      case "luci.getProcessList":
        return A({
          result: [
            {
              PID: "1563",
              USER: "network",
              "%CPU": "0%",
              "%MEM": "3%",
              VSZ: "3720",
              COMMAND: "/usr/sbin/hostapd",
            },
            {
              PID: "1801",
              USER: "root",
              "%CPU": "1%",
              "%MEM": "2%",
              VSZ: "2100",
              COMMAND: "/usr/sbin/uhttpd",
            },
          ],
        });
      case "luci.getTimezones":
        return A({
          result: { UTC: { tzstring: "UTC0" }, "America/Toronto": { tzstring: "EST5EDT,M3.2.0,M11.1.0" } },
        });
      case "file.exec":
        if (/maison\/maj$/.test(a.command))
          return A({
            code: 0,
            stdout: JSON.stringify(
              {
                verifier: { version: VERSION },
                installer: { ok: 1 },
              }[a.params[0]] || { etape: "fini" },
            ),
          });
        return A({
          code: 0,
          stdout: /dmesg/.test(a.command)
            ? "<6>[    0.000000] Linux version 6.12.122"
            : /apk/.test(a.command)
              ? "nano-8.7-r1 - Éditeur de texte"
              : "Résultat fictif : 4 paquets envoyés, 4 reçus",
        });
      case "network.get_proto_handlers":
        return A({ wireguard: {} });
      case "luci.wireguard.getWgInstances":
        return A({
          vpn: {
            public_key: cle(),
            // EN: made-up traffic, the first device looks connected. FR : trafic fictif, le premier appareil paraît connecté.
            peers: C.network
              .filter((z) => z[".type"] === "wireguard_vpn")
              .slice(0, 1)
              .map((z) => ({
                public_key: z.public_key,
                latest_handshake: Math.floor(Date.now() / 1000) - 25,
                transfer_rx: 48300000,
                transfer_tx: 612000000,
              })),
          },
        });
      case "luci.wireguard.generateKeyPair":
        return A({ keys: { priv: cle(), pub: cle() } });
      case "luci.wireguard.generatePsk":
        return A({ psk: cle() });
      case "network.interface.renew":
        return A({});
      case "session.access":
        return A({ access: true });
      case "system.board":
        return A({
          hostname: "OpenWrt",
          model: "TP-Link Archer AX23 v1",
          kernel: "6.12.122",
          release: { version: "25.12.7" },
        });
      case "system.info":
        return A({
          uptime: 93840,
          load: [8200, 0, 0],
          memory: { total: 121536512, available: 37437440 },
          root: { total: 7872, avail: 7490 },
        });
      case "network.interface.dump":
        return A({
          interface: [
            {
              interface: "lan",
              up: true,
              proto: "static",
              l3_device: "br-lan",
              "ipv4-address": [{ address: "192.168.1.1", mask: 24 }],
              route: [],
            },
            {
              interface: "cameras",
              up: true,
              proto: "static",
              device: "br-lan.10",
              l3_device: "br-lan.10",
              "ipv4-address": [{ address: "192.168.10.1", mask: 24 }],
              route: [],
            },
            { interface: "wan", up: false, proto: N[0].proto },
            {
              interface: "wwan",
              up: true,
              proto: N[1].proto,
              l3_device: "phy0-sta0",
              "ipv4-address": [{ address: N[1].ipaddr || "192.168.2.40", mask: 24 }],
              route: [{ target: "0.0.0.0", mask: 0, nexthop: "192.168.2.1" }],
            },
            ...(N.some((q) => q[".name"] === "vpn")
              ? [
                  {
                    interface: "vpn",
                    up: true,
                    proto: "wireguard",
                    l3_device: "vpn",
                    "ipv4-address": [{ address: "10.66.0.1", mask: 24 }],
                  },
                ]
              : []),
          ],
        });
      case "luci-rpc.getNetworkDevices":
        r += Math.random() * 9e6;
        x += Math.random() * 2e6;
        return A(
          Object.fromEntries([
            p("wan", false),
            p("lan1", false, { master: "br-lan" }),
            p("lan2", true, { master: "br-lan" }),
            p("lan3", true, { master: "br-lan" }),
            p("lan4", false, { master: "br-lan" }),
            p("br-lan", true, { bridge: true, stats: { rx_bytes: x, tx_bytes: r } }),
            p("phy0-sta0", true, { wireless: true, stats: { rx_bytes: r, tx_bytes: x } }),
            ...(on() ? [p("phy1-ap0", true, { wireless: true, master: "br-lan" })] : []),
          ]),
        );
      case "luci-rpc.getDHCPLeases":
        return A({
          dhcp_leases: [
            ["PC-bureau", 160, 1],
            ["Imprimante-3D", 121, 2],
            ["Tablette", 134, 3],
            ["Telephone-Lea", 141, 4],
            ["Portable-Marc", 142, 5],
            ["Tele-salon", 150, 6],
            ["NAS", 20, 7],
            ["Camera-entree", 151, 8],
          ].map((z) => ({ hostname: z[0], ipaddr: "192.168.1." + z[1], macaddr: "02:00:00:00:00:0" + z[2] })),
        });
      case "iwinfo.info":
        return A(
          W[d] || {
            phy: d === "radio0" ? "phy0" : "phy1",
            hwmodes: d === "radio0" ? ["n", "ax"] : ["ac", "ax"],
            hardware: { name: "MediaTek MT7915E" },
          },
        );
      case "iwinfo.assoclist":
        return A({ results: d === "phy1-ap0" ? [3, 4, 5].map((q) => ({ mac: "02:00:00:00:00:0" + q, signal: -50 - 4 * q })) : [] });
      case "luci.getConntrackList":
        return A({
          result: [
            [160, "203.0.113.10", 443, 48e6],
            [160, "198.51.100.7", 443, 9e6],
            [121, "203.0.113.55", 8883, 2e6],
            [134, "198.51.100.80", 443, 21e6],
            [134, "192.168.1.1", 53, 4000],
            [141, "198.51.100.23", 443, 7e6],
            [142, "203.0.113.77", 443, 12e6],
            [150, "203.0.113.90", 443, 36e6],
            [20, "203.0.113.12", 443, 3e6],
          ].map((z) => ({
            src: "192.168.1." + z[0],
            dst: z[1],
            dport: z[2],
            bytes: z[3],
            layer4: z[2] === 53 ? "udp" : "tcp",
            timeout: 120,
          })),
        });
      case "log.read":
        return A({
          log: [
            "dnsmasq-dhcp[1]: DHCPACK(br-lan) 192.168.1.134 Tablette",
            "netifd: Interface 'wwan' is now up",
            "dispatcher.uc: luci: accepted login on / for root",
          ].map((q, i) => ({ msg: q, priority: i === 1 ? 29 : 30, time: Date.now() - 6e4 * (3 - i) })),
        });
    }
    return { code: 3 };
  };
}
// EN: No router on GitHub Pages: the demo opens by itself.
// FR : Pas de routeur sur GitHub Pages : la démo s’ouvre seule.
if (/\.github\.io$/.test(location.hostname)) $("demo").click();
else if (sid) boucle();
try {
  const v = sessionStorage.getItem("maison-maj");
  if (v) {
    sessionStorage.removeItem("maison-maj");
    if (v === VERSION) dire("Maison " + v + " est installée. Reconnecte-toi.", 15000);
  }
} catch (e) {}
