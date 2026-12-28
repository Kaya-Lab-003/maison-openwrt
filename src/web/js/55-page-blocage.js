/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Block page shown to devices without internet.
 * FR: Page montrée aux appareils sans Internet.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const PT = "Internet n’est pas autorisé",
  PM = "L’accès à Internet est coupé pour cet appareil. Adresse-toi à l’administrateur du réseau.",
  pageCfg = () => (ma || []).find((z) => z[".name"] === "page") || {};
const ecrirePage = (v, m) =>
  appliquer(
    "maison",
    [
      pageCfg()[".name"]
        ? ["set", { section: "page", values: v }]
        : ["add", { type: "page", name: "page", values: v }],
    ],
    m,
  );
function editerPage() {
  const p = pageCfg(),
    N = (e) => e.value.replace(/\s+/g, " ").trim(),
    t = txt(p.titre || _(PT), { maxlength: 80, required: true }),
    m = h("textarea", { maxlength: 300, required: true, style: "font:inherit;background:var(--carte)" });
  m.value = p.message || _(PM);
  const go = () => ecrirePage({ titre: N(t), message: N(m) }, "Texte de la page enregistré.");
  go.verifie = () => (N(t) && N(m) ? "" : "Écris un titre et un message.");
  panneau("Texte de la page", [champ("Titre", t), champ("Message", m)], "Enregistrer", go);
}
