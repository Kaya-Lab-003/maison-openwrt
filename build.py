#!/usr/bin/env python3
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Assembles src/ into one self-contained installer and a demo page.
# FR: Assemble src/ en un seul installeur autonome et une page de démo.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
"""Usage: python3 build.py [--readable]

Without esbuild, or with --readable, the console is not minified. Both work the same.
"""
import hashlib, json, os, pathlib, shutil, subprocess, sys

ICI = pathlib.Path(__file__).parent
SRC, DIST = ICI / "src", ICI / "dist"
VERSION = (ICI / "VERSION").read_text().strip()
DEPOT = os.environ.get("MAISON_REPO", (ICI / "REPOSITORY").read_text().strip())
CREDIT = f"/*! Maison {VERSION} | Adnen Yakoubi, Kaya Lab | MIT */"


def lire(p):
    return (SRC / p).read_text(encoding="utf-8")


def reduire(texte, genre):
    """Retire espaces et commentaires avec esbuild s'il est présent, sans renommer les fonctions."""
    outil = shutil.which("esbuild")
    if "--readable" in sys.argv or not outil:
        return texte
    cmd = [outil, f"--loader={genre}", "--minify-whitespace", "--legal-comments=none", "--charset=utf8"]
    return subprocess.run(cmd, input=texte, capture_output=True, text=True, check=True).stdout


def console():
    js = "\n".join(p.read_text(encoding="utf-8") for p in sorted((SRC / "web/js").glob("*.js")))
    en = json.dumps(json.loads(lire("web/i18n/en.json")), ensure_ascii=False, separators=(",", ":"))
    for marque, valeur in (("/*@EN@*/ {}", en), ("@VERSION@", VERSION), ("@DEPOT@", DEPOT)):
        assert js.count(marque) == 1, marque
        js = js.replace(marque, valeur)
    page = lire("web/console.html")
    page = page.replace("/*@CSS@*/", reduire(lire("web/console.css"), "css").strip())
    return page.replace("/*@JS@*/", CREDIT + "\n" + reduire(js, "js").strip())


def maj():
    """Le script de mise à jour connaît sa version et l'adresse des fichiers publiés."""
    source = DEPOT.replace("https://github.com/", "https://raw.githubusercontent.com/") + "/main/dist"
    texte = lire("router/maj.sh")
    for marque, valeur in (("@VERSION@", VERSION), ("@SOURCE@", source)):
        assert texte.count(marque) == 1, marque
        texte = texte.replace(marque, valeur)
    return texte


def annonce(script):
    """version.json : ce que lit le bouton « Vérifier » de la console. Les notes viennent de CHANGELOG.md."""
    notes = (ICI / "CHANGELOG.md").read_text(encoding="utf-8").split(f"## {VERSION} (")[1].split("\n## ")[0]
    date = notes.split(")")[0]
    lignes = {l[2:4].lower(): l[7:].strip() for l in notes.splitlines() if l.startswith(("**EN** ", "**FR** "))}
    assert set(lignes) == {"en", "fr"}, "CHANGELOG.md : il faut une ligne EN et une ligne FR"
    somme = hashlib.sha256(script.encode("utf-8")).hexdigest()
    return json.dumps({"version": VERSION, "date": date, "sha256": somme, **lignes}, ensure_ascii=False, indent=1) + "\n"


def fichier(cible, texte, marque):
    texte = texte.rstrip("\n") + "\n"
    assert marque not in texte
    return f"cat > {cible} <<'{marque}' || ecrire\n{texte}{marque}\n"


def main():
    DIST.mkdir(exist_ok=True)
    page = console()
    morceaux = [
        fichier('"$ACL"', lire("router/acl.json"), "FIN_ACL"),
        fichier('"$LIBX/horaires"', lire("router/horaires.sh"), "FIN_HORAIRES"),
        fichier('"$LIBX/terminal"', lire("router/terminal.sh"), "FIN_TERMINAL"),
        fichier('"$LIBX/maj"', maj(), "FIN_MAJ"),
        fichier('"$INI"', lire("router/maison.init"), "FIN_INIT"),
        fichier('"$WEB/p/bloque"', lire("router/bloque.sh"), "FIN_BLOQUE"),
        fichier('"$WWW/index.html"', page, "FIN_PAGE"),
    ]
    script = lire("installer/installer.sh").replace("@FICHIERS@\n", "".join(morceaux))
    (DIST / "maison-openwrt.sh").write_text(script, encoding="utf-8", newline="\n")
    (DIST / "version.json").write_text(annonce(script), encoding="utf-8", newline="\n")
    (DIST / "demo.html").write_text(page, encoding="utf-8", newline="\n")
    # EN: online demo for GitHub Pages (source: main, folder /docs). FR : démo en ligne pour GitHub Pages.
    (ICI / "docs/index.html").write_text(page, encoding="utf-8", newline="\n")
    for p in sorted(DIST.iterdir()):
        print(f"{p.name}: {p.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
