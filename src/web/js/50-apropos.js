/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: About Maison.
 * FR: À propos de Maison.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const VERSION = "@VERSION@",
  DEPOT = "@DEPOT@";
const vueApropos = () =>
  h(
    "div",
    "grille",
    W(
      "Maison",
      "w6",
      DL([
        ["Version", VERSION],
        ["Créé par", "Adnen Yakoubi"],
        ["Marque", "Kaya Lab"],
        ["Licence", "MIT"],
      ]),
      DEPOT
        ? h(
            "p",
            "",
            h("br"),
            h(
              "a",
              { href: DEPOT, target: "_blank", rel: "noopener noreferrer" },
              "Code source et mises à jour",
            ),
          )
        : null,
    ),
    W(
      "À savoir",
      "w6",
      h("p", "", "Maison est un projet indépendant. Il n’est ni affilié à OpenWrt, ni approuvé par lui."),
      h("p", "doux", "OpenWrt et LuCI appartiennent à leurs auteurs respectifs."),
    ),
  );
