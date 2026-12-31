/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: WireGuard VPN and QR code generator.
 * FR: VPN WireGuard et générateur de code QR.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const RV = "10.66.0.",
  cfgVpn = () => (ma || []).find((z) => z[".name"] === "vpn") || {},
  pairs = () => vp.net.filter((z) => z[".type"] === "wireguard_vpn");
function vueVpn() {
  if (!admin) return h("p", "", "Connecte-toi avec root pour voir et régler le VPN.");
  if (!vp) return h("p", "doux", "Chargement…");
  if (!vp.pret)
    return h(
      "div",
      "bloc",
      h("h2", "", vp.outil ? "Redémarre le routeur" : "WireGuard n’est pas installé"),
      h(
        "p",
        "",
        vp.outil
          ? "WireGuard est installé, mais il ne sera prêt qu’après un redémarrage."
          : "Lance cette commande dans PowerShell, puis attends deux minutes. Internet va couper pendant le redémarrage.",
      ),
      vp.outil
        ? null
        : h(
            "pre",
            "",
            "ssh root@" + location.hostname + ' "' + cmdPk("luci-proto-wireguard") + ' && reboot"',
          ),
    );
  const i = vp.net.find((z) => z[".name"] === "vpn"),
    c = cfgVpn();
  if (!i)
    return h(
      "div",
      {},
      h(
        "div",
        "bloc",
        h("h2", "", "Accède à ton réseau de partout"),
        h(
          "p",
          "",
          "Ton téléphone ou ton portable rejoint la maison par un tunnel chiffré, et navigue avec sa connexion.",
        ),
        bt("Créer le VPN", "cv", creerVpn, 1),
      ),
      derriere("le port du VPN", "51820"),
    );
  const port = i.listen_port || "51820";
  return h(
    "div",
    {},
    h(
      "div",
      "w",
      h("h2", "", "Serveur"),
      h(
        "div",
        "",
        DL([
          [
            "État",
            et(
              S.n.some((z) => z.interface === "vpn" && z.up),
              S.n.some((z) => z.interface === "vpn" && z.up) ? "Actif" : "Arrêté",
            ),
          ],
          ["Adresse à joindre", (c.endpoint || "À régler") + ":" + port],
          ["Réseau du VPN", RV + "0/24"],
        ]),
        h("br"),
        bt("Changer l’adresse", "ca", adresseVpn),
        " ",
        bt("Supprimer le VPN", "sv", supprimerVpn),
      ),
    ),
    h("br"),
    T(
      ["Appareil", "Adresse VPN", "Dernière connexion", "Reçu", "Envoyé", ""],
      pairs().map((p) => {
        const e = vp.etat.find((z) => z.public_key === p.public_key) || {},
          t = +e.latest_handshake || 0,
          a = t ? Date.now() / 1000 - t : 0;
        return tr(
          "",
          p.description || "Sans nom",
          mono(liste(p.allowed_ips).join(", ")),
          t ? et(a < 180, a < 180 ? "Connecté" : "Il y a " + dur(a)) : "Jamais",
          mono(oct(+e.transfer_rx || 0)),
          mono(oct(+e.transfer_tx || 0)),
          bt("Supprimer", "s" + p[".name"], () => supprimerPair(p)),
        );
      }),
      "Aucun appareil. Ajoute ton téléphone pour commencer.",
    ),
    h("br"),
    derriere("le port du VPN", port),
  );
}
const renouer = () => ordre("network.interface", "renew", { interface: "vpn" });
const hoteOk = (a) => v4(a) || /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(a),
  champHote = (v) =>
    txt(v || "", { placeholder: "maison.exemple.net ou adresse IP publique", required: true }),
  aideHote =
    "L’adresse publique de ta connexion, ou un nom de DNS dynamique. Si elle change souvent, préfère le nom.",
  mauvais = "Écris un nom de domaine ou une adresse IPv4 publique, sans http ni port.",
  hoteErr = (a) =>
    !hoteOk(a)
      ? mauvais
      : v4(a) && prive(a)
        ? "Cette adresse est privée : elle ne marche pas depuis l’extérieur."
        : "";
