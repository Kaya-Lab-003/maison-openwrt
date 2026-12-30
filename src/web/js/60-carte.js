/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Home page: network map, status tiles, shortcuts.
 * FR: Accueil : carte du réseau, tuiles d’état, raccourcis.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Shortcuts phrased as tasks: screen, title, detail.
// FR : Raccourcis formulés comme des tâches : écran, titre, détail.
const RACCOURCIS = [
  ["invites", "Créer un Wi-Fi pour les invités", "Séparé de ton réseau, avec un code QR à scanner"],
  ["filtre", "Bloquer les pubs", "Sur tous les appareils, sans rien y installer"],
  ["horaires", "Fixer une heure de coucher", "Internet se coupe le soir sur l’appareil choisi"],
  ["vpn", "Rejoindre la maison de l’extérieur", "Ton téléphone passe par un tunnel chiffré"],
  ["redir", "Ouvrir un port", "Pour un jeu, une caméra ou un serveur"],
  ["diag", "Internet ne marche pas ?", "Vérifie toute la connexion en un clic"],
];
// EN: Branches of the map, fastest link first, and their colour class.
// FR : Branches de la carte, le lien le plus rapide d’abord, et leur classe de couleur.
const ORDRE = ["Wi-Fi 6 GHz", "Wi-Fi 5 GHz", "Wi-Fi 2,4 GHz", "Câble", "Sans activité récente"],
  CLASSE = { "Wi-Fi 6 GHz": "l6", "Wi-Fi 5 GHz": "l5", "Wi-Fi 2,4 GHz": "l2", Câble: "lc" };
// EN: Home page: status tiles, live map (source, router, devices by link), then shortcuts.
// FR : Accueil : tuiles d’état, carte en direct (source, routeur, appareils par lien), puis raccourcis.
function vueCarte(s) {
  const P = parc(s),
    a = conseils(s),
    d = s.deb[s.dev],
    ici = P.filter((x) => x.lien !== "Sans activité récente"),
    tuile = (k, i, t, v, n, vers, mal) =>
      h(
        "button",
        { class: "tuile" + (mal ? " mal" : ""), type: "button", "data-k": "t" + k, on: () => aller(vers) },
        ico(i),
        h("span", "", t),
        h("b", "num", v),
        h("small", "", n),
      ),
    noeud = (k, c, i, t, n, vers) =>
      h(
        "button",
        { class: "noeud " + c, type: "button", "data-k": "n" + k, on: () => aller(vers) },
        ico(i),
        h("b", "", t),
        h("small", "", n),
      );
  return h(
    "div",
    "grille",
    h(
      "div",
      "tuiles w12",
      tuile(
        "i",
        "internet",
        "Internet",
        s.net ? "Connecté" : "Déconnecté",
        s.net ? (s.src ? "Par le Wi-Fi « " + (s.src.ssid || "?") + " »" : "Par câble") : "Clique pour vérifier",
        s.net ? "interfaces" : "diag",
        !s.net,
      ),
      tuile("a", "appareils", "Appareils", String(ici.length), P.length + " connus", "appareils"),
      tuile(
        "d",
        "trafic",
        "Débit",
        d ? bit(d[0]) : "…",
        d ? "Envoi " + bit(d[1]) : "Mesure en cours…",
        "trafic",
      ),
      tuile(
        "s",
        "diag",
        "Santé",
        a.length ? a.length + " à regarder" : "Tout va bien",
        a.length ? a[0].querySelector("b").textContent : "Rien à signaler.",
        a.length ? "etat" : "diag",
        a.length,
      ),
    ),
    h(
      "section",
      { class: "w w12 carte", "aria-label": "Carte du réseau" },
      h(
        "div",
        "plan",
        noeud(
          "i",
          s.net ? "" : "mal",
          "internet",
          "Internet",
          s.net ? (s.ip(s.net) || {}).address || "Connecté" : "Déconnecté",
          s.net ? "interfaces" : "diag",
        ),
        h("i", "fil" + (s.net ? "" : " mal")),
        noeud("r", "rt", "routeur", s.b.hostname || "Routeur", (s.ip(s.lan) || {}).address || "", "etat"),
        h(
          "div",
          "branches",
          ORDRE.map((o) => [o, P.filter((x) => x.lien === o)])
            .filter((z) => z[1].length)
            .map(([o, L]) => {
              const calme = !CLASSE[o],
                vus = calme && !X.calme ? [] : L;
              return h(
                "div",
                "branche " + (CLASSE[o] || "lz"),
                h("h3", "", o, " ", h("span", "num", "(" + L.length + ")")),
                h(
                  "div",
                  "puces",
                  vus.map((x) => {
                    const b = x.macaddr && bloc(x.macaddr);
                    return h(
                      "button",
                      {
                        class: "puce" + (b ? " coupe" : ""),
                        type: "button",
                        "data-k": "p" + (x.macaddr || x.ipaddr),
                        on: () => voirAppareil(x),
                      },
                      ico(x.genre),
                      h("span", "", x.nom),
                      b ? h("small", "", "En pause") : null,
                    );
                  }),
                  calme
                    ? h(
                        "button",
                        {
                          class: "l",
                          type: "button",
                          "data-k": "calme",
                          "aria-expanded": String(!!X.calme),
                          on: () => {
                            X.calme = !X.calme;
                            dessiner();
                          },
                        },
                        X.calme ? "Replier" : "Afficher",
                      )
                    : null,
                ),
              );
            }),
          P.length ? null : h("p", "doux", "Aucun appareil pour l’instant."),
        ),
      ),
      h("p", "doux", "Clique sur un appareil pour le nommer, le mettre en pause ou lui fixer un horaire."),
    ),
    h(
      "section",
      "w12",
      h("h2", "", "Que veux-tu faire ?"),
      h(
        "div",
        "taches",
        RACCOURCIS.map(([k, t, n]) =>
          h(
            "button",
            { class: "tache", type: "button", "data-k": "r" + k, on: () => aller(k) },
            ico(k),
            h("b", "", t),
            h("small", "", n),
          ),
        ),
      ),
    ),
    a.length ? W("À regarder", "w12", h("ul", "avis", a)) : null,
  );
}
V.carte = ["Au quotidien", "Carte du réseau", vueCarte];
