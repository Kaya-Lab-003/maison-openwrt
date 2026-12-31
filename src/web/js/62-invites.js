/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Guest Wi-Fi in one step, with a QR code to join.
 * FR: Wi-Fi invités en une étape, avec un code QR pour le rejoindre.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
// EN: Standard Wi-Fi QR format; these characters must be escaped.
// FR : Format standard des codes QR Wi-Fi ; ces caractères doivent être échappés.
const echapQr = (t) => t.replace(/([\\;,:"])/g, "\\$1");
function montrerQrWifi(ssid, cle) {
  const t = "WIFI:T:" + (cle ? "WPA" : "nopass") + ";S:" + echapQr(ssid) + ";" + (cle ? "P:" + echapQr(cle) + ";" : "") + ";";
  $("dlg").replaceChildren(
    h(
      "form",
      { method: "dialog" },
      h("h2", { id: "dt" }, "Rejoindre « " + ssid + " »"),
      h("p", "", "Scanne ce code avec l’appareil photo du téléphone."),
      dessinQr(t),
      cle ? DL([["Mot de passe", cle]]) : null,
      h("div", "act", h("button", "b", "Fermer")),
    ),
  );
  $("dlg").showModal();
}
// EN: The password is read only when asked for, and is not kept in memory.
// FR : Le mot de passe est lu seulement à la demande, et n’est pas gardé en mémoire.
async function qrWifi(x) {
  const [r] = await lireN([["uci", "get", { config: "wireless", section: x[".name"] }]]),
    k = r && r.values ? r.values.key || "" : null;
  if (k === null || (!k && x.encryption && x.encryption !== "none")) return dire("Mot de passe illisible.");
  montrerQrWifi(x.ssid || "", k);
}
// EN: One step: bridge, address, DHCP, firewall and Wi-Fi, applied together and rolled back together if it fails.
// FR : Une étape : pont, adresse, DHCP, pare-feu et Wi-Fi, appliqués ensemble et annulés ensemble en cas d’échec.
function nouvelInvite() {
  if (!wl || !radios().length) return dire("Ce routeur n’a pas de Wi-Fi.");
  let nom = "invites";
  for (let i = 2; S.n.some((z) => z.interface === nom) || ZN().includes(nom); i++) nom = "invites" + i;
  const ip = libre24(),
    act = radios().find((r) => r.disabled !== "1") || radios()[0];
  formulaire({
    titre: "Nouveau Wi-Fi invités",
    bouton: "Créer",
    champs: [
      { k: "ssid", t: "Nom du Wi-Fi", req: 1, d: langue === "fr" ? "Invites" : "Guests", v: ssidOk },
      {
        k: "key",
        t: "Mot de passe",
        req: 1,
        d: alea(langue === "fr" ? "bienvenue-" : "welcome-"),
        v: cleOk,
        a: "Tes invités pourront scanner un code QR.",
      },
      {
        k: "device",
        t: "Radio",
        g: "choix",
        o: radios().map((r) => [r[".name"], nomRadio(r) + (r.disabled === "1" ? " (éteinte)" : "")]),
        d: act[".name"],
        a: "2,4 GHz porte plus loin, 5 GHz va plus vite.",
      },
    ],
    note: "Les invités ont Internet, rien d’autre : ni tes appareils, ni le routeur. Le Wi-Fi de cette radio coupe quelques secondes.",
    agir: async (v) => {
      const ok = await appliquer(
        "network",
        [
          [
            "add",
            {
              type: "device",
              name: "pont_" + nom,
              values: { type: "bridge", name: "br-" + nom, bridge_empty: "1" },
            },
          ],
          ...reseauNeuf(nom, ip, "br-" + nom, true),
          ...allumer(v.device).map(([m, a]) => [m, { config: "wireless", ...a }]),
          [
            "add",
            {
              config: "wireless",
              type: "wifi-iface",
              name: alea("wifi_"),
              values: {
                device: v.device,
                mode: "ap",
                network: nom,
                ssid: v.ssid,
                // EN: WPA2 and WPA3 wherever the chip allows it, WPA2 alone otherwise.
                // FR : WPA2 et WPA3 partout où la puce le permet, WPA2 seul sinon.
                encryption: sansWpa3(v.device) ? "psk2" : "sae-mixed",
                key: v.key,
                isolate: "1",
                disabled: "0",
              },
            },
          ],
        ],
        "Wi-Fi « " + v.ssid + " » créé.",
      );
      if (ok) montrerQrWifi(v.ssid, v.key);
    },
  });
}
function vueInvites(s) {
  if (!admin) return racine();
  if (!C.network || E.network || !wl) return h("p", "doux", raison("network"));
  const N = de("network", "interface").filter((z) => creeIci(z[".name"]));
  return [
    T(
      ["Réseau", "Wi-Fi", "Connectés", "Actif", ""],
      N.flatMap((n) => {
        const k = n[".name"],
          I = wl.filter((z) => z[".type"] === "wifi-iface" && liste(z.network).includes(k)),
          sup = bt("Supprimer", "s" + k, () => supprimerReseau(k));
        return I.length
          ? I.map((x, i) => {
              const r = radios().find((q) => q[".name"] === x.device) || {},
                on = x.disabled !== "1" && r.disabled !== "1",
                w = s.w.filter((z) => z.mode === "Master" && z.ssid === x.ssid);
              return tr(
                on ? "" : "off",
                i ? "" : k,
                h("td", {}, x.ssid, h("span", "sous", nomRadio(r))),
                mono(w.reduce((t, z) => t + z.sta.length, 0)),
                inter("w" + x[".name"], on, "Activer " + x.ssid, () => basculerWifi(x, on, w[0], false)),
                h("td", "mono", bt("Code QR", "q" + x[".name"], () => qrWifi(x)), i ? null : sup),
              );
            })
          : [tr("", k, h("span", "doux", "Aucun Wi-Fi"), "—", "", h("td", "mono", sup))];
      }),
      "Aucun réseau invité. Crée-en un : il est séparé de tes appareils.",
    ),
    h(
      "p",
      "doux",
      "Pour des objets connectés ou une prise dédiée, utilise plutôt Interfaces ou VLAN et prises.",
    ),
  ];
}
V.invites = [
  "Au quotidien",
  "Wi-Fi invités",
  vueInvites,
  0,
  () => bt("Nouveau Wi-Fi invités", "nvi", nouvelInvite, 1),
  0,
  ["network"],
];
