/*
 * Maison: a friendly web console for OpenWrt routers
 * Created by Adnen Yakoubi, Kaya Lab
 *
 * EN: Ping, traceroute, DNS lookup.
 * FR: Ping, traceroute, résolution DNS.
 *
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
 */
function vueDiag() {
  if (!admin) return racine();
  const o = choix(
      [
        ["ping", "Ping"],
        ["trace", "Chemin (traceroute)"],
        ["dns", "Résolution DNS"],
      ],
      "ping",
    ),
    c = txt("1.1.1.1", { required: true, placeholder: "1.1.1.1 ou exemple.com", autocapitalize: "none" }),
    p = h("pre", { class: "sortie", "aria-live": "polite" }, "Choisis un outil et une cible."),
    b = h("button", "b", "Lancer"),
    f = h("form", "outil", champ("Outil", o), champ("Cible", c), b);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const a = c.value.trim();
    if (!/^[a-z0-9]([a-z0-9.:-]{0,251}[a-z0-9])?$/i.test(a)) {
      p.textContent = _("Écris une adresse IP ou un nom de domaine.");
      return;
    }
    b.disabled = true;
    p.textContent = _("Test en cours…");
    const [cmd, args] = {
      ping: ["/bin/ping", ["-c", "4", "-W", "2", a]],
      trace: ["/bin/traceroute", ["-n", "-q", "1", "-w", "1", "-m", "20", a]],
      dns: ["/usr/bin/nslookup", [a]],
    }[o.value];
    try {
      const F = (b) => brut([["file", "exec", { command: b, params: args }]], 40000);
      let [x] = await F(cmd);
      if (x && x.code === 4) [x] = await F(cmd.startsWith("/bin/") ? "/usr" + cmd : cmd.slice(4));
      p.textContent =
        x && x.code === 0
          ? ((x.v.stdout || "") + (x.v.stderr || "")).trim() || _("Aucune réponse.")
          : _(
              x && x.code === 4
                ? "Cet outil n’est pas installé sur le routeur."
                : "Test impossible (code " + (x ? x.code : "?") + ").",
            );
    } catch (z) {
      p.textContent = "Le routeur n’a pas répondu à temps.";
    }
    b.disabled = false;
  };
  return [f, p];
}
