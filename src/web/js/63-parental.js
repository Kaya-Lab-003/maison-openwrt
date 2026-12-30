/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Parental control: pause and schedules on one page.
 * FR: Contrôle parental : pause et horaires sur une seule page.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
{
  // EN: The schedule screen (56-horaires.js) is reused below the list of devices.
  // FR : L’écran des horaires (56-horaires.js) est réutilisé sous la liste des appareils.
  const horaires = V.horaires[2];
  V.horaires = [
    "Au quotidien",
    "Contrôle parental",
    (s) => {
      if (!ma) return h("p", "doux", "Chargement…");
      const c = horloge(),
        H = ma.filter((z) => z[".type"] === "horaire");
      return [
        partie(
          "Appareils",
          null,
          T(
            ["Appareil", "En ce moment", "Horaire", ""],
            parc(s)
              .filter((d) => d.macaddr)
              .map((d) => {
                const b = bloc(d.macaddr),
                  x = H.find((z) => mac(z.mac) === mac(d.macaddr)),
                  coupe = x && x.enabled !== "0" && c && coupeMaintenant(x, c);
                return tr(
                  "",
                  h("td", {}, h("span", "avecico", ico(d.genre), d.nom)),
                  et(!b && !coupe, b ? "En pause" : coupe ? "Coupé par l’horaire" : "Autorisé"),
                  x ? mono(x.start + " à " + x.stop) : h("span", "doux", "Aucun"),
                  h(
                    "td",
                    "mono",
                    bt(b ? "Reprendre" : "Pause", "z" + d.macaddr, () => couper(d, d.nom, !!b)),
                    bt("Horaire", "y" + d.macaddr, () => editerHoraire(x || null, d.macaddr)),
                  ),
                );
              }),
            "Aucun appareil n’a reçu d’adresse.",
          ),
        ),
        partie("Horaires", null, horaires(s)),
        partie(
          "Page de blocage",
          null,
          h("p", "", "Choisis le message affiché quand Internet est coupé."),
          h("br"),
          bt("Régler la page", "vb", () => aller("blocage")),
        ),
      ];
    },
    1,
    V.horaires[4],
  ];
}
