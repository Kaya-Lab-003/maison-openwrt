/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Ad blocking by DNS, for the whole house.
 * FR: Blocage des pubs par le DNS, pour toute la maison.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Public filtering DNS services. To add one: name, two servers, description, provider.
// FR : Services DNS filtrants publics. Pour en ajouter un : nom, deux serveurs, description, fournisseur.
const FILTRES = {
    std: ["Sans pub", ["94.140.14.14", "94.140.15.15"], "Bloque les pubs, les pisteurs et l’hameçonnage.", "AdGuard DNS"],
    fam: [
      "Famille",
      ["94.140.14.15", "94.140.15.16"],
      "Comme « Sans pub », et bloque aussi les sites pour adultes.",
      "AdGuard DNS",
    ],
    q9: ["Sites dangereux", ["9.9.9.9", "149.112.112.112"], "Bloque les sites malveillants, pas les pubs.", "Quad9"],
  },
  locauxDns = (d) => liste(d.server).filter((q) => q[0] === "/"),
  force = () => (fw || []).find((z) => z[".name"] === "dns_force");
// EN: Reads the choice back from dnsmasq. Anything we do not recognise is "custom" and is never replaced silently.
// FR : Retrouve le choix dans dnsmasq. Tout ce qui n’est pas reconnu est « perso » et n’est jamais remplacé sans demander.
function filtreActuel(d) {
  const S = liste(d.server).filter((q) => q[0] !== "/");
  return !S.length
    ? "off"
    : Object.keys(FILTRES).find(
        (k) => d.noresolv === "1" && S.length === 2 && FILTRES[k][1].every((q) => S.includes(q)),
      ) || "perso";
}
// EN: Per-domain servers (/office.lan/10.0.0.1) are kept. noresolv stops the provider DNS from letting ads back in.
// FR : Les serveurs par domaine (/bureau.lan/10.0.0.1) sont gardés. noresolv empêche le DNS du fournisseur de laisser revenir les pubs.
function poserFiltre(k, d) {
  const loc = locauxDns(d),
    ot = (k === "off" ? ["server", "noresolv"] : []).filter((o) => o in d),
    go = () =>
      appliquer(
        "dhcp",
        k === "off"
          ? [
              ["delete", { section: d[".name"], options: ot }],
              ...(loc.length ? [["set", { section: d[".name"], values: { server: loc } }]] : []),
            ]
          : [
              [
                "set",
                { section: d[".name"], values: { server: [...loc, ...FILTRES[k][1]], noresolv: "1" } },
              ],
            ],
        k === "off"
          ? "Filtre désactivé. Le DNS de ta source Internet reprend."
          : "Filtre « " + _(FILTRES[k][0]) + " » activé pour toute la maison.",
      );
  if (filtreActuel(d) !== "perso") return go();
  panneau(
    "Remplacer tes serveurs DNS ?",
    [
      h("p", "", "Tu utilises des serveurs choisis à la main. Ils seront remplacés :"),
      h("pre", "", liste(d.server).join("\n")),
    ],
    "Remplacer",
    go,
  );
}
// EN: Runs a diagnostic tool; its folder changes between OpenWrt versions, so the other one is tried too.
// FR : Lance un outil de diagnostic ; son dossier change selon la version d’OpenWrt, l’autre est donc essayé aussi.
async function sortie(cmd, args) {
  const F = (b) => brut([["file", "exec", { command: b, params: args }]], 40000);
  let [x] = await F(cmd);
  if (x && x.code === 4) [x] = await F(cmd.startsWith("/bin/") ? "/usr" + cmd : cmd.slice(4));
  return x && x.code === 0 ? { code: x.v.code || 0, t: (x.v.stdout || "") + (x.v.stderr || "") } : null;
}
// EN: Addresses returned for a name, without the address of the DNS server itself.
// FR : Adresses données pour un nom, sans celle du serveur DNS lui-même.
async function resoudre(nom) {
  if (demo) return nom === "doubleclick.net" ? ["0.0.0.0"] : ["203.0.113.8"];
  const r = await sortie("/usr/bin/nslookup", [nom, "127.0.0.1"]),
    i = r ? r.t.search(/^Name:/m) : -1;
  return !r ? null : i < 0 ? [] : [...r.t.slice(i).matchAll(/^Address[^:]*:\s*(\S+)/gm)].map((z) => z[1]);
}
// EN: A blocked name answers 0.0.0.x or nothing; a normal site must still answer.
// FR : Un nom bloqué répond 0.0.0.x ou rien ; un site normal doit encore répondre.
async function testerFiltre() {
  dire("Test en cours…", 0);
  try {
    const [pub, ok] = [await resoudre("doubleclick.net"), await resoudre("openwrt.org")];
    dire(
      !pub || !ok
        ? "Test impossible : l’outil nslookup ne répond pas."
        : !ok.length
          ? "Le DNS ne répond pas. Vérifie la connexion dans Diagnostic."
          : pub.every((q) => /^0\.|^::[0-9a-f]{0,2}$/i.test(q))
            ? "Ça marche : une adresse de pub connue est bloquée, un site normal s’ouvre."
            : "Pas de blocage : l’adresse de pub répond encore.",
      12000,
    );
  } catch (e) {
    dire("Le routeur n’a pas répondu à temps.");
  }
}
function vueFiltre() {
  if (!admin) return racine();
  const c = charge("dhcp");
  if (c) return c;
  const d = de("dhcp", "dnsmasq")[0];
  if (!d) return h("p", "", "Le serveur DNS du routeur est introuvable.");
  const k = filtreActuel(d),
    f = force(),
    carte = (q, t, n, m) =>
      h(
        "button",
        {
          class: "tache",
          type: "button",
          "aria-pressed": String(k === q),
          "data-k": "f" + q,
          on: () => k !== q && poserFiltre(q, d),
        },
        ico(q === "off" ? "internet" : q === "fam" ? "horaires" : "filtre"),
        h("b", "", t),
        h("small", "", n),
        m ? h("small", "", m) : null,
      );
  return [
    k === "perso"
      ? h(
          "div",
          "bloc",
          h("h2", "", "Serveurs choisis à la main"),
          h("p", "", liste(d.server).join(", ")),
          bt("Voir dans DHCP et DNS", "vd", () => aller("dns")),
        )
      : null,
    h(
      "div",
      "taches quatre",
      carte("off", "Aucun filtre", "Le DNS de ta source Internet, sans blocage."),
      Object.entries(FILTRES).map(([q, z]) => carte(q, z[0], z[2], "Service : " + z[3])),
    ),
    h(
      "div",
      "grille",
      W(
        "Vérifier",
        "w6",
        h("p", "", "Demande au routeur l’adresse d’une régie publicitaire et celle d’un site normal."),
        h("br"),
        bt("Tester maintenant", "tf", testerFiltre),
      ),
      W(
        "Appareils qui contournent",
        "w6",
        h(
          "p",
          "",
          inter("df", !!f, "Obliger les appareils à utiliser le DNS du routeur", () =>
            f
              ? appliquer("firewall", [["delete", { section: "dns_force" }]], "Chaque appareil choisit son DNS.")
              : appliquer(
                  "firewall",
                  [
                    [
                      "add",
                      {
                        type: "redirect",
                        name: "dns_force",
                        values: {
                          name: "Maison DNS",
                          src: "lan",
                          src_dport: "53",
                          proto: ["tcp", "udp"],
                          family: "any",
                          target: "DNAT",
                        },
                      },
                    ],
                  ],
                  "Les appareils passent maintenant par le DNS du routeur.",
                ),
          ),
          " ",
          h("span", "", "Obliger les appareils à utiliser le DNS du routeur"),
        ),
        h(
          "p",
          "doux",
          "Utile pour une télé qui a son propre DNS. Un DNS chiffré, comme le « DNS privé » d’Android, passe quand même.",
        ),
      ),
      h(
        "p",
        "w12 doux",
        "Les pubs de YouTube et celles servies par le site lui-même passent encore. Le service choisi voit les noms des sites demandés. Si un site ne s’ouvre plus, choisis « Aucun filtre » pour vérifier.",
      ),
    ),
  ];
}
V.filtre = ["Au quotidien", "Blocage des pubs", vueFiltre, 0, 0, 0, ["dhcp"]];
