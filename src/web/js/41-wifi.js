/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Wi-Fi: networks, radios, scan, safe change of source.
 * FR: Wi-Fi : réseaux, radios, recherche, changement de source sûr.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const CH = [
    ["sae-mixed", "WPA2 et WPA3 (conseillé)"],
    ["sae", "WPA3 seulement"],
    ["psk2", "WPA2 seulement"],
    ["none", "Aucune (réseau ouvert)"],
  ],
  nomCh = (e) =>
    ({ none: "Aucune", "psk2+ccmp": "WPA2" })[e] ||
    (CH.find((c) => c[0] === e) || [, e || "Aucune"])[1].replace(/ \(.*| seulement/, "");
// EN: One version for every router: WPA3 is offered wherever the chip supports it. Broadcom chips (brcmfmac driver, e.g. Netgear R8000) cannot broadcast it, so only they get WPA2. Tested per radio, on the chip name first, then on the model when the name is unknown.
// FR : Une seule version pour tous les routeurs : WPA3 est proposé partout où la puce le permet. Les puces Broadcom (pilote brcmfmac, ex. Netgear R8000) ne savent pas le diffuser : elles seules ont WPA2. Test radio par radio, sur le nom de la puce, puis sur le modèle si ce nom est inconnu.
const estBrcm = (i) => {
    const n = ((i && i.hardware) || {}).name || "",
      b = S.b || {};
    return /bcm|broadcom/i.test(n) || (/^$|generic|unknown/i.test(n) && /bcm/i.test((b.model || "") + " " + ((b.release || {}).target || "")));
  },
  sansWpa3 = (radio) => estBrcm((S.radios.find((z) => z[0] === radio) || [])[1]),
  sansWpa3Phy = (phy) => (S ? S.radios : []).some(([, i]) => i.phy === phy && estBrcm(i));
const radios = () => (wl || []).filter((z) => z[".type"] === "wifi-device"),
  nomRadio = (r) =>
    ({ "2g": "2,4 GHz", "5g": "5 GHz", "6g": "6 GHz", "60g": "60 GHz" })[r.band] || r[".name"],
  cleOk = (k) =>
    /^[\x20-\x7e]{8,63}$/.test(k) ? "" : "Le mot de passe Wi-Fi doit avoir 8 à 63 caractères, sans accents.",
  ssidOk = (n) => (new TextEncoder().encode(n).length > 32 ? "Ce nom est trop long." : "");
const locaux = () =>
    S.n.filter((i) => i.proto === "static" && i.interface !== "loopback").map((i) => i.interface),
  estIsole = (n) => n && n !== "lan" && !((zone(n) || {}).name === "lan");
function vueWifi(s) {
  const L = [];
  if (!wl) {
    s.w
      .filter((w) => w.ssid)
      .forEach((w) =>
        L.push(
          tr(
            "",
            w.ssid,
            w.mode === "Master" ? "Diffusé" : "Source Internet",
            et(true, "Actif"),
            (w.encryption || {}).enabled === false
              ? h("span", "err", "Aucune")
              : ((w.encryption || {}).wpa || []).map((v) => "WPA" + v).join(" et ") || "—",
            "—",
            w.mode === "Master"
              ? w.sta.length + " connecté" + (w.sta.length > 1 ? "s" : "")
              : mono(w.signal + " dBm"),
            "",
            "",
          ),
        ),
      );
    return [
      admin ? h("p", "doux", "Chargement…") : h("p", "doux", "Connecte-toi avec root pour régler le Wi-Fi."),
      h("br"),
      T(
        ["Réseau", "Rôle", "État", "Sécurité", "Réseau local", "Appareils ou signal", "", ""],
        L,
        "Aucun Wi-Fi actif.",
      ),
    ];
  }
  radios().forEach((r) => {
    const n = r[".name"],
      info = (s.radios.find((z) => z[0] === n) || [])[1] || {},
      off = r.disabled === "1";
    L.push(
      h(
        "tr",
        "gr",
        h(
          "td",
          { colspan: 6 },
          nomRadio(r) +
            (off ? ", radio éteinte" : info.channel ? ", canal " + info.channel : "") +
            (info.htmode ? ", " + largeur(info.htmode) : ""),
        ),
        h(
          "td",
          { colspan: 2, class: "mono" },
          bt("Régler la radio", "ra" + n, () => reglerRadio(r)),
          bt("Ajouter un réseau", "aj" + n, () => editerWifi(null, n)),
          bt("Chercher une source", "sc" + n, () => scanner(r)),
        ),
      ),
    );
    const I = wl.filter((z) => z[".type"] === "wifi-iface" && z.device === n);
    I.forEach((x) => {
      const w = s.w.find(
          (z) => z.ssid === x.ssid && z.phy === info.phy && (z.mode === "Client") === (x.mode === "sta"),
        ),
        act = x.disabled !== "1" && !off,
        sta = x.mode === "sta";
      L.push(
        tr(
          act ? "" : "off",
          x.ssid || "Sans nom",
          sta ? "Source Internet" : x.mode === "ap" ? "Diffusé" : x.mode,
          off
            ? et(null, "Radio éteinte")
            : !act
              ? et(null, "Désactivé")
              : w
                ? et(true, "Actif")
                : et(false, "Ne répond pas"),
          !x.encryption || x.encryption === "none" ? h("span", "err", "Aucune") : nomCh(x.encryption),
          liste(x.network).join(", ") || "—",
          !w
            ? "—"
            : sta
              ? mono(w.signal + " dBm, " + qual(w.signal))
              : w.sta.length + " connecté" + (w.sta.length > 1 ? "s" : ""),
          inter("w" + x[".name"], act, "Activer " + (x.ssid || "ce réseau"), () =>
            basculerWifi(x, act, w, sta),
          ),
          h(
            "td",
            "mono",
            bt("Modifier", "m" + x[".name"], () => editerWifi(x, n)),
            bt("Supprimer", "s" + x[".name"], () =>
              panneau(
                "Supprimer « " + (x.ssid || "ce réseau") + " » ?",
                [
                  h(
                    "p",
                    "",
                    sta && w && s.src === w
                      ? "C’est ta source Internet actuelle : tout le réseau perdra Internet."
                      : "Les appareils connectés à ce réseau perdront leur connexion.",
                  ),
                ],
                "Supprimer",
                () => appliquer("wireless", [["delete", { section: x[".name"] }]], "Réseau Wi-Fi supprimé."),
                true,
              ),
            ),
          ),
        ),
      );
    });
    if (!I.length) L.push(tr("off", "Aucun réseau", "", "", "", "", "", "", ""));
  });
  return T(
    ["Réseau", "Rôle", "État", "Sécurité", "Réseau local", "Appareils ou signal", "Actif", ""],
    L,
    "Ce routeur n’a pas de Wi-Fi.",
  );
}
// Rallumer une radio ne doit pas réveiller un réseau ouvert sur le réseau local.
const allumer = (radio, sauf) =>
  (radios().find((r) => r[".name"] === radio) || {}).disabled !== "1"
    ? []
    : [
        ["set", { section: radio, values: { disabled: "0" } }],
        ...wl
          .filter(
            (z) =>
              z[".type"] === "wifi-iface" &&
              z.device === radio &&
              z[".name"] !== sauf &&
              z.mode === "ap" &&
              z.disabled !== "1" &&
              (!z.encryption || z.encryption === "none") &&
              !estIsole(liste(z.network)[0]),
          )
          .map((z) => ["set", { section: z[".name"], values: { disabled: "1" } }]),
      ];
const largeur = (m) => (m.match(/\d+$/) || ["?"])[0] + " MHz";
function basculerWifi(x, act, w, sta) {
  const go = () =>
    appliquer(
      "wireless",
      [
        ["set", { section: x[".name"], values: { disabled: act ? "1" : "0" } }],
        ...(act ? [] : allumer(x.device, x[".name"])),
      ],
      "« " + x.ssid + " » " + (act ? "désactivé." : "activé."),
    );
  if (!act && x.mode === "ap" && (!x.encryption || x.encryption === "none") && !estIsole(liste(x.network)[0]))
    return dire("Ce réseau n’a pas de mot de passe. Clique sur Modifier pour en mettre un d’abord.");
  if (!act) return go();
  panneau(
    "Désactiver « " + x.ssid + " » ?",
    [
      h(
        "p",
        "",
        sta && S.src === w && w
          ? "C’est ta source Internet actuelle : tout le réseau perdra Internet."
          : "Les appareils connectés à ce réseau perdront leur connexion.",
      ),
    ],
    "Désactiver",
    go,
    true,
  );
}
function editerWifi(x, radio) {
  const sta = x && x.mode === "sta",
    r = radios().find((q) => q[".name"] === radio) || {},
    partage = wl.some(
      (z) => z[".type"] === "wifi-iface" && z.device === radio && z.mode === "sta" && z.disabled !== "1",
    );
  formulaire({
    titre: x ? "Wi-Fi « " + (x.ssid || "") + " »" : "Nouveau réseau Wi-Fi, " + nomRadio(r),
    config: "wireless",
    type: "wifi-iface",
    prefixe: "wifi_",
    x,
    champs: [
      { k: "ssid", t: "Nom du réseau", req: 1, v: ssidOk },
      {
        k: "encryption",
        t: "Sécurité",
        g: "choix",
        o: sansWpa3(radio) ? CH.filter((c) => !/^sae/.test(c[0])) : CH,
        d: sansWpa3(radio) ? "psk2" : "sae-mixed",
        a: sansWpa3(radio) ? "Le Wi-Fi de ce routeur (Broadcom) ne prend pas en charge WPA3." : "",
      },
      { k: "key", t: "Mot de passe", g: "mdp", req: 1, si: (v) => v.encryption !== "none", v: cleOk },
      ...(sta
        ? []
        : [
            {
              k: "network",
              t: "Réseau local",
              g: "choix",
              o: () => locaux().map((n) => [n, n + (estIsole(n) ? " (isolé)" : "")]),
              d: "lan",
              a: "Pour des invités, crée d’abord un réseau isolé dans Interfaces.",
            },
            { k: "isolate", t: "Isoler les appareils entre eux", g: "oui" },
            { k: "hidden", t: "Masquer le nom du réseau", g: "oui" },
          ]),
    ],
    plus: () => (x ? {} : { device: radio, mode: "ap", disabled: "0" }),
    avec: () => (x ? [] : allumer(radio)),
    verifie: (v) =>
      v.encryption === "none" && !sta && !estIsole(v.network)
        ? "Un réseau ouvert donnerait accès à ton réseau local. Choisis une sécurité ou un réseau isolé."
        : "",
    note: sta
      ? "C’est la connexion vers ta source. Une erreur ici coupe Internet, mais cette page reste joignable."
      : partage
        ? "Cette radio sert aussi de source Internet : ce réseau suit son canal et s’arrête si la source disparaît. Internet coupe quelques secondes."
        : "Le Wi-Fi de cette radio coupe quelques secondes.",
    fait: "Wi-Fi enregistré. Il peut mettre une minute à apparaître.",
  });
}
async function reglerRadio(r) {
  const n = r[".name"],
    [f, t] = await lireN([
      ["iwinfo", "freqlist", { device: n }],
      ["iwinfo", "txpowerlist", { device: n }],
    ]),
    info = (S.radios.find((z) => z[0] === n) || [])[1] || {},
    sta = wl.some((z) => z.device === n && z.mode === "sta" && z.disabled !== "1");
  formulaire({
    titre: "Radio " + nomRadio(r),
    config: "wireless",
    x: { disabled: "0", ...r },
    champs: [
      { k: "disabled", t: "Radio allumée", g: "oui", vals: ["1", "0"] },
      {
        k: "channel",
        t: "Canal",
        g: "choix",
        o: [
          ["auto", "Automatique"],
          ...((f || {}).results || [])
            .filter((z) => !z.restricted)
            .map((z) => [String(z.channel), z.channel + " (" + z.mhz + " MHz)"]),
        ],
        d: "auto",
        a: sta ? "Cette radio suit le canal de ta source Internet." : "",
      },
      {
        k: "htmode",
        t: "Largeur de canal",
        g: "choix",
        o: (info.htmodes || [r.htmode || "HE20"])
          .filter((m) => !/^VHT/.test(m) || !(info.htmodes || []).some((z) => /^HE/.test(z)))
          .map((m) => [m, largeur(m) + " (" + m + ")"]),
        d: "HE20",
        a: "Plus large : plus rapide, mais plus sensible aux voisins.",
      },
      {
        k: "txpower",
        t: "Puissance",
        g: "choix",
        o: [
          ["", "Maximum permis"],
          ...((t || {}).results || []).filter((z) => z.dbm >= 5).map((z) => [String(z.dbm), z.dbm + " dBm"]),
        ],
      },
      {
        k: "country",
        t: "Pays (code à deux lettres)",
        d: (/-([A-Z]{2})$/.exec(navigator.language) || ["", ""])[1],
        req: 1,
        v: (v) => (/^[A-Z]{2}$/.test(v) ? "" : "Écris un code de pays en majuscules, comme CA ou FR."),
      },
    ],
    note:
      "Choisis le pays où se trouve le routeur : la loi y fixe les canaux et la puissance." +
      (sta ? " Internet coupe quelques secondes." : ""),
    avec: (v) => (v.disabled === "0" ? allumer(n).slice(1) : []),
    fait: "Radio réglée. Le Wi-Fi peut mettre une minute à revenir.",
  });
}
async function scanner(r) {
  const n = r[".name"];
  if (r.disabled === "1") return dire("Allume d’abord cette radio.");
  dire("Recherche des réseaux…", 0);
  let x;
  try {
    [x] = await brut([["iwinfo", "scan", { device: n }]], 30000);
  } catch (e) {}
  $("toast").hidden = true;
  const R = (((x && x.v) || {}).results || []).filter((z) => z.ssid).sort((a, b) => b.signal - a.signal);
  if (!R.length) return dire("Aucun réseau trouvé. Réessaie.");
  const vu = new Set(),
    L = R.filter((z) => !vu.has(z.ssid) && vu.add(z.ssid)),
    nb = (c) => R.filter((z) => z.channel === c).length;
  $("dlg").replaceChildren(
    h(
      "form",
      { method: "dialog" },
      h("h2", { id: "dt" }, "Réseaux à proximité, " + nomRadio(r)),
      h(
        "div",
        "choixw",
        L.map((z) =>
          h(
            "button",
            {
              class: "ligne",
              type: "button",
              on: () => {
                $("dlg").close();
                rejoindre(r, z);
              },
            },
            h("b", "", z.ssid),
            h(
              "span",
              "doux",
              "Canal " +
                z.channel +
                ", " +
                qual(z.signal) +
                " (" +
                z.signal +
                " dBm)" +
                ((z.encryption || {}).enabled ? "" : ", ouvert"),
            ),
          ),
        ),
      ),
      h(
        "p",
        "doux",
        "Canaux les plus chargés : " +
          [...new Set(R.map((z) => z.channel))]
            .sort((a, b) => nb(b) - nb(a))
            .slice(0, 3)
            .map((c) => c + " (" + nb(c) + ")")
            .join(", ") +
          ".",
      ),
      h("div", "act", h("button", "b sec", "Fermer")),
    ),
  );
  $("dlg").showModal();
}
function rejoindre(r, z) {
  const n = r[".name"],
    ferme = (z.encryption || {}).enabled,
    wpa = (z.encryption || {}).wpa || [],
    enc = !ferme ? "none" : wpa.includes(3) && !(wpa.includes(2) && sansWpa3(n)) ? (wpa.includes(2) ? "sae-mixed" : "sae") : "psk2",
    avant = wl.filter((q) => q[".type"] === "wifi-iface" && q.mode === "sta" && q.disabled !== "1");
  formulaire({
    titre: "Rejoindre « " + z.ssid + " »",
    bouton: "Rejoindre",
    champs: ferme ? [{ k: "key", t: "Mot de passe du Wi-Fi", g: "mdp", req: 1, v: cleOk }] : [],
    note: "Il devient ta source Internet. Si la connexion échoue en 40 secondes, je remets l’ancienne.",
    agir: async (v) => {
      const [nw] = await lireN([["uci", "get", { config: "network" }]]),
        wz = (fw || []).find((q) => q[".type"] === "zone" && q.name === "wan"),
        a = !(nw && nw.values && nw.values.wwan),
        id = alea("source_");
      if (!nw || !wz) return dire("Configuration réseau illisible.");
      const ok = await appliquer(
        "wireless",
        [
          ...avant.map((q) => ["set", { section: q[".name"], values: { disabled: "1" } }]),
          [
            "add",
            {
              type: "wifi-iface",
              name: id,
              values: {
                device: n,
                mode: "sta",
                network: "wwan",
                ssid: z.ssid,
                encryption: enc,
                disabled: "0",
                ...(v.key ? { key: v.key } : {}),
              },
            },
          ],
          ...(a
            ? [
                ["add", { config: "network", type: "interface", name: "wwan", values: { proto: "dhcp" } }],
                [
                  "set",
                  {
                    config: "firewall",
                    section: wz[".name"],
                    values: { network: [...new Set([...liste(wz.network), "wwan"])] },
                  },
                ],
              ]
            : []),
        ],
        "Connexion à « " + z.ssid + " »…",
      );
      if (!ok) return;
      const fin = Date.now() + (demo ? 500 : 40000);
      let up = false;
      await pause(demo ? 100 : 4000);
      while (!up && Date.now() < fin) {
        const [d, l] = await lireN([
            ["network.interface", "dump"],
            ["iwinfo", "info", { device: n }],
          ]).catch(() => []),
          i = ((d || {}).interface || []).find((q) => q.interface === "wwan");
        up = !!(i && i.up && l && l.ssid === z.ssid);
        if (!up) await pause(2500);
      }
      if (up || demo) return dire("Connecté à « " + z.ssid + " ».");
      await appliquer(
        "wireless",
        [
          ["delete", { section: id }],
          ...avant.map((q) => ["set", { section: q[".name"], values: { disabled: "0" } }]),
        ],
        "Impossible de joindre « " + z.ssid + " ». L’ancienne source est remise. Vérifie le mot de passe.",
      );
    },
  });
}
