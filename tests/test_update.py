#!/usr/bin/env python3
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Tests the self-update script, with the real installer and a fake router.
# FR: Teste le script de mise à jour, avec le vrai installateur et un faux routeur.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
"""Usage: python3 tests/test_update.py   (Linux, start-stop-daemon needed, nothing is installed on this computer)"""
import hashlib, json, os, pathlib, shutil, subprocess, tempfile, time

R = pathlib.Path(__file__).resolve().parent.parent
T = pathlib.Path(tempfile.mkdtemp(prefix="maison-maj-"))
for d in ("bin", "src", "run", "r"):
    (T / d).mkdir()


def outil(n, code):
    (T / "bin" / n).write_text(code)
    (T / "bin" / n).chmod(0o755)


# uclient-fetch -q -T 15 -O FICHIER ADRESSE
outil("uclient-fetch", '#!/bin/sh\n[ -e "%s/panne" ] && exit 4\n[ -e "%s/absent" ] && exit 8\ncp "$6" "$5"\n' % (T, T))
outil("jsonfilter", "#!/usr/bin/env python3\nimport json,sys\nprint(json.load(open(sys.argv[2]))[sys.argv[4][2:]])\n")
outil("uci", '#!/bin/sh\necho "$*" >> %s/uci.log\ncase "$*" in *ubus_prefix) echo /ubus;; *rpcd.maison.password) echo "\\$1\\$garde";; *ipaddr) echo 192.168.1.1/24;; esac\n' % T)
for n in ("ubus", "nft"):
    outil(n, "#!/bin/sh\nexit 0\n")

ACTUEL = (R / "dist/maison-openwrt.sh").read_text(encoding="utf-8")
V = (R / "VERSION").read_text().strip()
env = {**os.environ, "MAISON_SOURCE": str(T / "src"), "MAISON_RUN": str(T / "run"), "MAISON_CHEMIN": str(T / "bin"), "MAISON_RACINE": str(T / "r"), "PATH": "/usr/sbin:/usr/bin:/sbin:/bin"}
MAJ = T / "r/usr/libexec/maison/maj"


def publier(v, somme=None, corps=None):
    s = corps or ACTUEL.replace("Maison " + V + " |", "Maison " + v + " |").replace('VERSION="' + V + '"', 'VERSION="' + v + '"')
    # Le faux routeur n'a pas de services : ces appels ne font rien.
    s = s.replace("/etc/init.d/rpcd", "true").replace('"$INI" enable; "$INI" restart', "true")
    (T / "src/maison-openwrt.sh").write_text(s, encoding="utf-8")
    h = somme or hashlib.sha256(s.encode()).hexdigest()
    (T / "src/version.json").write_text(json.dumps({"version": v, "sha256": h, "en": "x", "fr": "y"}))
    return s


def maj(*a):
    return json.loads(subprocess.run([str(MAJ), *a], env=env, capture_output=True, text=True, timeout=60).stdout)


def installer(v):
    r = maj("installer", v, "fr")
    if "erreur" in r:
        return r
    for _ in range(100):
        e = maj("etat")
        if e["etape"] in ("fini", "erreur"):
            return e
        time.sleep(0.1)
    raise SystemExit("la mise à jour ne finit pas : %s" % e)


try:
    # Première installation, puis chaque cas.
    publier(V)
    r = subprocess.run(["sh", str(T / "src/maison-openwrt.sh"), "maj"], env={**env, "PATH": str(T / "bin") + ":" + env["PATH"]}, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    page = T / "r/www/maison/index.html"
    avant = page.read_text()
    assert maj("verifier")["version"] == V
    assert installer(V) == {"etape": "erreur", "code": "ancienne"}, "même version"
    publier("0.9.0")
    assert installer("0.9.0")["code"] == "ancienne", "retour en arrière"
    publier("9.9.9", somme="0" * 64)
    z = installer("9.9.9")
    assert z["code"] == "somme", ("fichier altéré", z)
    publier("9.9.8")
    assert installer("9.9.9")["code"] == "version", "version changée entre-temps"
    assert maj("installer", "9.9.9; reboot", "fr") == {"erreur": "version"}
    publier("9.9.9", corps="<html>404</html> (")
    assert installer("9.9.9")["code"] == "somme", "ce n'est pas un script"
    (T / "panne").touch()
    assert maj("verifier") == {"erreur": "reseau"}
    assert installer("9.9.9")["code"] == "reseau"
    (T / "panne").unlink()
    (T / "absent").touch()
    assert maj("verifier") == {"erreur": "absent"} and installer("9.9.9")["code"] == "absent"
    (T / "absent").unlink()
    assert page.read_text() == avant, "un échec ne doit rien modifier"
    publier("9.9.9")
    assert installer("9.9.9") == {"etape": "fini", "code": ""}, (T / "run/maj.log").read_text()
    assert "Maison 9.9.9 |" in page.read_text() and 'VERSION="9.9.9"' in MAJ.read_text()
    assert oct(page.stat().st_mode)[-3:] == "644" and os.access(MAJ, os.X_OK)
    assert "rpcd.maison.password=$1$garde" in (T / "uci.log").read_text(), "le mot de passe doit rester"
    assert not list(pathlib.Path("/tmp").glob("maison.??????")), "fichiers temporaires oubliés"
    d = json.loads((R / "dist/version.json").read_text())
    assert d["version"] == V and d["sha256"] == hashlib.sha256((R / "dist/maison-openwrt.sh").read_bytes()).hexdigest()
    print("mise à jour : tout est bon")
finally:
    shutil.rmtree(T, ignore_errors=True)
