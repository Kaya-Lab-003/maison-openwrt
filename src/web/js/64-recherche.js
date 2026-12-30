/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Quick search (Ctrl+K): screens, devices, words from everyday life.
 * FR: Recherche rapide (Ctrl+K) : écrans, appareils, mots de tous les jours.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Everyday words that should find a screen, in French and English, without accents.
// FR : Mots de tous les jours qui doivent trouver un écran, en français et en anglais, sans accents.
const MOTS = {
  filtre: "pub adblock dns adguard filtre famille ads",
  invites: "invite guest ami visiteur",
  horaires: "enfant parent coucher pause couper kids bedtime",
  redir: "port ouvrir jeu forward nat open",
  vpn: "wireguard tunnel exterieur remote",
  diag: "panne marche pas lent ping test slow broken",
  wifi: "mot de passe ssid canal password sans fil",
  dns: "adresse fixe reservation bail lease",
  reglages: "sauvegarde redemarrer mot de passe heure mise a jour backup reboot password upgrade",
  regles: "firewall pare-feu bloquer",
  vlan: "prise separer",
  logiciels: "paquet package opkg apk",
};
// EN: Lower case without accents, so that "invite" finds "invité".
// FR : Minuscules sans accents, pour que « invite » trouve « invité ».
const plat = (t) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// EN: Ctrl+K: screens, devices and LuCI pages. Arrows to move, Enter to open, Escape to close.
// FR : Ctrl+K : écrans, appareils et pages LuCI. Flèches pour bouger, Entrée pour ouvrir, Échap pour fermer.
function rechercher() {
  if ($("app").hidden || !S || $("dlg").open || $("pal").open) return;
  const R = [
      ...Object.entries(V).map(([k, v]) => [
        ICONE[k] || "ecran",
        v[1],
        v[0],
        () => aller(k),
        v[1] + " " + _(v[1]) + " " + (MOTS[k] || "") + " " + (_(INTRO[k] || "")),
      ]),
      ...parc(S).map((d) => [
        d.genre,
        d.nom,
        "Appareil",
        () => voirAppareil(d),
        d.nom + " " + d.ipaddr + " " + d.macaddr,
      ]),
      ...(luciMenu || []).flatMap(([t, l]) =>
        l.map(([p, n]) => ["ecran", n, "LuCI avancé", () => aller("luci/" + p), n + " " + p]),
      ),
    ].map((z) => [...z, plat(z[4])]),
    i = h("input", {
      type: "text",
      id: "pq",
      placeholder: "Écran, appareil ou mot : pub, invité, port…",
      "aria-label": "Rechercher",
      autocomplete: "off",
    }),
    l = h("div", { id: "pl", role: "group", "aria-label": "Résultats" });
  let sel = 0,
    L = [];
  const partir = (z) => {
      $("pal").close();
      z[3]();
    },
    montrer = () => {
      const q = plat(i.value.trim()).split(/\s+/).filter(Boolean);
      L = R.filter((z) => q.every((m) => z[5].includes(m)))
        .sort((a, b) => plat(_(b[1])).startsWith(q[0] || "\n") - plat(_(a[1])).startsWith(q[0] || "\n"))
        .slice(0, 9);
      sel = Math.min(sel, Math.max(0, L.length - 1));
      l.replaceChildren(
        ...(L.length
          ? L.map((z, j) =>
              h(
                "button",
                { type: "button", class: "res" + (j === sel ? " on" : ""), tabindex: "-1", on: () => partir(z) },
                ico(z[0]),
                h("span", "", z[1]),
                h("small", "", z[2]),
              ),
            )
          : [h("p", "doux", "Aucun résultat.")]),
      );
    };
  i.oninput = () => {
    sel = 0;
    montrer();
  };
  i.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + L.length) % (L.length || 1);
      montrer();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (L[sel]) partir(L[sel]);
    }
  };
  $("pal").replaceChildren(i, l);
  montrer();
  $("pal").showModal();
}
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    rechercher();
  }
});
$("pal").onclick = (e) => e.target === $("pal") && $("pal").close();
$("br").onclick = rechercher;
