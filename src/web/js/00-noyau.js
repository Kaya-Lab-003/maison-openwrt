/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Core: language, helpers, router calls (ubus), safe apply with rollback.
 * FR: Noyau : langue, outils, appels au routeur (ubus), application avec retour arrière.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
"use strict";
// Le français est la langue source. Chaque texte passe par _() en entrant dans la page.
const langue = (() => {
  try {
    const l = localStorage.getItem("maison-langue");
    if (l) return l;
  } catch (e) {}
  return /^fr/i.test(navigator.language || "fr") ? "fr" : "en";
})();
const EN = /*@EN@*/ {};
const MOTIFS = Object.entries(EN)
    .filter(([k]) => k.includes("{0}"))
    .sort((a, b) => b[0].replace(/\{\d\}/g, "").length - a[0].replace(/\{\d\}/g, "").length)
    .map(([k, v]) => [
      new RegExp("^" + k.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d\}/g, "([\\s\\S]*?)") + "$"),
      v,
    ]),
  VUS = new Map();
function _(t) {
  if (langue === "fr" || !t) return t;
  if (Object.hasOwn(EN, t)) return EN[t];
  if (VUS.has(t)) return VUS.get(t);
  let R = t;
  if (t.length < 600)
    for (const [m, v] of MOTIFS) {
      const x = m.exec(t);
      if (x) {
        R = v.replace(/\{(\d)\}/g, (q, i) => _(x[+i + 1]));
        break;
      }
    }
  if (VUS.size > 3000) VUS.clear();
  VUS.set(t, R);
  return R;
}
// EN: Theme and brightness (automatic, light, dark) are kept in this browser. The Night theme is always dark.
// FR : Thème et luminosité (automatique, clair, sombre) sont gardés dans ce navigateur. Le thème Nuit est toujours sombre.
const RACINE = document.documentElement,
  nuitAppareil = matchMedia("(prefers-color-scheme: dark)"),
  garder = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
let lumiere = "auto";
RACINE.dataset.theme = "petrole";
try {
  RACINE.dataset.theme = localStorage.getItem("maison-theme") || "petrole";
  lumiere = localStorage.getItem("maison-lumiere") || "auto";
} catch (e) {}
function ambiance() {
  RACINE.toggleAttribute(
    "data-sombre",
    RACINE.dataset.theme === "nuit" || lumiere === "sombre" || (lumiere === "auto" && nuitAppareil.matches),
  );
}
ambiance();
nuitAppareil.onchange = ambiance;
const $ = (i) => document.getElementById(i),
  NUL = "0".repeat(32),
  NS = "http://www.w3.org/2000/svg";
let sid = "",
  demo = null,
  admin = false,
  timer,
  page = "carte",
  S = null,
  prev = {},
  hist = [],
  occupe = false,
  tct = 0,
  ct = null,
  journal = null,
  fw = null,
  wl = null,
  gen = 0,
  ma = null,
  sy = null,
  vp = null,
  dh = null,
  rcs = null,
  procs = null,
  fuseaux = null,
  luciMenu = null,
  C = {},
  X = {},
  E = {},
  rendu = "";
try {
  sid = sessionStorage.getItem("maison-sid") || "";
} catch (e) {}
// Tout texte venant du réseau passe par textContent : un nom d'appareil piégé reste du texte.
const h = (t, a, ...k) => {
  const e = document.createElement(t);
  if (typeof a === "string") a = { class: a };
  for (const [n, v] of Object.entries(a || {})) {
    if (n === "on") e.onclick = v;
    else if (v === true) e.setAttribute(n, "");
    else if (v !== false && v != null && v !== "")
      e.setAttribute(n, ["placeholder", "aria-label", "title"].includes(n) ? _(v) : v);
  }
  e.append(
    ...k
      .flat()
      .filter((x) => x != null)
      .map((x) => (x instanceof Node ? x : _(String(x)))),
  );
  return e;
};
// EN: Numbers, dates and times follow the region of the browser (en-US, en-GB…) when it speaks the chosen language.
// FR : Nombres, dates et heures suivent la région du navigateur (fr-FR, fr-CA…) quand il parle la langue choisie.
const REGION =
    (navigator.languages || [navigator.language || ""]).find((l) => l.toLowerCase().startsWith(langue + "-")) ||
    (langue === "fr" ? "fr-CA" : "en-CA"),
  LOC = () => REGION;
