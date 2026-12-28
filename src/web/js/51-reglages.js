/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Settings, services, processes, password, backup.
 * FR: Réglages, services, processus, mot de passe, sauvegarde.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const racine = () => h("p", "", "Connecte-toi avec root pour voir cet écran.");
const ESS = new Set([
    "boot",
    "done",
    "network",
    "firewall",
    "uhttpd",
    "rpcd",
    "dnsmasq",
    "system",
    "log",
    "sysctl",
    "umount",
    "wpad",
    "ucitrack",
    "ubihealthd",
    "sysfixtime",
  ]),
  SV = {
    cron: "Tâches planifiées",
    dnsmasq: "DHCP et DNS",
    dropbear: "Accès SSH",
    firewall: "Pare-feu",
    network: "Réseau",
    odhcpd: "DHCP pour IPv6",
    sysntpd: "Heure par Internet",
    uhttpd: "Serveur web",
    wpad: "Wi-Fi",
    log: "Journal",
    rpcd: "Accès des interfaces web",
    maison: "Horaires et page de blocage",
    packet_steering: "Répartition du trafic entre processeurs",
  };
async function service(name, action, m) {
  try {
    dire("En cours…", 0);
    const [x] = await brut([["rc", "init", { name, action }]], 30000);
    if (x && x.code) throw Error("Refusé par le routeur (code " + x.code + ").");
    dire(m);
  } catch (e) {
    dire(
      e.name === "TimeoutError" || e instanceof TypeError
        ? "Pas de réponse. Le service redémarre peut-être encore."
        : e.message,
    );
  }
  boucle();
}
const zoneNav = () => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch (e) {
      return "UTC";
    }
  },
  trouveZone = (z) => {
    const k = [z, z.replace(/_/g, " "), z.replace(/ /g, "_")].find((q) => fuseaux && fuseaux[q]);
    return k && [k, fuseaux[k].tzstring];
  };
const secSys = (v) =>
  appliquer("system", [["set", { section: sy[".name"], values: v }]], "Réglages enregistrés.");
function changerFuseau(z) {
  const t = trouveZone(z);
  return t && t[1]
    ? secSys({ zonename: t[0], timezone: t[1] })
    : dire("Fuseau inconnu du routeur. Choisis-le dans Système, Réglages.");
}
function editerIdentite() {
  if (!sy) return;
  const n = txt(S.b.hostname || "", { maxlength: 63, required: true }),
    Z = Object.keys(fuseaux || {}).sort(),
    cur = (trouveZone(sy.zonename || "UTC") || [""])[0],
    z = choix(
      (Z.length ? Z : [cur || "UTC"]).map((q) => [q, q.replace(/_/g, " ")]),
      cur || "UTC",
    ),
    go = () => {
      const t = trouveZone(z.value);
      return secSys({ hostname: n.value.trim(), ...(t ? { zonename: t[0], timezone: t[1] } : {}) });
    };
  go.verifie = () =>
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(n.value.trim())
      ? ""
      : "Utilise des lettres sans accent, des chiffres et des tirets.";
  panneau("Identité du routeur", [champ("Nom du routeur", n), champ("Fuseau horaire", z)], "Enregistrer", go);
}
function changerMdp() {
  const a = h("input", { type: "password", autocomplete: "new-password", required: true }),
    b = h("input", { type: "password", autocomplete: "new-password", required: true }),
    go = async () => {
      const [x] = await brut([["luci", "setPassword", { username: "root", password: a.value }]], 15000).catch(
        () => [],
      );
      dire(
        x && x.code === 0 && x.v.result
          ? "Mot de passe de root changé."
          : "Le mot de passe n’a pas pu être changé.",
      );
    };
  go.verifie = () =>
    a.value.length < 10
      ? "Utilise au moins 10 caractères."
      : /[^\x20-\x7e]/.test(a.value)
        ? "Évite les accents, pour pouvoir le taper partout."
        : a.value !== b.value
          ? "Les deux mots de passe diffèrent."
          : "";
  panneau(
    "Mot de passe de root",
    [
      champ("Nouveau mot de passe", a),
      champ("Encore une fois", b),
      h("p", "doux", "Note-le avant de valider. Sans lui, il faudra réinitialiser le routeur."),
    ],
    "Changer le mot de passe",
    go,
  );
}
function sauvegarder() {
  if (demo) return dire("Pas de sauvegarde en démo.");
  const f = h(
    "form",
    { method: "post", action: "/cgi-bin/cgi-backup" },
    h("input", { type: "hidden", name: "sessionid", value: sid }),
  );
  document.body.append(f);
  f.submit();
  f.remove();
  dire("Téléchargement de la sauvegarde…");
}
function redemarrer() {
  panneau(
    "Redémarrer le routeur ?",
    [h("p", "", "Tous les appareils perdent Internet pendant deux minutes environ.")],
    "Redémarrer",
    async () => {
      try {
        await ordre("system", "reboot", {});
        sortir("Le routeur redémarre. Reconnecte-toi dans deux minutes.");
      } catch (e) {
        dire(e.message);
      }
    },
    true,
  );
}
