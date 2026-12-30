/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Connection check, step by step, in plain words.
 * FR: Vérification de la connexion, étape par étape, en mots simples.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Follows the path outwards (source, internet, DNS) and gives the first real cause as the verdict.
// FR : Suit le chemin vers l’extérieur (source, Internet, DNS) et donne la première vraie cause comme verdict.
function verification() {
  const l = h("ol", { class: "etapes", "aria-live": "polite" }),
    v = h("p", "verdict"),
    b = h("button", { class: "b", type: "button" }, "Vérifier ma connexion");
  const ping = async (a) => {
    if (demo) return true;
    const r = await sortie("/bin/ping", ["-c", "2", "-W", "2", a]);
    return r && / 0% packet loss|\b[12] (packets )?received/.test(r.t);
  };
  b.onclick = async () => {
    b.disabled = true;
    l.replaceChildren();
    v.textContent = "";
    let fin = "";
    const pas = async (t, f, mal, arret) => {
      const e = h("li", {}, et(null, t));
      l.append(e);
      let ok = false;
      try {
        ok = await f();
      } catch (x) {}
      e.replaceChildren(et(!!ok, t), ok ? "" : h("span", "sous", mal));
      if (!ok && arret && !fin) fin = mal;
      return ok;
    };
    const lien = await pas(
      "Le routeur a une source Internet",
      () => !!S.net,
      "Aucune source. Vérifie le câble sur la prise WAN, ou choisis une source dans Wi-Fi.",
      1,
    );
    if (lien) {
      const gw = S.gw ? await ping(S.gw) : false,
        web = await pas(
          "Internet répond",
          async () => (await ping("1.1.1.1")) || (await ping("9.9.9.9")),
          gw
            ? "La box de ton fournisseur répond, mais pas Internet. La panne est chez lui : redémarre la box."
            : "Ni la box, ni Internet ne répondent. Redémarre la box, puis le routeur.",
          1,
        ),
        dns = await pas(
          "Les noms de sites sont traduits (DNS)",
          async () => ((await resoudre("openwrt.org")) || []).length > 0,
          web
            ? "Le DNS ne répond pas. Essaie un autre choix dans Blocage des pubs."
            : "Normal tant qu’Internet ne répond pas.",
          web,
        );
      if (S.src)
        await pas(
          "Le signal de la source est bon",
          () => S.src.signal >= -70,
          "Signal faible : rapproche le routeur de sa source.",
          web && dns,
        );
    }
    const m = S.i.memory || {};
    await pas(
      "Le routeur a assez de mémoire",
      () => !m.total || (m.available || m.free) > 12582912,
      "Mémoire presque pleine. Redémarre le routeur dans Réglages.",
      1,
    );
    v.textContent = _(
      fin || "Tout fonctionne côté routeur. Si un seul appareil a un problème, éteins puis rallume son Wi-Fi.",
    );
    b.disabled = false;
  };
  return W("Un problème de connexion ?", "w12", b, l, v);
}
{
  // EN: Ping, traceroute and DNS lookup stay available under the check.
  // FR : Ping, traceroute et résolution DNS restent disponibles sous la vérification.
  const outils = V.diag[2];
  V.diag = [
    "Au quotidien",
    "Diagnostic",
    () => (admin ? [verification(), partie("Outils avancés", null, outils())] : racine()),
    0,
    null,
    1,
  ];
}