const nb = (n, d = 0) => n.toLocaleString(LOC(), { maximumFractionDigits: d });
const oct = (n) => {
  const u = langue === "fr" ? ["o", "Ko", "Mo", "Go", "To"] : ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < 4) {
    n /= 1024;
    i++;
  }
  return nb(n, n < 10 && i ? 1 : 0) + " " + u[i];
};
const bit = (b) => (b >= 1e6 ? nb(b / 1e6, 1) + " Mbit/s" : nb(b / 1e3) + " kbit/s");
const dur = (s) => {
  const j = Math.floor(s / 86400),
    H = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  return j ? j + " j " + H + " h" : H ? H + " h " + m + " min" : m + " min";
};
const liste = (x) => (x == null ? [] : Array.isArray(x) ? x : String(x).split(/\s+/)),
  mac = (x) => String(x || "").toUpperCase(),
  ipn = (a) =>
    String(a)
      .split(".")
      .reduce((x, y) => x * 256 + +y, 0);
const bande = (f) => (!f ? "" : f < 3000 ? "2,4 GHz" : f < 5925 ? "5 GHz" : "6 GHz"),
  qual = (s) => (s >= -60 ? "excellent" : s >= -70 ? "bon" : s >= -78 ? "faible" : "très faible");
const et = (ok, t) => h("span", "et " + (ok === null ? "" : ok ? "oui" : "non"), t);
class Refus extends Error {}
async function brut(calls, ms = 10000) {
  if (demo) return calls.map((c) => demo(c));
  const r = await fetch("/ubus", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(ms),
    body: JSON.stringify(
      calls.map((c, i) => ({
        jsonrpc: "2.0",
        id: i,
        method: "call",
        params: [c[3] || sid, c[0], c[1], c[2] || {}],
      })),
    ),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  const o = [];
  for (const x of await r.json())
    o[x.id] = x.error ? { code: x.error.code } : { code: x.result[0], v: x.result[1] || {} };
  return o;
}
const lireN = async (c) => (await brut(c)).map((x) => (x && x.code === 0 ? x.v : null));
async function ordre(o, m, a) {
  const [r] = await brut([[o, m, a]]);
  if (!r || r.code !== 0) {
    const e = Error("Refusé par le routeur (" + m + ", code " + (r ? r.code : "?") + ").");
    if (r && r.code === 5 && m === "apply") e.message = "Aucun changement à enregistrer.";
    throw e;
  }
  return r.v;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Comme LuCI : le routeur annule tout seul après 30 s si la page n'arrive pas à confirmer.
async function appliquer(config, actions, succes, apres, delai = 30) {
  if (occupe) return false;
  occupe = true;
  clearTimeout(timer);
  dire("Application en cours…", 0);
  try {
    try {
      for (const [m, a] of actions) await ordre("uci", m, { config, ...a });
      await ordre("uci", "apply", { rollback: true, timeout: delai });
    } catch (e) {
      await brut(
        [...new Set([config, ...actions.map((z) => z[1].config).filter(Boolean)])].map((c) => [
          "uci",
          "revert",
          { config: c },
        ]),
      ).catch(() => {});
      throw e;
    }
    const fin = Date.now() + (delai - 5) * 1000;
    let ok = false;
    await pause(demo ? 200 : delai > 30 ? attente * 3 : attente);
    while (!ok && Date.now() < fin) {
      try {
        await ordre("uci", "confirm", {});
        ok = true;
      } catch (e) {
        await pause(1500);
      }
    }
    if (!ok)
      throw Error(
        "Pas de confirmation. Le routeur revient à l’ancien réglage d’ici " +
          (delai > 30 ? "une minute" : delai + " secondes") +
          ".",
      );
    if (apres) await apres();
    dire(succes);
    return true;
  } catch (e) {
    dire(e.message);
    return false;
  } finally {
    occupe = false;
    fw = wl = ma = vp = dh = null;
    C = {};
    boucle();
  }
}
let attente = 4000,
  tt;
function dire(m, ms = 7000) {
  clearTimeout(tt);
  $("toast").textContent = _(m);
  $("toast").hidden = false;
  if (ms) tt = setTimeout(() => ($("toast").hidden = true), ms);
}
function panneau(titre, corps, bouton, agir, rouge) {
  const err = h("p", { class: "err", role: "alert" }),
    ok = h("button", "b" + (rouge ? " rouge" : ""), bouton),
    f = h(
      "form",
      {},
      h("h2", { id: "dt" }, titre),
      ...corps,
      err,
      h(
        "div",
        "act",
        ok,
        h("button", { class: "b sec", type: "button", on: () => $("dlg").close() }, "Annuler"),
      ),
    );
  f.onsubmit = async (e) => {
    e.preventDefault();
    const m = agir.verifie && agir.verifie();
    if (m) {
      err.textContent = _(m);
      return;
    }
    $("dlg").close();
    await agir();
  };
  $("dlg").replaceChildren(f);
  $("dlg").showModal();
}
