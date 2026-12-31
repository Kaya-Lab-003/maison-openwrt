/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Actions: themes, interfaces, rules, port forwards.
 * FR: Actions : thèmes, interfaces, règles, redirections.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const bt = (t, k, f, fort) =>
  h(
    "button",
    {
      class: "b" + (fort ? "" : " sec pt"),
      type: "button",
      "data-k": k,
      disabled: !admin,
      title: admin ? "" : "Connecte-toi avec root pour modifier",
      on: f,
    },
    t,
  );
const alea = (p) =>
  p + Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => x.toString(16).padStart(2, "0")).join("");
const propre = (t) =>
    t
      .normalize("NFD")
      .replace(/[^\w .-]/g, "")
      .trim()
      .slice(0, 40),
  txt = (v, a) => h("input", { type: "text", value: v, autocomplete: "off", ...a }),
  choix = (o, v) => h("select", {}, ...o.map(([k, t]) => h("option", { value: k, selected: k === v }, t)));
// Remplace une section : retire les options absentes, puis écrit les nouvelles.
const ecrire = (config, type, x, p, values) =>
  x
    ? [
        ...((o) => (o.length ? [["delete", { config, section: x[".name"], options: o }]] : []))(
          Object.keys(x).filter((k) => k[0] !== "." && !(k in values)),
        ),
        ["set", { config, section: x[".name"], values }],
      ]
    : [["add", { config, type, name: alea(p), values }]];
function supprimer(config, section, quoi) {
  panneau(
    "Supprimer " + quoi + " ?",
    [h("p", "", "Cette action ne peut pas être annulée ici.")],
    "Supprimer",
    () => appliquer(config, [["delete", { section }]], "Supprimé : " + quoi + "."),
    true,
  );
}
const prive = (a) =>
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(a);
function derriere(quoi, port) {
  const a = S.ip(S.net);
  return a && prive(a.address)
    ? h(
        "div",
        "bloc",
        h("h2", "", "Ton routeur est derrière un autre routeur"),
        h(
          "p",
          "",
          "Pour un accès depuis Internet, redirige aussi " +
            quoi +
            " sur " +
            (S.gw || "l’autre routeur") +
            " vers " +
            a.address +
            (port ? ", en UDP " + port : "") +
            ".",
        ),
        h(
          "p",
          "doux",
          "Garde l’adresse " +
            a.address +
            " fixe : réserve-la sur l’autre routeur. Sans accès à ce routeur, une connexion depuis l’extérieur n’est pas possible.",
        ),
      )
    : null;
}
const appListe = () => {
  const d = h(
    "datalist",
    { id: "dl" },
    ...S.l.map((x) => h("option", { value: x.ipaddr }, x.hostname || x.macaddr)),
  );
  return d;
};
const cidr = (a) => {
    const [i, m, z] = a.split("/");
    return z === undefined && v4(i) && (m === undefined || (/^\d{1,2}$/.test(m) && +m <= 32));
  },
  portOk = (p) =>
    /^\d{1,5}(-\d{1,5})?$/.test(p) &&
    p.split("-").every((x) => +x > 0 && +x < 65536) &&
    (!p.includes("-") || +p.split("-")[0] < +p.split("-")[1]);
