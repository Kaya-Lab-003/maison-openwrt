/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: SSH access, scheduled tasks, kernel log, LEDs.
 * FR: Accès SSH, tâches planifiées, journal du noyau, voyants.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
async function chargerPage() {
  const p = page,
    k = "page-" + p;
  try {
    if (p === "ssh") X.ssh = await lireF("/etc/dropbear/authorized_keys");
    if (p === "taches") {
      X.cron = await lireF("/etc/crontabs/root");
      X.rc = await lireF("/etc/rc.local");
    }
    if (p === "noyau") {
      X.noyau = ((await exe("/bin/dmesg", ["-r"])).stdout || "").trim().split("\n");
      // EN: The kernel counts seconds since startup: turn them into a date. FR : Le noyau compte en secondes depuis le démarrage : on en fait une date.
      X.allume = Date.now() - (S.i.uptime || 0) * 1000;
    }
    if (p === "terminal") {
      const Z = await brut([
          ["file", "stat", { path: "/usr/bin/ttyd" }],
          ["file", "stat", { path: "/usr/libexec/ssh-openssh" }],
          ["rc", "list", { name: "ttyd" }],
        ]),
        t = ((Z[2] || {}).v || {}).ttyd || {};
      X.term = {
        ttyd: demo || Z[0].code === 0,
        openssh: demo || Z[1].code === 0,
        actif: !demo && !!(t.running || t.enabled),
      };
    }
    if (p === "voyants") X.led = (await lireN([["luci", "getLEDs"]]))[0] || {};
    if (p === "logiciels" && !X.pk) await chargerPk();
    E[k] = 0;
  } catch (e) {
    E[k] = e.code || 9;
    dire(e.message);
  }
  if (page === p && S) dessiner();
}
function vueSsh() {
  // EN: Some builds have no Dropbear (removed, or replaced by OpenSSH). FR : Certaines images n’ont pas Dropbear (retiré, ou remplacé par OpenSSH).
  if (E.dropbear === 4)
    return h(
      "p",
      "",
      "Dropbear, le serveur SSH d’OpenWrt, n’est pas installé ou pas configuré sur ce routeur. Il n’y a donc rien à régler ici.",
    );
  const c = charge("dropbear");
  if (c) return c;
  const D = de("dropbear", "dropbear"),
    K = (X.ssh || "")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && l[0] !== "#"),
    cle = (l) => {
      const p = l.split(/\s+/),
        i = p.findIndex((q) => /^(ssh-|ecdsa-|sk-)/.test(q));
      return [p.slice(i + 2).join(" ") || "Sans nom", p[i] || "?", (p[i + 1] || "").slice(-12)];
    };
  return [
    partie(
      "Accès SSH",
      null,
      gerer({
        lignes: D,
        config: "dropbear",
        nom: (x) => "accès SSH",
        garde: () => 1,
        editer: (x) =>
          formulaire({
            titre: "Accès SSH",
            config: "dropbear",
            x,
            champs: [
              {
                k: "Port",
                t: "Port",
                g: "num",
                d: "22",
                req: 1,
                v: (v) => (portOk(v) ? "" : "Port invalide."),
              },
              { k: "PasswordAuth", t: "Connexion par mot de passe", g: "oui", vals: ["off", "on"], vrai: 1 },
              {
                k: "RootPasswordAuth",
                t: "Mot de passe permis pour root",
                g: "oui",
                vals: ["off", "on"],
                vrai: 1,
              },
            ],
            verifie: (v) =>
              (v.PasswordAuth === "off" || v.RootPasswordAuth === "off") && !K.length
                ? "Ajoute d’abord une clé SSH, sinon tu ne pourras plus te connecter en SSH."
                : "",
            fait: "Accès SSH réglé.",
          }),
        cols: [
          ["Port", (x) => mono(x.Port || "22")],
          [
            "Mot de passe",
            (x) => (x.PasswordAuth === "off" || x.PasswordAuth === "0" ? "Refusé" : "Accepté"),
          ],
          [
            "Root par mot de passe",
            (x) => (x.RootPasswordAuth === "off" || x.RootPasswordAuth === "0" ? "Refusé" : "Accepté"),
          ],
        ],
        vide: "SSH n’est pas configuré.",
      }),
    ),
    partie(
      "Clés autorisées",
      bt("Ajouter une clé", "ac", () =>
        formulaire({
          titre: "Ajouter une clé SSH",
          champs: [
            {
              k: "c",
              t: "Clé publique",
              g: "long",
              req: 1,
              p: "ssh-ed25519 AAAA… nom",
              v: (v) =>
                /PRIVATE KEY/.test(v)
                  ? "C’est une clé privée : ne la donne à personne. Colle la clé publique (.pub)."
                  : /^(ssh-(ed25519|rsa)|ecdsa-sha2-nistp\d+|sk-\S+) [A-Za-z0-9+/=]{40,}( .*)?$/.test(
                        v.trim(),
                      )
                    ? ""
                    : "Clé non reconnue. Colle une seule ligne, comme « ssh-ed25519 AAAA… ».",
            },
          ],
          agir: (v) => ecrireCles([...K, v.c.trim()], "Clé ajoutée."),
        }),
      ),
      T(
        ["Nom", "Type", "Fin de la clé", ""],
        K.map((l, i) => {
          const [n, t, f] = cle(l);
          return tr(
            "",
            n,
            t,
            mono("…" + f),
            bt("Supprimer", "k" + i, () =>
              panneau(
                "Supprimer la clé « " + n + " » ?",
                [h("p", "", "L’ordinateur qui l’utilise ne pourra plus se connecter avec.")],
                "Supprimer",
                () =>
                  ecrireCles(
                    K.filter((_, j) => j !== i),
                    "Clé supprimée.",
                  ),
                true,
              ),
            ),
          );
        }),
        X.ssh == null ? raison("page-ssh") : "Aucune clé.",
      ),
    ),
  ];
}
async function ecrireCles(K, m) {
  if (
    !K.length &&
    de("dropbear", "dropbear").some(
      (d) => /^(off|0)$/.test(d.PasswordAuth || "") || /^(off|0)$/.test(d.RootPasswordAuth || ""),
    )
  )
    return dire("Garde au moins une clé : la connexion par mot de passe est refusée.");
  try {
    await ecrireF("/etc/dropbear/authorized_keys", K.join("\n") + (K.length ? "\n" : ""), 384);
    X.ssh = K.join("\n");
    dire(m);
  } catch (e) {
    dire(e.message);
  }
  dessiner();
}
const cronOk = (t) =>
  t.split("\n").every((l) => {
    l = l.trim();
    return (
      !l ||
      l[0] === "#" ||
      /^[A-Z_]+=/.test(l) ||
      /^(@\w+|([\d*,\/\-a-z]+\s+){4}[\d*,\/\-a-z]+)\s+\S/i.test(l)
    );
  });
