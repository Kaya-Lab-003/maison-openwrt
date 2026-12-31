/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Shared engine: forms, lists, configuration cache.
 * FR: Moteur commun : formulaires, listes, configurations.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const secret = ({ key, sae_password, password, private_key, preshared_key, ...z }) => ({
  ...z,
  ...(key || sae_password || password ? { protege: true } : {}),
});
const conf = (c) => C[c] || [],
  de = (c, t) => conf(c).filter((z) => z[".type"] === t),
  // EN: Loading, or the reason why it cannot load. FR : Chargement, ou la raison pour laquelle c’est impossible.
  raison = (k) =>
    !E[k]
      ? "Chargement…"
      : E[k] === 4
        ? "Cette partie d’OpenWrt n’est pas installée ou pas configurée sur ce routeur."
        : "Le routeur a refusé cette lecture. Quitte puis reconnecte-toi avec root. Si ça continue, relance l’installateur de Maison.",
  charge = (c) => (C[c] && !E[c] ? null : h("p", "doux", raison(c)));
const ZN = () => (fw || []).filter((z) => z[".type"] === "zone").map((z) => z.name),
  zoneIp = (ip) => {
    const i = S.n.find((n) => (n["ipv4-address"] || []).some((a) => memeRes(a.address, ip, a.mask)));
    return (i && (zone(i.interface) || {}).name) || "lan";
  };
// EN: Example address in the user's own network. FR : Adresse d’exemple dans le réseau de l’utilisateur.
const exIp = (n) => ((S && (S.ip(S.lan) || {}).address) || "192.168.1.1").replace(/\d+$/, n);
const nomSimple = (v) =>
    /^[a-z][a-z0-9_]{0,9}$/.test(v)
      ? ""
      : "Utilise 1 à 10 lettres minuscules ou chiffres, en commençant par une lettre.",
  hote = (v) =>
    /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(v)
      ? ""
      : "Nom invalide : lettres sans accent, chiffres, points et tirets.",
  ip4 = (v) => (v4(v) ? "" : "Adresse IPv4 invalide."),
  ipm = (v) => (cidr(v) ? "" : "Adresse invalide. Exemples : 10.0.0.5 ou 10.0.0.0/24");
