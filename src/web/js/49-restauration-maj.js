/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Restore, OpenWrt upgrade, factory reset.
 * FR: Restauration, mise à jour d’OpenWrt, remise à zéro.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
async function envoyer(f, chemin) {
  dire("Envoi du fichier…", 0);
  const d = new FormData();
  d.append("sessionid", sid);
  d.append("filename", chemin);
  d.append("filedata", f);
  const r = await fetch("/cgi-bin/cgi-upload", {
    method: "POST",
    body: d,
    signal: AbortSignal.timeout(300000),
  });
  if (!r.ok) throw Error("Envoi refusé (HTTP " + r.status + ").");
  const j = await r.json();
  if (j.failure) throw Error("Envoi refusé par le routeur.");
  return j;
}
function fichier(titre, note, accept, suite) {
  const f = h("input", { type: "file", accept }),
    go = () => suite(f.files[0]).catch((e) => dire(e.message, 12000));
  go.verifie = () => (f.files.length ? "" : "Choisis un fichier.");
  panneau(titre, [champ("Fichier", f), h("p", "doux", note)], "Vérifier le fichier", go);
}
const coupe = (m) => {
  sortir(m);
};
const restaurer = () =>
  fichier(
    "Restaurer une sauvegarde",
    "Le fichier est vérifié avant toute modification.",
    ".gz,.tgz",
    async (f) => {
      await envoyer(f, "/tmp/backup.tar.gz");
      const r = await exe("/bin/tar", ["-tzf", "/tmp/backup.tar.gz"]);
      if (r.code !== 0 || !/^\/?etc\/config\//m.test(r.stdout || ""))
        throw Error("Ce fichier n’est pas une sauvegarde OpenWrt.");
      $("toast").hidden = true;
      panneau(
        "Restaurer cette sauvegarde ?",
        [
          h(
            "p",
            "",
            f.name +
              ", " +
              r.stdout.trim().split("\n").length +
              " fichiers. Tous les réglages actuels seront remplacés et le routeur redémarrera.",
          ),
          h("p", "doux", "Une sauvegarde d’une autre version d’OpenWrt peut poser problème."),
        ],
        "Restaurer et redémarrer",
        async () => {
          try {
            const z = await exe("/sbin/sysupgrade", ["--restore-backup", "/tmp/backup.tar.gz"]);
            if (z.code !== 0) throw Error("La restauration a échoué.");
            await brut([["system", "reboot", {}]]);
            coupe("Le routeur redémarre avec la sauvegarde. Reconnecte-toi dans deux minutes.");
          } catch (e) {
            dire(e.message);
          }
        },
        true,
      );
    },
  );
const majSysteme = () =>
  fichier(
    "Mettre à jour OpenWrt",
    "Prends l’image « sysupgrade » de ton modèle exact sur firmware-selector.openwrt.org. Fais une sauvegarde avant.",
    ".bin,.itb,.img,.gz",
    async (f) => {
      const u = await envoyer(f, "/tmp/firmware.bin"),
        v = await ordre("system", "validate_firmware_image", { path: "/tmp/firmware.bin" });
      if (!v.valid) throw Error("Cette image ne convient pas à ce routeur. Rien n’a été modifié.");
      $("toast").hidden = true;
      formulaire({
        titre: "Installer cette image ?",
        bouton: "Installer",
        rouge: 1,
        champs: [
          ...(v.allow_backup === false
            ? []
            : [
                {
                  k: "g",
                  t: "Garder mes réglages",
                  g: "oui",
                  vrai: 1,
                  a: "Décoche si les notes de version le demandent.",
                },
              ]),
          {
            k: "m",
            t: "Écris INSTALLER pour confirmer",
            req: 1,
            v: (z) => (z === _("INSTALLER") ? "" : "Écris INSTALLER en majuscules."),
          },
        ],
        note:
          f.name +
          ", " +
          oct(f.size) +
          (u.sha256sum ? ". SHA-256 : " + u.sha256sum : "") +
          ". Ne coupe pas le courant pendant 5 minutes. Les logiciels ajoutés et cette console seront à réinstaller.",
        agir: async (_, z) => {
          brut(
            [
              [
                "file",
                "exec",
                {
                  command: "/sbin/sysupgrade",
                  params: [...(z.g === "1" ? [] : ["-n"]), "/tmp/firmware.bin"],
                },
              ],
            ],
            8000,
          ).catch(() => {});
          await pause(demo ? 100 : 6000);
          coupe("Installation en cours. Ne débranche rien pendant 5 minutes.");
        },
      });
    },
  );
const usine = () =>
  formulaire({
    titre: "Remettre à zéro",
    bouton: "Tout effacer",
    rouge: 1,
    champs: [
      {
        k: "m",
        t: "Écris EFFACER pour confirmer",
        req: 1,
        v: (z) => (z === _("EFFACER") ? "" : "Écris EFFACER en majuscules."),
      },
    ],
    note: "Tous les réglages, le VPN et cette console seront effacés. Le routeur reviendra à 192.168.1.1, sans mot de passe ni Wi-Fi.",
    agir: async () => {
      brut([["file", "exec", { command: "/sbin/firstboot", params: ["-r", "-y"] }]], 8000).catch(() => {});
      await pause(demo ? 100 : 4000);
      coupe("Remise à zéro en cours. Attends trois minutes.");
    },
  });
