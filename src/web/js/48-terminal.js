/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: SSH terminal in the browser.
 * FR: Terminal SSH dans le navigateur.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const TERMS = [],
  SSH = "/usr/libexec/maison/terminal";
async function termCmd(...a) {
  const x = await exe(SSH, a, 20000),
    j = JSON.parse(x.stdout || "{}");
  if (j.erreur) throw Error("Terminal : " + j.erreur + ".");
  return j;
}
const editerSession = (x) =>
  formulaire({
    titre: x ? "Session « " + x.name + " »" : "Nouvelle session",
    config: "maison_ssh",
    type: "session",
    prefixe: "session_",
    x,
    champs: [
      {
        k: "name",
        t: "Nom",
        req: 1,
        p: "Switch du bureau",
        v: (v) => (v.length <= 40 ? "" : "Ce nom est trop long."),
      },
      { k: "host", t: "Adresse", req: 1, p: "192.168.1.2", v: hote },
      { k: "port", t: "Port", g: "num", d: "22", req: 1, v: (v) => (portOk(v) ? "" : "Port invalide.") },
      {
        k: "user",
        t: "Utilisateur",
        d: "admin",
        req: 1,
        v: (v) => (/^[A-Za-z0-9._@\\][A-Za-z0-9._@\\-]*$/.test(v) ? "" : "Utilisateur invalide."),
      },
      {
        k: "legacy",
        t: "Équipement ancien",
        g: "oui",
        a: "Accepte les vieux algorithmes SSH, moins sûrs. À cocher seulement si la connexion est refusée.",
      },
    ],
    note: "Le mot de passe se tape dans le terminal. Il n’est jamais enregistré.",
    fait: "Session enregistrée.",
  });
async function connecter(x) {
  if (location.protocol === "https:")
    return dire("Ouvre Maison en http pour utiliser le terminal : le navigateur bloque ce mélange en https.");
  dire("Ouverture du terminal…", 0);
  try {
    const j = demo
      ? { port: 0 }
      : await termCmd("ouvrir", x.host, x.port || "22", x.user, x.legacy === "1" ? "1" : "0",
          langue);
    const f = demo
        ? h("pre", { class: "sortie" }, "Démo : le terminal s’ouvre sur le vrai routeur.")
        : h("iframe", { title: "Terminal " + x.name, allow: "clipboard-read; clipboard-write" }),
      t = { x, port: j.port, f };
    if (!demo) await pause(700);
    if (!demo) f.src = "http://" + location.host.replace(/:\d+$/, "") + ":" + j.port + "/" + j.chemin + "/";
    TERMS.push(t);
    $("tcorps").append(f);
    montrerTerm(t);
    $("toast").hidden = true;
  } catch (e) {
    dire(e.message);
  }
}
function montrerTerm(t) {
  TERMS.forEach((z) => (z.f.hidden = z !== t));
  $("tonglets").replaceChildren(
    ...TERMS.map((z) =>
      h(
        "span",
        { class: "onglet" + (z === t ? " on" : "") },
        h("button", { type: "button", "aria-pressed": String(z === t), on: () => montrerTerm(z) }, z.x.name),
        h("button", { type: "button", "aria-label": "Fermer " + z.x.name, on: () => fermerTerm(z) }, "×"),
      ),
    ),
  );
  $("terms").hidden = page !== "terminal" || !TERMS.length;
  if (t) t.f.focus();
}
function fermerTerm(t) {
  const i = TERMS.indexOf(t);
  if (i < 0) return;
  TERMS.splice(i, 1);
  t.f.remove();
  if (t.port) termCmd("fermer", String(t.port)).catch(() => {});
  montrerTerm(TERMS[Math.max(0, i - 1)]);
}
function vueTerm() {
  if (!X.term) return h("p", "doux", raison("page-terminal"));
  if (!X.term.ttyd)
    return h(
      "div",
      "bloc",
      h("h2", "", "Le terminal n’est pas installé"),
      h("p", "", "Lance cette commande dans PowerShell. Elle ajoute ttyd et OpenSSH, environ 3 à 4 Mo."),
      h(
        "pre",
        "",
        "ssh root@" +
          location.hostname +
          ' "' +
          cmdPk("ttyd", "openssh-client") +
          ' && /etc/init.d/ttyd stop && /etc/init.d/ttyd disable"',
      ),
      h(
        "p",
        "doux",
        "Les deux dernières actions arrêtent le terminal d’origine de ttyd, dont Maison n’a pas besoin.",
      ),
    );
  const L = [
    { ".name": "_ici", name: "Ce routeur", host: "127.0.0.1", port: "22", user: "root" },
    ...conf("maison_ssh"),
  ];
  return [
    X.term.actif
      ? h(
          "div",
          "bloc",
          h("h2", "", "Un autre terminal est ouvert sur le réseau"),
          h("p", "", "Le service ttyd d’origine tourne sur le port 7681. Maison n’en a pas besoin."),
          bt(
            "L’arrêter",
            "ta",
            async () => {
              await brut(
                [
                  ["rc", "init", { name: "ttyd", action: "stop" }],
                  ["rc", "init", { name: "ttyd", action: "disable" }],
                ],
                20000,
              ).catch(() => {});
              dire("Service arrêté.");
              chargerPage();
            },
            1,
          ),
        )
      : null,
    T(
      ["Nom", "Adresse", "Utilisateur", "Compatibilité", ""],
      L.map((x) => {
        const f = x[".name"] === "_ici";
        return tr(
          "",
          x.name,
          mono(x.host + (x.port && x.port !== "22" ? ":" + x.port : "")),
          x.user,
          x.legacy === "1" ? (X.term.openssh ? "Équipement ancien" : "Ancien (OpenSSH absent)") : "Normale",
          h(
            "td",
            "mono",
            bt("Connecter", "c" + x[".name"], () => connecter(x), 1),
            f ? null : bt("Modifier", "m" + x[".name"], () => editerSession(x)),
            f
              ? null
              : bt("Supprimer", "s" + x[".name"], () =>
                  supprimer("maison_ssh", x[".name"], "« " + x.name + " »"),
                ),
            bt("Oublier la clé", "o" + x[".name"], () =>
              panneau(
                "Oublier la clé de « " + x.name + " » ?",
                [
                  h(
                    "p",
                    "",
                    "À faire seulement si l’équipement a été remplacé ou réinstallé. Sinon, un changement de clé peut signaler une interception.",
                  ),
                ],
                "Oublier la clé",
                () =>
                  termCmd("oublier", x.host, x.port || "22")
                    .then(() => dire("Clé oubliée. Elle sera redemandée à la prochaine connexion."))
                    .catch((e) => dire(e.message)),
              ),
            ),
          ),
        );
      }),
      "",
    ),
  ].filter(Boolean);
}