function vueTaches() {
  const L = (X.cron || "")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && l[0] !== "#"),
    ed = (titre, k, path, note, v) =>
      formulaire({
        titre,
        x: { t: X[k] },
        champs: [{ k: "t", t: "Contenu", g: "long" }],
        note,
        verifie: (z) => v(z.t),
        agir: async (_, z) => {
          try {
            const d = z.t.replace(/\r/g, "").replace(/\n*$/, "\n");
            await ecrireF(path, d, k === "cron" ? 384 : 420);
            X[k] = d;
            if (k === "cron") {
              await brut(
                [
                  ["rc", "init", { name: "cron", action: "enable" }],
                  ["rc", "init", { name: "cron", action: "restart" }],
                ],
                20000,
              );
            }
            dire("Enregistré.");
          } catch (e) {
            dire(e.message);
          }
          dessiner();
        },
      });
  return [
    partie(
      "Tâches planifiées",
      bt("Modifier", "ct", () =>
        ed(
          "Tâches planifiées",
          "cron",
          "/etc/crontabs/root",
          "Une tâche par ligne : minute, heure, jour, mois, jour de semaine, commande. Exemple : 0 4 * * 1 reboot",
          (t) => (cronOk(t) ? "" : "Une ligne n’a pas le bon format. Exemple : 0 4 * * 1 reboot"),
        ),
      ),
      T(
        ["Quand", "Commande"],
        L.map((l) => {
          const m = /^(@\w+|(?:\S+\s+){4}\S+)\s+(.*)$/.exec(l) || [0, "", l];
          return tr("", mono(m[1]), m[2]);
        }),
        X.cron == null ? raison("page-taches") : "Aucune tâche.",
      ),
    ),
    partie(
      "Commandes au démarrage",
      bt("Modifier", "rl", () =>
        ed(
          "Commandes au démarrage",
          "rc",
          "/etc/rc.local",
          "Exécutées une fois, à la fin du démarrage. Garde « exit 0 » à la fin.",
          (t) => (/^exit 0\s*$/m.test(t) ? "" : "Garde une ligne « exit 0 » à la fin."),
        ),
      ),
      h("pre", { class: "sortie" }, X.rc == null ? raison("page-taches") : X.rc || "Aucune commande."),
    ),
  ];
}
const vueNoyau = () =>
  T(
    ["Heure", "Niveau", "Message"],
    [...(X.noyau || [])]
      .reverse()
      .slice(0, 400)
      .map((l) => {
        const m = /^<(\d+)>\[\s*([\d.]+)\]\s?(.*)$/.exec(l) || [0, 6, "", l],
          n = m[1] & 7;
        return tr(
          "",
          mono(m[2] ? new Date(X.allume + m[2] * 1000).toLocaleString(LOC()) : ""),
          et(
            n <= 3 ? false : null,
            ["Urgence", "Alerte", "Critique", "Erreur", "Avertissement", "Avis", "Info", "Détail"][n],
          ),
          m[3],
        );
      }),
    X.noyau ? "Journal vide." : raison("page-noyau"),
  );