// champs : k option, t libellé, g genre (txt, num, choix, oui, liste, mdp, long), d défaut, o choix, a aide, p exemple, si visible, v contrôle, req requis
function formulaire(o) {
  const x = o.x,
    E = o.champs.map((c) => {
      const b = x ? x[c.k] : c.d,
        g = c.g || "txt";
      let e, lire;
      if (g === "oui") {
        const [n, y] = c.vals || ["0", "1"];
        e = h("input", { type: "checkbox", checked: b == null ? !!c.vrai : b === y });
        lire = () => (e.checked ? y : n);
      } else if (g === "choix") {
        const O = typeof c.o === "function" ? c.o() : c.o,
          v = Array.isArray(b) ? b.join(" ") : b == null ? c.d || "" : b;
        e = choix(
          (O.some((q) => q[0] === v) || !v ? O : [...O, [v, v]]).map(([k, t]) => [k || "_", t]),
          v || "_",
        );
        lire = () => (e.value === "_" ? "" : c.multi ? e.value.split(" ") : e.value);
      } else if (g === "cases") {
        const O = c.o(),
          B = liste(b),
          L = O.map((q) => h("input", { type: "checkbox", value: q, checked: B.includes(q) }));
        e = h(
          "div",
          { class: "jours", role: "group", "aria-label": c.t },
          L.length ? L.map((i, j) => h("label", {}, i, O[j])) : h("span", "doux", "Aucun choix"),
        );
        lire = () => L.filter((i) => i.checked).map((i) => i.value);
      } else if (g === "long") {
        e = h("textarea", { rows: 6, placeholder: c.p });
        e.value = b || "";
        lire = () => e.value;
      } else if (g === "mdp") {
        e = h("input", {
          type: "password",
          autocomplete: "new-password",
          placeholder: x && x.protege ? "Inchangé si vide" : "",
        });
        lire = () => e.value;
      } else {
        e = h("input", {
          type: g === "num" ? "number" : "text",
          value: g === "liste" ? liste(b).join(", ") : b == null ? "" : b,
          placeholder: c.p,
          autocomplete: "off",
          autocapitalize: "none",
        });
        lire = () => (g === "liste" ? e.value.split(/[\s,;]+/).filter(Boolean) : e.value.trim());
      }
      const w =
        g === "oui"
          ? h("label", { class: "coche" }, e, h("span", "", c.t, c.a ? h("span", "sous", c.a) : null))
          : g === "cases"
            ? h("div", "", c.t, e, c.a ? h("span", "doux", c.a) : null)
            : champ(c.t, e, c.a);
      return { c, e, w, lire };
    });
  const val = () => Object.fromEntries(E.map((q) => [q.c.k, q.lire()])),
    voir = () => {
      const v = val();
      E.forEach((q) => (q.w.hidden = !!q.c.si && !q.c.si(v)));
    },
    vide = (v) => v === "" || (Array.isArray(v) && !v.length);
  E.forEach((q) => q.e.addEventListener("input", voir));
  voir();
  const go = () => {
    const v = val(),
      R = {};
    E.forEach((q) => {
      if (!q.w.hidden && !vide(v[q.c.k])) R[q.c.k] = v[q.c.k];
    });
    if (o.agir) return o.agir(R, v);
    const K = o.champs.filter((c) => c.g !== "mdp" || !(x && x.protege)).map((c) => c.k),
      ot = x ? K.filter((k) => k in x && !(k in R)) : [],
      plus = o.plus ? o.plus(R) : {};
    return appliquer(
      o.config,
      [
        ...(x
          ? [
              ...(ot.length ? [["delete", { section: x[".name"], options: ot }]] : []),
              ["set", { section: x[".name"], values: { ...plus, ...R } }],
            ]
          : [
              [
                "add",
                {
                  type: o.type,
                  ...(o.anonyme
                    ? {}
                    : {
                        name: o.section ? o.section(R) : alea(o.prefixe || o.type.replace(/\W/g, "_") + "_"),
                      }),
                  values: { ...plus, ...R },
                },
              ],
            ]),
        ...(o.avec ? o.avec(R) : []),
      ],
      o.fait || "Enregistré.",
      o.apres,
    );
  };
  go.verifie = () => {
    const v = val();
    for (const q of E) {
      if (q.w.hidden) continue;
      const y = v[q.c.k];
      if (vide(y)) {
        if (q.c.req && !(q.c.g === "mdp" && x && x.protege)) return "Remplis le champ « " + q.c.t + " ».";
        continue;
      }
      if (q.c.v)
        for (const z of Array.isArray(y) ? y : [y]) {
          const m = q.c.v(z, v);
          if (m) return m;
        }
    }
    return o.verifie ? o.verifie(v) || "" : "";
  };
  panneau(
    o.titre,
    [...E.map((q) => q.w), o.note ? h("p", "doux", o.note) : null].filter(Boolean),
    o.bouton || "Enregistrer",
    go,
    o.rouge,
  );
}
// Liste avec boutons Modifier et Supprimer. garde(x) : texte si l'élément est protégé.
function gerer({ lignes, cols, nom, editer, config, garde, vide, avecSup }) {
  return T(
    [...cols.map((c) => c[0]), ""],
    lignes.map((x) =>
      tr(
        x.enabled === "0" || x.disabled === "1" ? "off" : "",
        ...cols.map((c) => c[1](x)),
        h(
          "td",
          "mono",
          editer ? bt("Modifier", "m" + x[".name"], () => editer(x)) : null,
          garde && garde(x)
            ? null
            : bt("Supprimer", "s" + x[".name"], () =>
                avecSup ? avecSup(x) : supprimer(config, x[".name"], "« " + nom(x) + " »"),
              ),
        ),
      ),
    ),
    vide,
  );
}
const partie = (t, b, ...k) => h("section", "part", h("div", "tete", h("h2", "", t), b), ...k),
  ouiNon = (v, d) => ((v == null ? d : v) === "1" ? "Oui" : "Non");
async function cgi(cmd, ms = 240000) {
  if (demo) return "[]";
  const r = await fetch("/cgi-bin/cgi-exec", {
    method: "POST",
    body: new URLSearchParams({
      sessionid: sid,
      command: cmd.map((a) => a.replace(/[\\\s]/g, "\\$&")).join(" "),
    }),
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw Error("Refusé par le routeur (HTTP " + r.status + ").");
  return r.text();
}
const exe = async (command, params, ms = 30000) => {
  const [x] = await brut([["file", "exec", { command, params }]], ms);
  if (!x || x.code !== 0) throw Error("Refusé par le routeur (code " + (x ? x.code : "?") + ").");
  return x.v;
};
const lireF = async (p) => {
    const [x] = await brut([["file", "read", { path: p }]]);
    if (x && x.code === 0) return x.v.data || "";
    // EN: 4 = no such file, 5 = empty file. Anything else must not look like an empty file, or saving would erase it.
    // FR : 4 = fichier absent, 5 = fichier vide. Le reste ne doit pas passer pour un fichier vide : enregistrer l’effacerait.
    if (x && (x.code === 4 || x.code === 5)) return "";
    const e = Error("Refusé par le routeur (code " + (x ? x.code : "?") + ").");
    e.code = x ? x.code : 9;
    throw e;
  },
  ecrireF = (path, data, mode) => ordre("file", "write", { path, data, mode });
