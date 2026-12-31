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
// EN: Updates are never checked on their own: the router contacts GitHub only when the button is pressed.
// FR : Aucune vérification automatique : le routeur contacte GitHub seulement quand on appuie sur le bouton.
const MAJ = "/usr/libexec/maison/maj",
  ERR_MAJ = {
    absent: "GitHub a répondu, mais aucune version n’y est publiée pour le moment. Réessaie plus tard.",
    reseau: "GitHub n’a pas répondu. Vérifie qu’Internet fonctionne sur le routeur et que son heure est juste.",
    somme: "Le fichier reçu ne correspond pas à la version publiée. Rien n’a été modifié. Réessaie dans dix minutes.",
    version: "Une autre version vient d’être publiée. Vérifie à nouveau.",
    ancienne: "Cette version n’est pas plus récente que la tienne.",
    place: "Il ne reste pas assez de place sur le routeur. Rien n’a été modifié.",
    installation: "L’installation a échoué. Relance l’installateur de Maison à la main.",
  },
  ETAPES = {
    telechargement: "Téléchargement…",
    verification: "Vérification du fichier…",
    installation: "Installation…",
  },
  plusRecente = (a, b) => {
    const [x, y] = [a, b].map((v) => v.split(".").map(Number)),
      i = [0, 1, 2].find((j) => x[j] !== y[j]);
    return i !== undefined && x[i] > y[i];
  },
  majOrdre = async (...p) => JSON.parse((await exe(MAJ, p, 45000)).stdout || "{}");
async function verifierMaj() {
  X.maj = { cherche: 1 };
  dessiner();
  try {
    const r = await majOrdre("verifier");
    X.maj = r.erreur || !/^\d+\.\d+\.\d+$/.test(r.version) ? { err: ERR_MAJ[r.erreur] || ERR_MAJ.reseau } : r;
  } catch (e) {
    X.maj = { err: e.name === "TimeoutError" ? ERR_MAJ.reseau : e.message };
  }
  if (page === "apropos" && S) dessiner();
}
// EN: The installer restarts the sign-in service, so the page waits for the new version, then reloads.
// FR : L’installateur redémarre le service de connexion : la page attend la nouvelle version, puis se recharge.
async function installerMaj(v) {
  if (occupe) return;
  occupe = true;
  clearTimeout(timer);
  dire(ETAPES.telechargement, 0);
  try {
    const r = await majOrdre("installer", v, langue);
    if (r.erreur) throw Error(ERR_MAJ[r.erreur] || ERR_MAJ.installation);
    for (const fin = Date.now() + 180000; Date.now() < fin; ) {
      await pause(demo ? 300 : 1500);
      const z = await majOrdre("etat").catch(() => ({}));
      if (z.etape === "erreur") throw Error(ERR_MAJ[z.code] || ERR_MAJ.installation);
      if (ETAPES[z.etape]) dire(ETAPES[z.etape], 0);
      if (demo) {
        if (z.etape === "fini") throw Error("C’est la démo : rien n’a été installé.");
        continue;
      }
      const t = await fetch("/maison/", { cache: "no-store" })
        .then((q) => q.text())
        .catch(() => "");
      if (t.includes("Maison " + v + " |") && t.trimEnd().endsWith("</html>") && (!z.etape || z.etape === "fini")) {
        try {
          sessionStorage.setItem("maison-maj", v);
        } catch (e) {}
        await pause(2500);
        return location.reload();
      }
    }
    throw Error("Pas de nouvelles du routeur. Attends une minute, puis recharge la page.");
  } catch (e) {
    dire(e.message, 15000);
  }
  occupe = false;
  boucle();
}
function carteMaj() {
  const m = X.maj || {},
    neuve = m.version && plusRecente(m.version, VERSION);
  return W(
    "Mise à jour de Maison",
    "w12",
    h(
      "p",
      "",
      m.cherche
        ? "Vérification sur GitHub…"
        : m.err
          ? m.err
          : neuve
            ? "La version " + m.version + " est disponible."
            : m.version
              ? "Maison est à jour."
              : "Le routeur regarde sur GitHub seulement quand tu appuies sur ce bouton.",
    ),
    neuve && m[langue] ? h("p", "doux notes", document.createTextNode(m[langue])) : null,
    h("br"),
    h(
      "div",
      "act",
      neuve
        ? bt(
            "Installer la version " + m.version,
            "mi",
            () =>
              panneau(
                "Installer Maison " + m.version + " ?",
                [
                  h("p", "", "Tes réglages et tes mots de passe ne changent pas. Internet n’est pas coupé."),
                  h("p", "doux", "La page se recharge à la fin et te demande de te reconnecter."),
                ],
                "Installer",
                () => installerMaj(m.version),
              ),
            1,
          )
        : null,
      m.cherche ? null : bt(m.version || m.err ? "Vérifier à nouveau" : "Vérifier les mises à jour", "mv", verifierMaj),
    ),
  );
}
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
    admin && DEPOT ? carteMaj() : null,
  );
