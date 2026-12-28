/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Static addresses from the device list.
 * FR: Adresses fixes depuis la liste des appareils.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
const bail = (m) =>
  (dh || []).find((z) => z[".type"] === "host" && liste(z.mac).some((q) => mac(q) === mac(m)));
function fixerAdresse(x) {
  if (!dh) return dire("Réglages DHCP illisibles.");
  const b = bail(x.macaddr),
    nom = x.hostname || "cet appareil",
    ip = txt((b && b.ip) || x.ipaddr, { required: true }),
    l = S.ip(S.lan),
    go = () => {
      const a = ip.value.trim();
      return appliquer(
        "dhcp",
        b
          ? [["set", { section: b[".name"], values: { ip: a } }]]
          : [
              [
                "add",
                {
                  type: "host",
                  name: alea("hote_"),
                  values: {
                    ...(x.hostname
                      ? {
                          name:
                            x.hostname
                              .replace(/[^a-z0-9-]/gi, "-")
                              .replace(/^-+|-+$/g, "")
                              .slice(0, 63) || "appareil",
                        }
                      : {}),
                    mac: [mac(x.macaddr)],
                    ip: a,
                  },
                },
              ],
            ],
        "Adresse fixe enregistrée pour " + nom + ".",
      );
    };
  go.verifie = () => {
    const a = ip.value.trim();
    return !v4(a) || !l || !memeRes(a, l.address, l.mask) || a === l.address
      ? "L’adresse doit être dans ton réseau local, et pas celle du routeur."
      : dh.some((z) => z[".type"] === "host" && z !== b && z.ip === a)
        ? "Cette adresse est déjà réservée à un autre appareil."
        : S.l.some((z) => z.ipaddr === a && mac(z.macaddr) !== mac(x.macaddr))
          ? "Un autre appareil utilise cette adresse en ce moment."
          : "";
  };
  panneau(
    "Adresse fixe de " + nom,
    [champ("Adresse", ip), h("p", "doux", "L’appareil la prendra à sa prochaine connexion.")],
    "Enregistrer",
    go,
  );
  if (b)
    $("dlg")
      .querySelector(".act")
      .append(
        h(
          "button",
          {
            class: "b rouge",
            type: "button",
            on: () => {
              $("dlg").close();
              appliquer("dhcp", [["delete", { section: b[".name"] }]], "Adresse fixe retirée.");
            },
          },
          "Retirer",
        ),
      );
}