const DEC = [
    ["none", "Éteint"],
    ["default-on", "Toujours allumé"],
    ["heartbeat", "Battement"],
    ["timer", "Clignotant"],
    ["netdev", "Activité réseau"],
  ],
  editerLed = (x) =>
    formulaire({
      titre: x ? "Voyant « " + x.name + " »" : "Nouveau réglage de voyant",
      config: "system",
      type: "led",
      prefixe: "voyant_",
      x,
      champs: [
        { k: "name", t: "Nom", req: 1 },
        { k: "sysfs", t: "Voyant", g: "choix", o: () => Object.keys(X.led || {}).map((k) => [k, k]) },
        { k: "trigger", t: "Comportement", g: "choix", o: DEC, d: "default-on" },
        {
          k: "dev",
          t: "Port ou réseau",
          g: "choix",
          si: (v) => v.trigger === "netdev",
          o: () =>
            Object.keys(S.d)
              .filter((d) => d !== "lo")
              .map((d) => [d, d]),
        },
        {
          k: "mode",
          t: "Allumer pour",
          g: "choix",
          multi: 1,
          si: (v) => v.trigger === "netdev",
          o: [
            ["link tx rx", "Lien et activité"],
            ["link", "Lien seulement"],
            ["tx rx", "Activité seulement"],
          ],
          d: "link tx rx",
        },
      ],
      fait: "Voyant réglé.",
    });
const vueVoyants = () =>
  charge("system") ||
  gerer({
    lignes: de("system", "led"),
    config: "system",
    nom: (x) => x.name,
    editer: editerLed,
    vide: "Aucun réglage de voyant.",
    cols: [
      ["Nom", (x) => x.name],
      ["Voyant", (x) => x.sysfs],
      ["Comportement", (x) => (DEC.find((d) => d[0] === x.trigger) || [, x.trigger])[1]],
      ["Port ou réseau", (x) => x.dev || "—"],
    ],
  });