function creerVpn() {
  const e = champHote(),
    p = h("input", { type: "number", min: 1024, max: 65535, value: 51820 }),
    go = async () => {
      const [k, f] = await lireN([
          ["luci.wireguard", "generateKeyPair"],
          ["uci", "get", { config: "firewall" }],
        ]),
        z = f && Object.values(f.values).find((q) => q[".type"] === "zone" && q.name === "lan");
      if (!k || !k.keys || !/^[A-Za-z0-9+/]{43}=$/.test(k.keys.priv) || !z)
        return dire("Impossible de créer les clés du VPN.");
      if (
        S.n.some((q) =>
          (q["ipv4-address"] || []).some((b) => memeRes(b.address, RV + "0", Math.min(24, b.mask))),
        )
      )
        return dire("La plage 10.66.0.0/24 est déjà utilisée sur ton réseau.");
      return appliquer(
        "network",
        [
          [
            "add",
            {
              type: "interface",
              name: "vpn",
              values: {
                proto: "wireguard",
                private_key: k.keys.priv,
                listen_port: String(+p.value),
                addresses: [RV + "1/24"],
              },
            },
          ],
          [
            "set",
            {
              config: "firewall",
              section: z[".name"],
              values: { network: [...new Set([...liste(z.network), "vpn"])] },
            },
          ],
          [
            "add",
            {
              config: "firewall",
              type: "rule",
              name: "vpn_entree",
              values: {
                name: "VPN WireGuard",
                src: "wan",
                proto: ["udp"],
                dest_port: String(+p.value),
                target: "ACCEPT",
                enabled: "1",
              },
            },
          ],
          ["add", { config: "maison", type: "vpn", name: "vpn", values: { endpoint: e.value.trim() } }],
        ],
        "VPN créé. Ajoute maintenant un appareil.",
      );
    };
  go.verifie = () =>
    hoteErr(e.value.trim()) ||
    (+p.value >= 1024 && +p.value < 65536 ? "" : "Le port doit être entre 1024 et 65535.");
  panneau(
    "Créer le VPN",
    [
      champ("Adresse publique", e, aideHote),
      champ("Port UDP", p),
      h("p", "doux", "Les appareils du VPN auront accès à ton réseau local et à Internet."),
    ],
    "Créer le VPN",
    go,
  );
}
function adresseVpn() {
  const e = champHote(cfgVpn().endpoint),
    go = () =>
      appliquer(
        "maison",
        [
          cfgVpn()[".name"]
            ? ["set", { section: "vpn", values: { endpoint: e.value.trim() } }]
            : ["add", { type: "vpn", name: "vpn", values: { endpoint: e.value.trim() } }],
        ],
        "Adresse changée. Les appareils déjà ajoutés gardent l’ancienne.",
      );
  go.verifie = () => hoteErr(e.value.trim());
  panneau("Adresse publique", [champ("Adresse publique", e, aideHote)], "Enregistrer", go);
}
function ajouterPair() {
  const c = cfgVpn(),
    i = vp.net.find((z) => z[".name"] === "vpn");
  if (!c.endpoint) return adresseVpn();
  const n = txt("", { maxlength: 40, required: true, placeholder: "Mon téléphone" }),
    m = choix(
      [
        ["tout", "Tout Internet et la maison"],
        ["maison", "Seulement la maison"],
      ],
      "tout",
    ),
    pris = new Set(pairs().flatMap((p) => liste(p.allowed_ips).map((a) => a.split("/")[0])));
  const go = async () => {
    let k = 2;
    while (pris.has(RV + k) && k < 255) k++;
    if (k > 254) return dire("Le VPN est plein.");
    const [a, b, d] = await lireN([
        ["luci.wireguard", "generateKeyPair"],
        ["luci.wireguard", "generatePsk"],
        ["luci.wireguard", "getWgInstances"],
      ]),
      pub = d && d.vpn && d.vpn.public_key,
      l = S.ip(S.lan);
    if (!a || !b || !a.keys.priv || !b.psk || !pub || !l)
      return dire("Le VPN ne répond pas encore. Attends quelques secondes et réessaie.");
    const lan =
        [24, 16, 8, 0]
          .map(
            (q) =>
              Math.floor((Math.floor(ipn(l.address) / 2 ** (32 - l.mask)) * 2 ** (32 - l.mask)) / 2 ** q) %
              256,
          )
          .join(".") +
        "/" +
        l.mask,
      nom = propre(n.value),
      conf = [
        "[Interface]",
        "PrivateKey = " + a.keys.priv,
        "Address = " + RV + k + "/32",
        "DNS = " + l.address,
        "",
        "[Peer]",
        "PublicKey = " + pub,
        "PresharedKey = " + b.psk,
        "AllowedIPs = " + (m.value === "tout" ? "0.0.0.0/0, ::/0" : lan + ", " + RV + "0/24"),
        "Endpoint = " + c.endpoint + ":" + (i.listen_port || "51820"),
        "PersistentKeepalive = 25",
        "",
      ].join("\n");
    if (
      await appliquer(
        "network",
        [
          [
            "add",
            {
              type: "wireguard_vpn",
              name: alea("pair_"),
              values: {
                description: nom,
                public_key: a.keys.pub,
                preshared_key: b.psk,
                allowed_ips: [RV + k + "/32"],
              },
            },
          ],
        ],
        "« " + nom + " » ajouté.",
        renouer,
      )
    )
      montrerQr(nom, conf);
  };
  go.verifie = () => (propre(n.value) ? "" : "Donne un nom à l’appareil.");
  panneau(
    "Ajouter un appareil",
    [champ("Nom", n), champ("Faire passer par le VPN", m)],
    "Créer le code QR",
    go,
  );
}
function montrerQr(nom, conf) {
  const t = h("textarea", { readonly: true, "aria-label": "Configuration" });
  t.value = conf;
  $("dlg").replaceChildren(
    h(
      "form",
      { method: "dialog" },
      h("h2", { id: "dt" }, nom),
      h("p", "", "Dans l’application WireGuard, touche + puis « Scanner un code QR »."),
      dessinQr(conf),
      h("details", {}, h("summary", "", "Configuration en texte, pour un ordinateur"), t),
      h("p", "err", "Ce code contient une clé secrète et ne sera plus affiché. Ne le partage pas."),
      h("div", "act", h("button", "b", "J’ai terminé")),
    ),
  );
  $("dlg").showModal();
}
function supprimerPair(p) {
  panneau(
    "Supprimer « " + (p.description || "cet appareil") + " » ?",
    [h("p", "", "Il ne pourra plus se connecter au VPN.")],
    "Supprimer",
    () => appliquer("network", [["delete", { section: p[".name"] }]], "Appareil supprimé du VPN.", renouer),
    true,
  );
}
function supprimerVpn() {
  panneau(
    "Supprimer le VPN ?",
    [
      h(
        "p",
        "",
        "Tous les appareils ajoutés perdront leur accès. Il faudra scanner de nouveaux codes si tu le recrées.",
      ),
    ],
    "Supprimer le VPN",
    async () => {
      const [f] = await lireN([["uci", "get", { config: "firewall" }]]);
      if (!f) return dire("Pare-feu illisible.");
      const F = Object.values(f.values),
        z = F.find((q) => q[".type"] === "zone" && liste(q.network).includes("vpn"));
      return appliquer(
        "network",
        [
          ...pairs().map((p) => ["delete", { section: p[".name"] }]),
          ["delete", { section: "vpn" }],
          ...(z
            ? [
                [
                  "set",
                  {
                    config: "firewall",
                    section: z[".name"],
                    values: { network: liste(z.network).filter((q) => q !== "vpn") },
                  },
                ],
              ]
            : []),
          ...(F.some((q) => q[".name"] === "vpn_entree")
            ? [["delete", { config: "firewall", section: "vpn_entree" }]]
            : []),
          ...(cfgVpn()[".name"] ? [["delete", { config: "maison", section: "vpn" }]] : []),
        ],
        "VPN supprimé.",
      );
    },
    true,
  );
}
// Code QR, mode octets, correction L, versions 1 à 20.
function qr(texte) {
  const D = [...new TextEncoder().encode(texte)],
    EC = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28],
    NB = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8];
  const brutN = (v) => {
    let r = (16 * v + 128) * v + 64;
    if (v > 1) {
      const a = Math.floor(v / 7) + 2;
      r -= (25 * a - 10) * a - 55;
      if (v > 6) r -= 36;
    }
    return r;
  };
  let v = 1,
    cap;
  for (; ; v++) {
    if (v > 20) throw Error("Texte trop long");
    cap = (brutN(v) >> 3) - EC[v - 1] * NB[v - 1];
    if (D.length + (v < 10 ? 2 : 3) <= cap) break;
  }
  const bits = [],
    P = (x, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1);
    };
  P(4, 4);
  P(D.length, v < 10 ? 8 : 16);
  D.forEach((x) => P(x, 8));
  P(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let p = 236; bits.length < cap * 8; p ^= 253) P(p, 8);
  const oc = [];
  for (let i = 0; i < bits.length; i += 8) oc.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  const mul = (x, y) => {
      let z = 0;
      for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 285);
        z ^= ((y >>> i) & 1) * x;
      }
      return z;
    },
    e = EC[v - 1],
    n = NB[v - 1],
    G = Array(e).fill(0);
  G[e - 1] = 1;
  for (let i = 0, q = 1; i < e; i++, q = mul(q, 2))
    for (let j = 0; j < e; j++) {
      G[j] = mul(G[j], q);
      if (j + 1 < e) G[j] ^= G[j + 1];
    }
  const tot = brutN(v) >> 3,
    court = n - (tot % n),
    lon = Math.floor(tot / n) - e,
    B = [];
  for (let i = 0, k = 0; i < n; i++) {
    const d = oc.slice(k, (k += lon + (i < court ? 0 : 1))),
      r = Array(e).fill(0);
    for (const b of d) {
      const f = b ^ r.shift();
      r.push(0);
      G.forEach((c, j) => (r[j] ^= mul(c, f)));
    }
    B.push([d, r]);
  }
  const S0 = [];
  for (let i = 0; i <= lon; i++) B.forEach(([d]) => i < d.length && S0.push(d[i]));
  for (let i = 0; i < e; i++) B.forEach(([, r]) => S0.push(r[i]));
  const N = v * 4 + 17,
    M = Array.from({ length: N }, () => Array(N).fill(0)),
    F = Array.from({ length: N }, () => Array(N).fill(0)),
    set = (x, y, c) => {
      M[y][x] = c ? 1 : 0;
      F[y][x] = 1;
    };
  for (let i = 0; i < N; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [N - 4, 3],
    [3, N - 4],
  ])
    for (let y = -4; y < 5; y++)
      for (let x = -4; x < 5; x++) {
        const d = Math.max(Math.abs(x), Math.abs(y)),
          X = cx + x,
          Y = cy + y;
        if (X >= 0 && X < N && Y >= 0 && Y < N) set(X, Y, d !== 2 && d !== 4);
      }
  if (v > 1) {
    const k = Math.floor(v / 7) + 2,
      st = Math.ceil((v * 4 + 4) / (k * 2 - 2)) * 2,
      A = [6];
    for (let p = N - 7; A.length < k; p -= st) A.splice(1, 0, p);
    A.forEach((y, i) =>
      A.forEach((x, j) => {
        if (!((i === 0 && j === 0) || (i === 0 && j === k - 1) || (i === k - 1 && j === 0)))
          for (let a = -2; a < 3; a++)
            for (let b = -2; b < 3; b++) set(x + b, y + a, Math.max(Math.abs(a), Math.abs(b)) !== 1);
      }),
    );
  }
  const fmt = (m) => {
    const d = 8 | m;
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 1335);
    const b = ((d << 10) | r) ^ 21522,
      g = (i) => (b >>> i) & 1;
    for (let i = 0; i < 6; i++) set(8, i, g(i));
    set(8, 7, g(6));
    set(8, 8, g(7));
    set(7, 8, g(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, g(i));
    for (let i = 8; i < 15; i++) set(8, N - 15 + i, g(i));
    set(8, N - 8, 1);
  };
  fmt(0);
  if (v > 6) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 7973);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = N - 11 + (i % 3),
        c = Math.floor(i / 3);
      set(a, c, (b >>> i) & 1);
      set(c, a, (b >>> i) & 1);
    }
  }
  let k = 0;
  for (let R = N - 1; R >= 1; R -= 2) {
    if (R === 6) R = 5;
    for (let w = 0; w < N; w++)
      for (let j = 0; j < 2; j++) {
        const x = R - j,
          y = ((R + 1) & 2) === 0 ? N - 1 - w : w;
        if (!F[y][x] && k < S0.length * 8) {
          M[y][x] = (S0[k >> 3] >>> (7 - (k & 7))) & 1;
          k++;
        }
      }
  }
  const K = [
      (x, y) => (x + y) % 2,
      (x, y) => y % 2,
      (x) => x % 3,
      (x, y) => (x + y) % 3,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
      (x, y) => ((x * y) % 2) + ((x * y) % 3),
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
    ],
    msk = (m) => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && K[m](x, y) === 0) M[y][x] ^= 1;
    };
  const cout = () => {
    let c = 0,
      noir = 0;
    for (let a = 0; a < N; a++)
      for (const f of [(i) => M[a][i], (i) => M[i][a]]) {
        let l = 1;
        for (let i = 1; i < N; i++) {
          if (f(i) === f(i - 1)) {
            l++;
            if (l === 5) c += 3;
            else if (l > 5) c++;
          } else l = 1;
        }
      }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        noir += M[y][x];
        if (x && y && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1])
          c += 3;
      }
    return c + Math.floor(Math.abs(noir * 20 - N * N * 10) / (N * N)) * 10;
  };
  let best = 0,
    bc = 1 / 0;
  for (let m = 0; m < 8; m++) {
    msk(m);
    fmt(m);
    const c = cout();
    if (c < bc) {
      bc = c;
      best = m;
    }
    msk(m);
  }
  msk(best);
  fmt(best);
  return M;
}
function dessinQr(t) {
  const M = qr(t),
    n = M.length + 8,
    s = document.createElementNS(NS, "svg"),
    p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", `0 0 ${n} ${n}`);
  s.setAttribute("class", "qr");
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", "Code QR de la configuration");
  s.setAttribute("shape-rendering", "crispEdges");
  p.setAttribute("d", M.flatMap((l, y) => l.map((c, x) => (c ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join(""));
  p.setAttribute("fill", "#000");
  s.append(p);
  return s;
}
const THEMES = {
  petrole: ["Pétrole", "#0f2f36", "#f2b705"],
  turquoise: ["Bleu turquoise", "#0a5c6e", "#62e4e6"],
  vert: ["Vert pâle", "#cde6d2", "#2c7a43"],
  rouge: ["Rouge", "#8f1a16", "#ffd2c2"],
  nuit: ["Nuit", "#15181d", "#5aa2ff"],
};
function themes() {
  const D = RACINE,
    L = choix(
      [
        ["auto", "Automatique, comme ton appareil"],
        ["clair", "Clair"],
        ["sombre", "Sombre"],
      ],
      lumiere,
    ),
    B = Object.entries(THEMES).map(([k, [n, a, b]]) => {
      const i = h("i");
      i.style.borderLeftColor = a;
      i.style.borderBottomColor = b;
      i.style.background = k === "nuit" ? "#23262c" : "#eef2f2";
      const e = h(
        "button",
        {
          class: "th",
          type: "button",
          "aria-pressed": String(D.dataset.theme === k),
          on: () => {
            D.dataset.theme = k;
            garder("maison-theme", k);
            L.disabled = k === "nuit";
            ambiance();
            B.forEach((z) => z.setAttribute("aria-pressed", String(z === e)));
          },
        },
        i,
        n,
      );
      return e;
    });
  L.disabled = D.dataset.theme === "nuit";
  L.onchange = () => {
    garder("maison-lumiere", (lumiere = L.value));
    ambiance();
  };
  $("dlg").replaceChildren(
    h(
      "form",
      { method: "dialog" },
      h("h2", { id: "dt" }, "Thème"),
      ...B,
      champ("Luminosité", L),
      h("p", "doux", "Le choix est gardé dans ce navigateur. Le thème Nuit est toujours sombre."),
      h("div", "act", h("button", "b", "Fermer")),
    ),
  );
  $("dlg").showModal();
}
const v4 = (a) =>
    /^(\d{1,3}\.){3}\d{1,3}$/.test(a) && a.split(".").every((x) => +x < 256 && String(+x) === x),
  masque = (n) => [24, 16, 8, 0].map((q) => Math.floor((2 ** 32 - 2 ** (32 - n)) / 2 ** q) % 256).join(".");
const memeRes = (a, b, n) => Math.floor(ipn(a) / 2 ** (32 - n)) === Math.floor(ipn(b) / 2 ** (32 - n));
const modif = (i) =>
  /^br-.*\.\d+$/.test(i.device || i.l3_device || "") && i.interface !== "lan"
    ? bt("Voir le VLAN", "v" + i.interface, () => aller("vlan"))
    : creeIci(i.interface)
      ? bt("Supprimer", "s" + i.interface, () => supprimerReseau(i.interface))
      : i.interface === "lan" || ["dhcp", "static"].includes(i.proto)
        ? h(
            "button",
            {
              class: "b sec pt",
              type: "button",
              "data-k": "m" + i.interface,
              "aria-label": "Modifier " + i.interface,
              disabled: !admin,
              title: admin ? "" : "Connecte-toi avec root pour modifier",
              on: () => (i.interface === "lan" ? reglerLan() : reglerIf(i)),
            },
            "Modifier",
          )
        : "";
const champ = (t, e, a) => h("label", {}, aide(t) ? h("span", "", t, aide(t)) : t, e, a && h("span", "doux", a));
async function reglerIf(i) {
  const n = i.interface,
    c = ((await lireN([["uci", "get", { config: "network", section: n }]]))[0] || {}).values;
  if (!c || c[".type"] !== "interface") return dire("Configuration de « " + n + " » illisible.");
  const act = S.ip(i),
    ip0 = liste(c.ipaddr)[0] || "",
    px = c.netmask
      ? 32 - Math.log2(2 ** 32 - ipn(c.netmask))
      : +(ip0.split("/")[1] || (act || {}).mask || 24),
    I = (v, p) =>
      h("input", { type: "text", value: v, placeholder: p, inputmode: "decimal", autocomplete: "off" });
  const mode = h(
      "select",
      {},
      h("option", { value: "dhcp", selected: c.proto === "dhcp" }, "Automatique (DHCP)"),
      h("option", { value: "static", selected: c.proto === "static" }, "Adresse fixe"),
    ),
    ip = I(ip0.split("/")[0] || (act || {}).address || "", "192.168.2.50"),
    ma = h("input", { type: "number", min: 8, max: 30, value: px }),
    gw = I(c.gateway || S.gw || "", "192.168.2.1"),
    dns = I(liste(c.dns).join(", "), "1.1.1.1, 9.9.9.9");
  const fixe = h(
      "fieldset",
      {},
      champ("Adresse IP", ip),
      champ("Masque (longueur du préfixe)", ma, "24 correspond à 255.255.255.0"),
      champ("Passerelle", gw),
    ),
    voir = () => (fixe.hidden = mode.value === "dhcp");
  mode.onchange = voir;
  voir();
  const D = () => dns.value.split(/[\s,;]+/).filter(Boolean),
    source = S.net && S.net.interface === n;
  const go = () => {
    const f = mode.value === "static",
      d = D(),
      val = {
        proto: mode.value,
        ...(f ? { ipaddr: ip.value.trim(), netmask: masque(+ma.value), gateway: gw.value.trim() } : {}),
        ...(d.length ? { dns: d } : {}),
        ...(d.length && !f ? { peerdns: "0" } : {}),
      };
    const enlever = [
      ...(f ? [] : ["ipaddr", "netmask", "gateway"]),
      ...(d.length ? [] : ["dns"]),
      ...(d.length && !f ? [] : ["peerdns"]),
    ].filter((k) => k in c);
    return appliquer(
      "network",
      [
        ...(enlever.length ? [["delete", { section: n, options: enlever }]] : []),
        ["set", { section: n, values: val }],
      ],
      "Interface « " + n + " » modifiée.",
    );
  };
  go.verifie = () => {
    const l = S.ip(S.lan),
      m = +ma.value;
    if (D().some((x) => !v4(x))) return "Un serveur DNS n’est pas une adresse IPv4 valide.";
    if (mode.value === "dhcp") return "";
    const a = ip.value.trim(),
      g = gw.value.trim();
    if (!v4(a)) return "Adresse IP invalide. Exemple : 192.168.2.50";
    if (!(Number.isInteger(m) && m >= 8 && m <= 30)) return "Le masque doit être entre 8 et 30.";
    const h0 = ipn(a) % 2 ** (32 - m);
    if (h0 === 0 || h0 === 2 ** (32 - m) - 1)
      return "Cette adresse est réservée au réseau ou à la diffusion.";
    if (!v4(g)) return "Passerelle invalide.";
    if (g === a) return "L’adresse et la passerelle doivent être différentes.";
    if (!memeRes(a, g, m)) return "La passerelle n’est pas dans le même réseau que l’adresse.";
    if (l && memeRes(a, l.address, Math.min(m, l.mask)))
      return "Cette adresse est dans la plage de ton réseau local (" + l.address + "/" + l.mask + ").";
    return "";
  };
  panneau(
    "Interface « " + n + " »",
    [
      champ("Adressage", mode),
      fixe,
      champ("Serveurs DNS (facultatif)", dns, "Vide : ceux de la source en mode automatique."),
      h(
        "p",
        "doux",
        source
          ? "C’est ta sortie Internet : elle va couper quelques secondes. Si Internet ne revient pas, rouvre ce panneau et choisis « Automatique (DHCP) »."
          : "Cette interface n’est pas ta sortie Internet actuelle.",
      ),
    ],
    "Enregistrer",
    go,
  );
}
async function reglerLan() {
  const [a] = await lireN([["uci", "get", { config: "dhcp", section: "lan" }]]),
    c = a && a.values,
    l = S.ip(S.lan);
  if (!c || !l) return dire("Réglages DHCP illisibles.");
  const lien = h(
    "p",
    "doux",
    "Adresse du routeur : " +
      l.address +
      "/" +
      l.mask +
      ". Pour la changer, passe par LuCI (Network, Interfaces), car cette page perdrait le contact.",
  );
  if (l.mask !== 24 || c.ignore === "1")
    return panneau(
      "Réseau local « lan »",
      [lien, h("p", "", "La plage DHCP de ce réseau se règle dans LuCI.")],
      "Fermer",
      () => {},
    );
  const N = (v) => h("input", { type: "number", min: 1, max: 254, value: v }),
    d = N(c.start || 100),
    f = N(Math.min(254, +(c.start || 100) + +(c.limit || 150) - 1)),
    b = h(
      "select",
      {},
      ...[
        ...new Map([
          ["1h", "1 heure"],
          ["12h", "12 heures"],
          ["24h", "24 heures"],
          ["7d", "7 jours"],
          ...(c.leasetime && !["1h", "12h", "24h", "7d"].includes(c.leasetime)
            ? [[c.leasetime, c.leasetime]]
            : []),
        ]),
      ].map(([k, t]) => h("option", { value: k, selected: k === (c.leasetime || "12h") }, t)),
    ),
    p = l.address.replace(/\d+$/, "");
  const go = () =>
    appliquer(
      "dhcp",
      [
        [
          "set",
          {
            section: "lan",
            values: { start: String(+d.value), limit: String(f.value - d.value + 1), leasetime: b.value },
          },
        ],
      ],
      "Plage DHCP modifiée.",
    );
  go.verifie = () => {
    const x = +d.value,
      y = +f.value;
    return [x, y].some((z) => !Number.isInteger(z) || z < 1 || z > 254)
      ? "Choisis des nombres entre 1 et 254."
      : y < x
        ? "La fin doit être après le début."
        : "";
  };
  panneau(
    "Réseau local « lan »",
    [
      lien,
      champ("Première adresse distribuée : " + p + "…", d),
      champ("Dernière adresse distribuée : " + p + "…", f),
      champ("Durée d’attribution", b),
      h("p", "doux", "Les appareils déjà connectés gardent leur adresse jusqu’au renouvellement."),
    ],
    "Enregistrer",
    go,
  );
}
// Les noms « cfg… » changent parfois : on relit et on compare la règle avant d'écrire.
async function basculer(r, nom, on, fo) {
  const go = async () => {
    const [x] = await lireN([["uci", "get", { config: "firewall", section: r[".name"] }]]),
      y = x && x.values;
    if (!y || y[".type"] !== r[".type"] || y.name !== r.name || y.src !== r.src || y.dest !== r.dest) {
      fw = null;
      dire("Cette règle a changé entre-temps. Réessaie.");
      return boucle();
    }
    await appliquer(
      "firewall",
      [["set", { section: r[".name"], values: { enabled: on ? "0" : "1" } }]],
      "Règle « " + nom + " » " + (on ? "désactivée." : "activée."),
    );
  };
  if (!on) return go();
  panneau(
    "Désactiver « " + nom + " » ?",
    [
      h(
        "p",
        {},
        fo
          ? "Tous les appareils de « " +
              r.src +
              " » perdront l’accès vers « " +
              r.dest +
              " », donc à Internet si c’est ta sortie. Cette page restera accessible."
          : "Cette règle fait peut-être partie des réglages d’origine d’OpenWrt. Tu pourras la réactiver ici.",
      ),
    ],
    "Désactiver",
    go,
    true,
  );
}
function couper(x, nom, b) {
  const s = nomBloc(x.macaddr),
    deja = (fw || []).some((z) => z[".name"] === s);
  if (b)
    return appliquer("firewall", [["delete", { section: s }]], "Accès Internet rétabli pour " + nom + ".");
  panneau(
    "Couper Internet pour " + nom + " ?",
    [
      h(
        "p",
        {},
        "L’appareil gardera l’accès au réseau local. Une connexion déjà ouverte peut durer encore un peu.",
      ),
      h("p", "doux", "Certains téléphones changent d’adresse MAC et peuvent échapper au blocage."),
    ],
    "Couper Internet",
    () =>
      appliquer(
        "firewall",
        [
          ...(deja ? [["delete", { section: s }]] : []),
          [
            "add",
            {
              type: "rule",
              name: s,
              values: {
                name: (langue === "fr" ? "Bloc " : "Block ") + nom.replace(/[^\w .-]/g, "").slice(0, 30),
                src: zoneIp(x.ipaddr),
                dest: "wan",
                proto: "all",
                src_mac: mac(x.macaddr),
                target: "REJECT",
                enabled: "1",
              },
            },
          ],
        ],
        "Internet coupé pour " + nom + ".",
      ),
    true,
  );
}