function editerRegle(x) {
  const r = x || {},
    Z = (fw || []).filter((z) => z[".type"] === "zone").map((z) => [z.name, z.name]),
    n = txt(r.name || "", { maxlength: 40, required: true }),
    de = choix(Z, r.src || "lan"),
    vers = choix([...Z, ["*", "Toutes les zones"], ["@", "Le routeur"]], x ? r.dest || "@" : "wan"),
    sip = txt(liste(r.src_ip).join(", "), { placeholder: "Tous", list: "dl" }),
    dip = txt(liste(r.dest_ip).join(", "), { placeholder: "Toutes" }),
    p0 = liste(r.proto)
      .map((q) => q.toLowerCase())
      .sort()
      .join(" "),
    se = choix(
      [
        ["all", "Tous"],
        ["tcp", "TCP"],
        ["udp", "UDP"],
        ["tcp udp", "TCP et UDP"],
        ["icmp", "ICMP (ping)"],
      ],
      x ? (p0 === "tcpudp" || !p0 ? "tcp udp" : p0) : "tcp",
    ),
    po = txt(liste(r.dest_port).join(", "), { placeholder: "443 ou 8000-8010" }),
    ac = choix(
      [
        ["ACCEPT", "Accepter"],
        ["REJECT", "Refuser"],
        ["DROP", "Ignorer sans répondre"],
      ],
      r.target || "REJECT",
    ),
    cp = champ("Ports de destination", po, "Vide : tous les ports."),
    voir = () => (cp.hidden = !/tcp|udp/.test(se.value));
  se.onchange = voir;
  voir();
  const L = (e) => e.value.split(/[\s,;]+/).filter(Boolean);
  const go = () => {
    const v = {
      name: propre(n.value),
      src: de.value,
      ...(vers.value !== "@" ? { dest: vers.value } : {}),
      proto: se.value.split(" "),
      target: ac.value,
      enabled: r.enabled === "0" ? "0" : "1",
      ...(L(sip).length ? { src_ip: L(sip) } : {}),
      ...(L(dip).length ? { dest_ip: L(dip) } : {}),
      ...(!cp.hidden && L(po).length ? { dest_port: L(po) } : {}),
    };
    return appliquer(
      "firewall",
      ecrire("firewall", "rule", x, "regle_", v),
      "Règle « " + v.name + " » enregistrée.",
    );
  };
  go.verifie = () =>
    !propre(n.value)
      ? "Donne un nom à la règle."
      : L(sip)
            .concat(L(dip))
            .some((a) => !cidr(a))
        ? "Adresse invalide. Exemples : " + exIp(20) + " ou " + exIp(0) + "/24"
        : !cp.hidden && L(po).some((p) => !portOk(p))
          ? "Port invalide. Exemples : 443 ou 8000-8010"
          : de.value === vers.value
            ? "Les appareils d’un même réseau se parlent sans passer par le pare-feu."
            : de.value === "lan" && vers.value === "@" && ac.value !== "ACCEPT"
              ? "Refusé ici : cette règle pourrait te bloquer l’accès au routeur."
              : de.value === "wan" &&
                  ac.value === "ACCEPT" &&
                  se.value !== "icmp" &&
                  (se.value === "all" || !L(po).length)
                ? "Choisis TCP ou UDP et un port. Tout accepter depuis Internet est dangereux."
                : "";
  panneau(
    x ? "Modifier la règle" : "Nouvelle règle",
    [
      champ("Nom", n),
      h("div", "duo", champ("De", de), champ("Vers", vers)),
      champ("Adresses source", sip),
      appListe(),
      champ("Adresses de destination", dip),
      champ("Service", se),
      cp,
      champ("Action", ac),
      h(
        "p",
        "doux",
        "La première règle qui correspond s’applique. Une nouvelle règle passe après les règles existantes, mais avant l’accès général.",
      ),
    ],
    "Enregistrer",
    go,
  );
}
function editerRedir(x) {
  const r = x || {},
    n = txt(r.name || "", { maxlength: 40, required: true }),
    p0 = liste(r.proto).sort().join(" "),
    se = choix(
      [
        ["tcp", "TCP"],
        ["udp", "UDP"],
        ["tcp udp", "TCP et UDP"],
      ],
      p0 || "tcp",
    ),
    ex = txt(r.src_dport || "", { placeholder: "8080 ou 8000-8010" }),
    ip = txt(r.dest_ip || "", { list: "dl", placeholder: exIp(20) }),
    it = txt(r.dest_port || "", { placeholder: "Le même" });
  const go = () => {
    const v = {
      name: propre(n.value),
      src: "wan",
      dest: "lan",
      target: "DNAT",
      proto: se.value.split(" "),
      src_dport: ex.value.trim(),
      dest_ip: ip.value.trim(),
      enabled: r.enabled === "0" ? "0" : "1",
      ...(it.value.trim() ? { dest_port: it.value.trim() } : {}),
    };
    return appliquer(
      "firewall",
      ecrire("firewall", "redirect", x, "redir_", v),
      "Redirection « " + v.name + " » enregistrée.",
    );
  };
  go.verifie = () => {
    const e = ex.value.trim(),
      i = it.value.trim(),
      a = ip.value.trim(),
      l = S.ip(S.lan);
    return !propre(n.value)
      ? "Donne un nom à la redirection."
      : !portOk(e)
        ? "Port externe invalide. Exemples : 8080 ou 8000-8010"
        : i && (!portOk(i) || i.includes("-") || e.includes("-"))
          ? "Port interne : un seul port, et vide si le port externe est une plage."
          : !v4(a)
            ? "Choisis l’adresse d’un appareil."
            : l && (!memeRes(a, l.address, l.mask) || a === l.address)
              ? "L’adresse doit être celle d’un appareil de ton réseau local."
              : "";
  };
  panneau(
    x ? "Modifier la redirection" : "Nouvelle redirection",
    [
      champ("Nom", n),
      champ("Service", se),
      champ("Port externe", ex),
      champ("Appareil", ip, "Réserve cette adresse dans LuCI (DHCP) pour qu’elle ne change pas."),
      appListe(),
      champ("Port interne", it),
      h(
        "p",
        "doux",
        "Le service sera joignable depuis l’extérieur. Vérifie qu’il est à jour et protégé par un mot de passe.",
      ),
    ],
    "Enregistrer",
    go,
  );
}
