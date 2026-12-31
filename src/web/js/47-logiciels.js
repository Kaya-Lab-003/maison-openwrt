/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Packages, with apk or opkg.
 * FR: Logiciels, avec apk ou opkg.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const VITAL =
  /^(base-files|busybox|kernel|libc|musl|libgcc|apk|opkg|procd|ubus|ubox|uci|netifd|dnsmasq|firewall|nftables|kmod-nft|kmod-mt|kmod-ath|kmod-iwl|kmod-mac80211|kmod-cfg80211|mt79|wpad|hostapd|wpa|wireless-regdb|iw|rpcd|uhttpd|cgi-io|luci|ucode|dropbear|mtd|fstools|uboot|jshn|libub|ca-|wget|uclient|logd|odhcp|ppp|urandom|urngd|usign|getrandom)/;
// OpenWrt 24.10 et avant : opkg rend un fichier texte, pas du JSON.
function lireOpkg(t) {
  const L = t
    .split(/\n\s*\n/)
    .map((b) => Object.fromEntries([...b.matchAll(/^([A-Za-z-]+): (.*)$/gm)].map((m) => [m[1], m[2]])))
    .filter((p) => p.Package && / installed$/.test(p.Status || ""));
  return L.map((p) => ({
    name: p.Package,
    version: p.Version,
    description: "",
    "installed-size": 0,
    "reverse-depends": L.filter((q) =>
      (q.Depends || "").split(/,\s*/).some((d) => d.split(" ")[0] === p.Package),
    ),
  }));
}
const parApk = () => {
    const v = parseFloat((S.b.release || {}).version);
    return !(v < 25);
  },
  cmdPk = (...p) => (parApk() ? "apk update && apk add " : "opkg update && opkg install ") + p.join(" ");
async function chargerPk() {
  const brutPk = await cgi(["/usr/libexec/package-manager-call", "list-installed"]),
    j = brutPk.trim()[0] === "[" ? JSON.parse(brutPk) : lireOpkg(brutPk);
  X.pk = j
    .map((p) => ({
      n: p.name,
      v: p.version,
      d: p.description,
      t: p["installed-size"] || 0,
      dep: (p["reverse-depends"] || []).length,
    }))
    .sort((a, b) => a.n.localeCompare(b.n));
}
async function paquet(action, n, m) {
  dire(
    action === "update"
      ? "Mise à jour de la liste…"
      : action === "install"
        ? "Installation de " + n + "…"
        : "Suppression de " + n + "…",
    0,
  );
  try {
    const r = JSON.parse(await cgi(["/usr/libexec/package-manager-call", action, ...(n ? [n] : [])]));
    if (r.code !== 0)
      throw Error((r.stderr || r.stdout || "Échec.").trim().split("\n").slice(-2).join(" ").slice(0, 200));
    dire(m);
    if (action !== "update") {
      X.pk = X.tr = null;
      await chargerPk();
    }
  } catch (e) {
    dire("Échec : " + e.message, 12000);
  }
  dessiner();
}
async function chercherPk() {
  const t = $("q").value.trim();
  if (!/^[a-z0-9][a-z0-9+._-]{1,40}$/i.test(t))
    return dire("Écris d’abord un nom d’au moins 2 lettres dans le champ Filtrer.");
  dire("Recherche…", 0);
  try {
    const r = parApk()
      ? await exe("/usr/bin/apk", ["search", "-v", "*" + t + "*"])
      : await exe("/bin/opkg", ["list", "*" + t + "*"]);
    X.tr = (r.stdout || "")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        const m = (parApk() ? /^(\S+?)-(\d\S*)(?:\s+-\s+(.*))?$/ : /^(\S+) - (\S+)(?: - (.*))?$/).exec(l);
        return m ? { n: m[1], v: m[2], d: m[3] || "" } : { n: l.split(" ")[0], v: "", d: "" };
      })
      .slice(0, 150);
    dire(
      X.tr.length
        ? X.tr.length + " résultat" + (X.tr.length > 1 ? "s." : ".")
        : "Aucun résultat. Mets d’abord la liste à jour.",
    );
  } catch (e) {
    dire(e.message);
  }
  dessiner();
}
function vueLogiciels() {
  const I = X.pk || [],
    a = new Set(I.map((p) => p.n)),
    lib = (S.i.root || {}).avail;
  return [
    h(
      "p",
      "doux",
      "Espace libre : " +
        (lib ? oct(lib * 1024) : "?") +
        ". Filtre les logiciels installés, ou cherche dans le catalogue.",
    ),
    h("br"),
    ...(X.tr
      ? [
          partie(
            "Catalogue",
            bt("Fermer", "fc", () => {
              X.tr = null;
              dessiner();
            }),
            T(
              ["Nom", "Version", "Description", ""],
              X.tr.map((p) =>
                tr(
                  "",
                  p.n,
                  mono(p.v),
                  p.d || "—",
                  a.has(p.n)
                    ? "Installé"
                    : bt("Installer", "i" + p.n, () =>
                        panneau(
                          "Installer « " + p.n + " » ?",
                          [
                            h("p", "", p.d || "Aucune description."),
                            h("p", "doux", "Ses dépendances seront installées aussi."),
                          ],
                          "Installer",
                          () => paquet("install", p.n, "« " + p.n + " » est installé."),
                        ),
                      ),
                ),
              ),
              "Aucun résultat.",
            ),
          ),
        ]
      : []),
    partie(
      "Installés",
      null,
      T(
        ["Nom", "Version", "Taille", "Description", ""],
        I.map((p) =>
          tr(
            "",
            p.n,
            mono(p.v),
            mono(oct(p.t)),
            p.d || "—",
            VITAL.test(p.n)
              ? "Essentiel"
              : p.dep
                ? "Utilisé par un autre"
                : bt("Supprimer", "d" + p.n, () =>
                    panneau(
                      "Supprimer « " + p.n + " » ?",
                      [h("p", "", "Les fonctions qui en dépendent s’arrêteront.")],
                      "Supprimer",
                      () => paquet("remove", p.n, "« " + p.n + " » est supprimé."),
                      true,
                    ),
                  ),
          ),
        ),
        X.pk ? "Aucun logiciel." : raison("page-logiciels"),
      ),
    ),
  ];
}
