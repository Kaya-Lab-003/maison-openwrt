/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Access schedules per device.
 * FR: Horaires d’accès par appareil.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const JR = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."].map(_),
  joursTxt = (d) =>
    d.length === 7
      ? "Tous les jours"
      : [...d]
          .sort()
          .map((x) => JR[x - 1])
          .join(" ") || "Aucun";
function horloge() {
  if (!sy) return null;
  const z =
    !sy.timezone || /^(UTC|GMT0)$/.test(sy.timezone)
      ? "UTC"
      : sy.timezone === "EST5EDT,M3.2.0,M11.1.0"
        ? "America/Toronto"
        : (sy.zonename || "").replace(/ /g, "_");
  try {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: z || undefined,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date())
        .map((x) => [x.type, x.value]),
    );
    if (!z) return null;
    const j = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1;
    return { j, m: +p.hour * 60 + +p.minute, txt: JR[j - 1] + " " + p.hour + ":" + p.minute };
  } catch (e) {
    return null;
  }
}
const enMin = (t) => {
  const [a, b] = String(t).split(":");
  return a * 60 + +b;
};
function coupeMaintenant(x, c) {
  const a = enMin(x.start),
    b = enMin(x.stop),
    d = liste(x.days).map(Number),
    hier = ((c.j + 5) % 7) + 1;
  return a < b
    ? d.includes(c.j) && c.m >= a && c.m < b
    : (d.includes(c.j) && c.m >= a) || (d.includes(hier) && c.m < b);
}
function editerHoraire(x, m) {
  const r = x || {},
    D = S.l.map((z) => [mac(z.macaddr), ((fiche(z.macaddr) || {}).name || z.hostname || "Sans nom") + " (" + z.ipaddr + ")"]);
  if (x && !D.some((z) => z[0] === mac(x.mac))) D.push([mac(x.mac), x.name || x.mac]);
  if (!D.length) return dire("Aucun appareil connecté pour l’instant.");
  const ap = choix(D, mac(r.mac || m)),
    a = h("input", { type: "time", value: r.start || "20:30", required: true }),
    b = h("input", { type: "time", value: r.stop || "07:00", required: true }),
    d0 = x ? liste(r.days) : ["1", "2", "3", "4", "5", "6", "7"],
    J = JR.map((t, i) =>
      h("input", { type: "checkbox", value: String(i + 1), checked: d0.includes(String(i + 1)) }),
    );
  const go = () => {
    const l = S.l.find((z) => mac(z.macaddr) === ap.value),
      v = {
        name: propre((l && ((fiche(l.macaddr) || {}).name || l.hostname)) || r.name || ap.value.replace(/:/g, "-")),
        mac: ap.value,
        start: a.value.slice(0, 5),
        stop: b.value.slice(0, 5),
        days: J.filter((z) => z.checked).map((z) => z.value),
        enabled: r.enabled === "0" ? "0" : "1",
      };
    return appliquer(
      "maison",
      ecrire("maison", "horaire", x, "horaire_", v),
      "Horaire enregistré pour " + v.name + ".",
    );
  };
  go.verifie = () =>
    !J.some((z) => z.checked)
      ? "Choisis au moins un jour."
      : a.value === b.value
        ? "Les deux heures doivent être différentes."
        : "";
  panneau(
    x ? "Modifier l’horaire" : "Nouvel horaire",
    [
      champ("Appareil", ap),
      h("div", "duo", champ("Couper Internet à", a), champ("Rétablir à", b)),
      h(
        "div",
        {},
        "Jours",
        h(
          "div",
          { class: "jours", role: "group", "aria-label": "Jours" },
          J.map((e, i) => h("label", {}, e, JR[i])),
        ),
      ),
      h(
        "p",
        "doux",
        "Si la coupure passe minuit, elle compte pour le jour où elle commence. Ne choisis pas l’appareil que tu utilises en ce moment, sauf si c’est voulu.",
      ),
    ],
    "Enregistrer",
    go,
  );
}
