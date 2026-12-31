#!/usr/bin/env python3
# Maison: a friendly web console for OpenWrt routers
# Created by Adnen Yakoubi, Kaya Lab
#
# EN: Simulated router (ubus, uci, LuCI) driven by a real browser.
# FR: Routeur simulé (ubus, uci, LuCI) piloté par un vrai navigateur.
#
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Adnen Yakoubi (Kaya Lab)
"""Run: pip install playwright pillow opencv-python && playwright install chromium
     python3 build.py && python3 tests/test_console.py

The terminal part also needs MAISON_TTYD, MAISON_SSH_TEST=1 and a local SSH server
on port 2222 with a throwaway user "essai" / "MotTest123".
"""

import re, urllib.parse, base64, json, subprocess, os, threading, http.server, shutil, copy, time
from playwright.sync_api import sync_playwright

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.environ.get("SORTIE", "/tmp/maison-tests")
os.makedirs(SORTIE, exist_ok=True)
os.chdir(SORTIE)
TTYD = os.environ.get("MAISON_TTYD", "/usr/bin/ttyd")
PAGE = open(RACINE + "/dist/demo.html").read()
A = re.search(r'if ?\(langue ?=== ?"fr" ?\|\| ?!t\) ?return t;', PAGE).group(0)
PAGE = PAGE.replace(
    A,
    'if(langue==="fr"||!t){if(t&&/[a-zà-ÿ]{2}/i.test(t)&&!Object.hasOwn(EN,t)&&!MOTIFS.some(([m])=>m.test(t)))(window.OUBLIS=window.OUBLIS||new Set()).add(t);return t}',
).encode()
T = "/tmp/mt"
shutil.rmtree(T, ignore_errors=True)
os.makedirs(T + "/bin")
os.makedirs(T + "/r")


def stub(n, b):
    p = f"{T}/bin/{n}"
    open(p, "w").write("#!/bin/sh\n" + b)
    os.chmod(p, 0o755)


stub("uci", f'echo "uci $*" >> {T}/log\ncase "$*" in *ubus_prefix) echo /ubus;; *ipaddr) echo 192.168.1.1/24;; esac\n')
stub("ubus", "exit 0\n")
stub("uhttpd", "echo '$1$abc$def'\n")
open(T + "/i.sh", "w").write(
    open(RACINE + "/dist/maison-openwrt.sh")
    .read()
    .replace("/etc/init.d/rpcd", "true")
    .replace('"$INI" enable; "$INI" restart', "true")
)
env = {**os.environ, "PATH": T + "/bin:" + os.environ["PATH"], "MAISON_RACINE": T + "/r", "MAISON_LANG": "fr"}
r = subprocess.run(["bash", T + "/i.sh"], input="motdepasse\nmotdepasse\n\n", text=True, capture_output=True, env=env)
print(r.returncode, r.stdout[-130:], r.stderr)
assert open(T + "/r/www/maison/index.html").read() == open(RACINE + "/dist/demo.html").read()
G = json.load(open(T + "/r/usr/share/rpcd/acl.d/maison.json"))["maison"]
ADM = json.load(open(T + "/r/usr/share/rpcd/acl.d/maison.json"))["maison-admin"]
U = lambda w, o: set(w.get("ubus", {}).get(o, []))
CFG = {
    "firewall": {},
    "wireless": {},
    "network": {},
    "dhcp": {},
    "maison": {},
    "system": {},
    "dropbear": {},
    "maison_ssh": {},
}


def add(c, n, t, **v):
    CFG[c][n] = {".name": n, ".type": t, ".index": len(CFG[c]), ".anonymous": n.startswith("cfg"), **v}


add("firewall", "cfg01", "defaults", input="REJECT")
add("firewall", "cfg02", "zone", name="lan", network=["lan"], input="ACCEPT", output="ACCEPT", forward="ACCEPT")
add(
    "firewall",
    "cfg03",
    "zone",
    name="wan",
    input="REJECT",
    output="ACCEPT",
    forward="REJECT",
    masq="1",
    network=["wan", "wan6", "wwan"],
)
add("firewall", "cfg04", "forwarding", src="lan", dest="wan")
add("firewall", "cfg05", "rule", name="Allow-Ping", src="wan", proto="icmp", target="ACCEPT")
add(
    "firewall",
    "cfg06",
    "rule",
    name="Allow-ICMPv6-Forward",
    src="wan",
    dest="*",
    proto="icmp",
    icmp_type=["echo-request"],
    target="ACCEPT",
)
add("wireless", "radio0", "wifi-device", band="2g", country="CA")
add("wireless", "radio1", "wifi-device", band="5g", disabled="1")
add(
    "wireless",
    "default_radio1",
    "wifi-iface",
    device="radio1",
    mode="ap",
    ssid="OpenWrt",
    encryption="none",
    network="lan",
)
add("wireless", "wifinet2", "wifi-iface", device="radio0", mode="sta", ssid="Source", key="CLE-SECRETE")
add("network", "cfgbr", "device", name="br-lan", type="bridge", ports=["lan1", "lan2", "lan3", "lan4"])
add("network", "lan", "interface", proto="static", ipaddr="192.168.1.1", device="br-lan")
add("network", "wan", "interface", proto="dhcp", device="wan")
add("network", "wwan", "interface", proto="dhcp")
add("dhcp", "lan", "dhcp", start="100", limit="150", leasetime="12h")
add("system", "cfg_s", "system", timezone="UTC")
LU = {
    "rc": {"list", "init"},
    "luci": {"setPassword", "getTimezones", "getProcessList"},
    "file": {"exec", "read", "write", "stat"},
    "system": {"reboot", "validate_firmware_image"},
}
appels = []
add("dhcp", "cfgd", "dnsmasq", domain="lan", rebind_protection="1")
add("dropbear", "cfgb", "dropbear", Port="22", PasswordAuth="on", RootPasswordAuth="on")
add("system", "led_wan", "led", name="WAN", sysfs="green:wan", trigger="netdev", dev="wan", mode="link tx rx")
FICH = {"/etc/rc.local": "exit 0\n"}
staged = {}
backup = None
st = {"rx": 1000, "exp": False, "confirm": True}
refus = []


def uci(m, a, who):
    global CFG, backup
    c = a.get("config")
    if m in ("get", "set", "add", "delete", "revert"):
        ok = (
            (c in G["read"]["uci"] or (who == "root" and (c != "maison_ssh" or c in ADM["read"]["uci"])))
            if m == "get"
            else who == "root"
        )
        if not ok:
            return [6]
        if c in st.get("absents", ()):
            return [4]
    base = staged.setdefault(who, copy.deepcopy(CFG)) if m in ("set", "add", "delete") else staged.get(who, CFG)
    if m == "get":
        return [0, {"values": base[c].get(a["section"]) if "section" in a else base[c]}]
    if m == "set":
        if a["section"] not in base[c]:
            return [4]
        base[c][a["section"]].update(a["values"])
    if m == "add":
        base[c][a["name"]] = {".name": a["name"], ".type": a["type"], ".index": len(base[c]), **a["values"]}
    if m == "delete":
        if "options" in a:
            for k in a["options"]:
                del base[c][a["section"]][k]
        else:
            del base[c][a["section"]]
    if m == "revert":
        staged.pop(who, None)
    if m == "apply":
        backup = CFG
        CFG = staged.pop(who)
        return [0]
    if m == "confirm":
        if not st["confirm"]:
            return [7]
        backup = None
    return [0]


def ans(o, m, a):
    d = a.get("device")
    on = CFG["wireless"]["radio1"].get("disabled") != "1"
    if m == "board":
        return {
            "hostname": "OpenWrt",
            "kernel": "6.12.122",
            "model": "TP-Link Archer AX23 v1",
            "release": {"version": "25.12.7"},
        }
    if m == "reboot":
        appels.append((m, a))
        return {}
    if m == "validate_firmware_image":
        return {"valid": st.get("fwok", False), "allow_backup": True}
    if o == "system":
        return {
            "uptime": 1784,
            "load": [8960, 1, 1],
            "memory": {"total": 121536512, "available": 37437440},
            "root": {"total": 7872, "free": 7500, "avail": 7500},
        }
    if m == "dump":
        return {
            "interface": [
                *[
                    {
                        "interface": k,
                        "proto": "static",
                        "up": True,
                        "l3_device": v["device"],
                        "route": [],
                        "ipv4-address": [{"address": v["ipaddr"], "mask": 24}],
                    }
                    for k, v in CFG["network"].items()
                    if v[".type"] == "interface"
                    and k not in ("lan", "wan", "wwan", "vpn")
                    and v.get("proto") == "static"
                ],
                {
                    "interface": "lan",
                    "proto": "static",
                    "up": True,
                    "l3_device": "br-lan",
                    "route": [],
                    "ipv4-address": [{"address": "192.168.1.1", "mask": 24}],
                },
                {"interface": "loopback", "up": True},
                {"interface": "wan", "up": False, "proto": "dhcp"},
                {"interface": "wan6", "up": False, "proto": "dhcpv6"},
                {
                    "interface": "wwan",
                    "proto": CFG["network"]["wwan"]["proto"],
                    "up": True,
                    "l3_device": "phy0-sta0",
                    "ipv4-address": [{"address": "192.168.2.40", "mask": 24}],
                    "route": [{"target": "0.0.0.0", "mask": 0, "nexthop": "192.168.2.1"}],
                },
            ]
        }
    if m == "getNetworkDevices":
        st["rx"] += 2000000
        z = lambda n, **k: (
            n,
            {
                "name": n,
                "wireless": False,
                "link": {"carrier": True, "speed": 1000},
                "stats": {"rx_bytes": st["rx"], "tx_bytes": st["rx"] // 5},
                "ipaddrs": [],
                **k,
            },
        )
        return dict(
            [
                z(p, master="br-lan", link={"carrier": p in ("lan2", "lan3"), "speed": 1000})
                for p in ("lan1", "lan2", "lan3", "lan4", "wan")
            ]
            + [z("eth0"), z("lo"), z("br-lan", bridge=True), z("phy0-sta0", wireless=True)]
            + ([z("phy1-ap0", wireless=True)] if on else [])
        )
    if m == "getDHCPLeases":
        return {
            "dhcp_leases": [
                {
                    "expires": 4,
                    "hostname": "<img src=x onerror=window.X=1>",
                    "ipaddr": "192.168.1.160",
                    "macaddr": "02:00:00:00:00:01",
                },
                {"hostname": "Tablette", "ipaddr": "192.168.1.134", "macaddr": "02:00:00:00:00:03"},
            ]
        }
    if m == "getConntrackList":
        return {
            "result": [
                {
                    "src": "192.168.1.160",
                    "dst": "203.0.113.1",
                    "bytes": 9e6,
                    "layer4": "tcp",
                    "dport": 443,
                    "timeout": 20,
                }
            ]
        }
    if m == "list":
        return (
            {"ttyd": {"enabled": False, "running": False}}
            if a.get("name") == "ttyd"
            else {
                "cron": {"enabled": True, "running": False},
                "dnsmasq": {"enabled": True, "running": True},
                "boot": {"enabled": True},
                "sysntpd": {"enabled": True, "running": True},
            }
        )
    if m == "stat":
        return {"type": "file"} if st.get("ttyd") or "ttyd" not in a["path"] else None
    if m == "exec" and a["command"].endswith("maison/terminal"):
        r = subprocess.run(
            [RACINE + "/src/router/terminal.sh"] + a["params"],
            capture_output=True,
            text=True,
            env={**os.environ, "MAISON_TTYD": TTYD, "MAISON_RUN": "/tmp/trun"},
        )
        appels.append(("term", a["params"], r.stdout))
        return {"code": r.returncode, "stdout": r.stdout}
    if m == "exec" and a["command"].endswith("maison/maj"):
        # EN: the real script is tested in test_update.py. FR : le vrai script est testé dans test_update.py.
        appels.append(("maj", a["params"]))
        q = a["params"][0]
        if q == "installer":
            st["etapes"] = [{"etape": z, "code": ""} for z in ("telechargement", "verification", "installation")] + [st["finmaj"]]
        z = st["publie"] if q == "verifier" else {"ok": 1} if q == "installer" else st["etapes"].pop(0) if len(st["etapes"]) > 1 else st["etapes"][0]
        if z.get("etape") == "fini":
            st["page"] = PAGE.replace(b"| Adnen Yakoubi, Kaya Lab | MIT */", b"| x */").replace(b"/*! Maison ", b"/*! Maison 9.9.9 | ", 1)
            st["exp"] = True
        return {"code": 0, "stdout": json.dumps(z)}
    if m == "exec" and a["command"] == "/usr/bin/traceroute":
        return None
    if m == "read" and o == "file":
        return {"data": FICH.get(a["path"], "")}
    if m == "write" and o == "file":
        FICH[a["path"]] = a["data"]
        appels.append((m, a["path"], a.get("mode")))
        return {}
    if m == "freqlist":
        return {"results": [{"channel": c, "mhz": 5000 + 5 * c, "restricted": c == 44} for c in (36, 40, 44, 149)]}
    if m == "txpowerlist":
        return {"results": [{"dbm": x} for x in (0, 10, 20, 26)]}
    if m == "scan":
        return {
            "results": [
                {"ssid": "Cafe<b>", "channel": 1, "signal": -60, "encryption": {"enabled": True, "wpa": [2]}},
                {"ssid": "Voisin", "channel": 1, "signal": -70, "encryption": {"enabled": True, "wpa": [2]}},
            ]
        }
    if m == "getLEDs":
        return {"green:lan": {}, "green:wan": {}}
    if m == "validate_firmware_image":
        return {"valid": st.get("fwok", False), "allow_backup": True}
    if m == "exec" and "dmesg" in a["command"]:
        return {"code": 0, "stdout": "<6>[    0.000000] Linux <b>\n<3>[   12.5] err"}
    if m == "exec" and a["command"].endswith("apk"):
        appels.append((m, a))
        return {"code": 0, "stdout": "nano-8.7-r1 - Editeur\nnano-plus-8.7-r1 - Autre"}
    if m == "exec" and a["command"].endswith("tar"):
        return {"code": 0, "stdout": "etc/config/network\netc/passwd"}
    if m == "exec" and "sysupgrade" in a["command"]:
        appels.append((m, a))
        return {"code": 0, "stdout": ""}
    if m == "exec" and a["command"].endswith("nslookup") and len(a["params"]) == 2:
        nom = a["params"][0]
        ip = "" if st.get("panne") else ("0.0.0.17" if st.get("filtre") else "203.0.113.4") if "double" in nom else "203.0.113.9"
        fin = f"Name:\t{nom}\nAddress: {ip}\n" if ip else f"** server can't find {nom}: SERVFAIL\n"
        return {"code": 0 if ip else 1, "stdout": "Server:\t\t127.0.0.1\nAddress:\t127.0.0.1:53\n\n" + fin}
    if m == "exec" and a["command"].endswith("ping") and a["params"][:2] == ["-c", "2"]:
        n = 0 if st.get("panne") and a["params"][-1] != "192.168.2.1" else 2
        return {"code": 0 if n else 1, "stdout": f"2 packets transmitted, {n} packets received, {100 - 50 * n}% packet loss\n"}
    if m in ("init", "setPassword", "reboot", "exec"):
        appels.append((m, a))
        return {"result": True, "stdout": "PING <b>ok</b>", "stderr": ""}
    if m == "getProcessList":
        return {
            "result": [
                {"PID": "1", "USER": "root", "%CPU": "0%", "%MEM": "1%", "VSZ": "10", "COMMAND": "/sbin/procd"},
                {"PID": "9", "USER": "root", "%CPU": "12%", "%MEM": "1%", "VSZ": "10", "COMMAND": "<i>x</i>"},
            ]
        }
    if m == "getTimezones":
        return {
            "result": {
                "UTC": {"tzstring": "GMT0"},
                "America/New York": {"tzstring": "EST5EDT,M3.2.0,M11.1.0"},
                "Europe/Paris": {"tzstring": "CET-1CEST,M3.5.0,M10.5.0/3"},
            }
        }
    if m == "get_proto_handlers":
        return {"dhcp": {}, **({"wireguard": {}} if st.get("wg") else {})}
    if m == "generateKeyPair":
        st["k"] = st.get("k", 0) + 1
        return {
            "keys": {
                "priv": base64.b64encode(bytes([st["k"]]) * 32).decode(),
                "pub": base64.b64encode(bytes([st["k"] + 100]) * 32).decode(),
            }
        }
    if m == "generatePsk":
        return {"psk": base64.b64encode(b"p" * 32).decode()}
    if m == "getWgInstances":
        return (
            {
                "vpn": {
                    "public_key": "S" * 43 + "=",
                    "peers": [
                        {
                            "public_key": x["public_key"],
                            "latest_handshake": str(int(time.time()) - 20),
                            "transfer_rx": "5000",
                            "transfer_tx": "900000",
                        }
                        for x in CFG["network"].values()
                        if x[".type"] == "wireguard_vpn"
                    ],
                }
            }
            if "vpn" in CFG["network"]
            else {}
        )
    if m == "renew":
        st["renew"] = st.get("renew", 0) + 1
        return {}
    if o == "log":
        return {
            "log": [
                {"msg": "<b>kernel panic</b>", "priority": 3, "time": 1798418940058},
                {"msg": "dnsmasq[1]: possible DNS-rebind attack", "priority": 28, "time": 1798418968045},
            ]
        }
    if m == "info":
        ap = {
            "ssid": CFG["wireless"]["default_radio1"]["ssid"],
            "mode": "Master",
            "frequency": 5180,
            "channel": 36,
            "encryption": {"enabled": CFG["wireless"]["default_radio1"]["encryption"] != "none", "wpa": [2, 3]},
        }
        return {
            "phy": "phy1" if d in ("radio1", "phy1-ap0") else "phy0",
            "hwmodes": ["ac", "ax"] if d == "radio1" else ["n", "ax"],
            "hardware": {"name": st.get("puce", "MT7915E")},
            **(
                {
                    "ssid": "Source",
                    "mode": "Client",
                    "frequency": 2437,
                    "channel": 6,
                    "signal": -48,
                    "encryption": {"enabled": True, "wpa": [2]},
                }
                if d == "phy0-sta0"
                else ap if d == "phy1-ap0" else {}
            ),
        }
    return {"results": []}


class H(http.server.BaseHTTPRequestHandler):
    def log_message(s, *a):
        0

    def do_GET(s):
        if s.path.startswith("/cgi-bin/luci/"):
            ok = "sysauth_http=ok" in (s.headers.get("Cookie") or "")
            appels.append(("LUCI", s.path, ok))
            V = lambda t, o, k=None, a="view": {
                "title": t,
                "order": o,
                "action": {"type": a},
                "satisfied": True,
                **({"children": k} if k else {}),
            }
            m = {
                "children": {
                    "admin": {
                        "children": {
                            "network": V(
                                "Network",
                                50,
                                {
                                    "dhcp": V("DHCP", 5),
                                    "firewall": V(
                                        "Firewall",
                                        60,
                                        {
                                            "zones": V("General Settings", 10),
                                            "x": {**V("Caché", 1), "satisfied": False},
                                        },
                                        "alias",
                                    ),
                                },
                                "firstchild",
                            ),
                            "status": V(
                                "Status",
                                10,
                                {"realtime": V("Realtime Graphs", 7, {"load": V("Load", 1)}, "alias")},
                                "firstchild",
                            ),
                            "services": V("Services", 60, None, "firstchild"),
                            "nlbw": V("Module ajouté", 80, {"d": V("Display", 1)}, "firstchild"),
                            "logout": V("Log out", 999, None, "function"),
                        }
                    }
                }
            }
            if not ok:
                s.send_response(403)
                s.end_headers()
                s.wfile.write(b"<form><input name=luci_username></form>")
                return
            s.send_response(200)
            s.send_header("X-Frame-Options", "SAMEORIGIN")
            s.send_header("Content-Type", "application/json" if s.path.endswith("/menu") else "text/html")
            s.end_headers()
            s.wfile.write(
                json.dumps(m).encode()
                if s.path.endswith("/menu")
                else b"<html><body><header><a class=brand>OpenWrt</a><ul id=topmenu><li>x</ul><div id=indicators><span>Unsaved</span></div></header><div id=maincontent>PAGE "
                + s.path.encode()
                + b"</div><footer>pied</footer>"
            )
            return
        s.send_response(200)
        s.send_header("Content-Type", "text/html")
        s.end_headers()
        s.wfile.write(st.get("page") or PAGE)

    def do_POST(s):
        if s.path.startswith("/cgi-bin/luci/"):
            c = s.rfile.read(int(s.headers["Content-Length"])).decode()
            good = "luci_username=root&luci_password=bon" in c
            s.send_response(302 if good else 403)
            if good:
                s.send_header("Set-Cookie", "sysauth_http=ok; path=/cgi-bin/luci/; SameSite=strict; HttpOnly")
                s.send_header("Location", "/cgi-bin/luci/")
            s.end_headers()
            return
        if s.path in ("/cgi-bin/cgi-exec", "/cgi-bin/cgi-upload"):
            d = s.rfile.read(int(s.headers["Content-Length"]))
            s.send_response(200)
            s.end_headers()
            if s.path.endswith("upload"):
                appels.append(("upload", b"firmware.bin" in d, b"backup.tar.gz" in d))
                s.wfile.write(b'{"size":3,"sha256sum":"abc"}')
                return
            c = urllib.parse.parse_qs(d.decode())["command"][0]
            appels.append(("cgi", c))
            s.wfile.write(
                json.dumps(
                    [
                        {
                            "name": "nano",
                            "version": "8",
                            "description": "x",
                            "installed-size": 9000,
                            "reverse-depends": [],
                        },
                        {
                            "name": "busybox",
                            "version": "1",
                            "description": "y",
                            "installed-size": 1,
                            "reverse-depends": ["z"],
                        },
                        {
                            "name": "libz",
                            "version": "1",
                            "description": "y",
                            "installed-size": 1,
                            "reverse-depends": ["z"],
                        },
                    ]
                    if "list" in c
                    else {"code": 0, "stdout": "OK"}
                ).encode()
            )
            return
        if s.path == "/cgi-bin/cgi-backup":
            appels.append(("backup", s.rfile.read(int(s.headers["Content-Length"])).decode()[:12]))
            s.send_response(200)
            s.send_header("Content-Disposition", "attachment; filename=b.tar.gz")
            s.end_headers()
            s.wfile.write(b"x")
            return
        out = []
        for q in json.loads(s.rfile.read(int(s.headers["Content-Length"]))):
            sid, o, m, a = q["params"]
            who = {"a" * 32: "maison", "b" * 32: "root"}.get(sid)
            r = {"jsonrpc": "2.0", "id": q["id"]}
            if m == "login":
                r["result"] = (
                    [0, {"ubus_rpc_session": ("b" if a["username"] == "root" else "a") * 32}]
                    if a["password"] == "bon"
                    else [6]
                )
            elif (
                st["exp"]
                or not who
                or m not in U(G["read"], o) | (U(G["write"], o) | LU.get(o, set()) if who == "root" else set())
            ):
                r["error"] = {"code": -32002}
                refus.append((who, o, m))
            elif m == "access":
                r["result"] = [0, {"access": who == "root"}]
            elif m == "destroy":
                r["result"] = [0]
            elif o == "uci":
                r["result"] = uci(m, a, who)
            else:
                z = ans(o, m, a)
                r["result"] = [0, z] if z is not None else [4]
            out.append(r)
        s.send_response(200)
        s.end_headers()
        s.wfile.write(json.dumps(out).encode())


v = http.server.ThreadingHTTPServer(("127.0.0.1", 8099), H)
threading.Thread(target=v.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    g = b.new_page(timezone_id="America/New_York", locale="fr-CA", viewport={"width": 1360, "height": 900})
    e = []
    g.on("pageerror", lambda x: e.append(str(x)))
    g.on("console", lambda x: x.type == "error" and e.append(x.text))

    def login(u, pw="bon"):
        g.fill("#u", u)
        g.fill("#p", pw)
        g.click("#f button")
        g.wait_for_timeout(700)

    nav = lambda t: (g.click(f'nav button:text-is("{t}")'), g.wait_for_timeout(500))
    toast = lambda: g.inner_text("#toast")
    g.add_init_script('localStorage.setItem("maison-menu",JSON.stringify(["Système","Réseau","Politiques","Outils","Journaux"]))')
    g.goto("http://127.0.0.1:8099/")
    g.evaluate("attente=1500")
    login("maison", "x")
    print(g.inner_text("#msg"))
    login("maison")
    print(g.inner_text("#role"))
    for n in [
        "Trafic",
        "Interfaces",
        "Wi-Fi",
        "VLAN et prises",
        "Routes",
        "Règles de pare-feu",
        "Redirections de ports",
        "VPN",
        "Diagnostic",
        "Appareils",
        "Contrôle parental",
        "Page de blocage",
        "Terminal SSH",
        "Réglages",
        "Services",
        "Processus",
        "Zones",
        "Règles NAT",
        "Groupes d’adresses",
        "DHCP et DNS",
        "Logiciels",
        "Tâches planifiées",
        "Accès SSH",
        "Voyants",
        "Journal du noyau",
        "Page de blocage",
        "Événements système",
    ]:
        nav(n)
        print("##", n, "|", g.inner_text("#vue").replace("\n", " / ")[:420])
    nav("Règles de pare-feu")
    print("interrupteurs actifs en lecture seule:", g.locator(".inter:not([disabled])").count(), "refus:", set(refus))
    g.click("#out")
    login("root")
    print(g.inner_text("#role"))
    nav("Appareils")
    g.click('[data-k="a02:00:00:00:00:03"]')
    g.wait_for_timeout(200)
    g.screenshot(path="c.png")
    g.click("dialog .rouge")
    g.wait_for_timeout(3500)
    print(toast(), CFG["firewall"].get("bloc_020000000003"))
    print(g.inner_text("#vue tbody"))
    g.click('[data-k="a02:00:00:00:00:03"]')
    g.wait_for_timeout(3500)
    print(toast(), "bloc_020000000003" in CFG["firewall"])
    nav("Règles de pare-feu")
    g.click('[data-k="rcfg05"]')
    g.click("dialog .rouge")
    g.wait_for_timeout(3500)
    print(toast(), CFG["firewall"]["cfg05"].get("enabled"))
    g.screenshot(path="d.png")
    err = lambda: g.inner_text("dialog .err") if g.locator("dialog[open]").count() else "ENVOYÉ"
    ok = lambda: (g.click("dialog button.b >> nth=0"), g.wait_for_timeout(150))
    fin = lambda: (g.wait_for_timeout(3600), print("  >", toast()))
    clic = lambda k: (g.click(f'[data-k="{k}"]'), g.wait_for_timeout(300))
    I = g.locator("dialog input")
    Se = g.locator("dialog select")
    sec = lambda c, p: [{a: b for a, b in v.items() if a != ".index"} for k, v in CFG[c].items() if k.startswith(p)]
    F = lambda l, v: g.locator("dialog label", has_text=l).locator("input,select,textarea").first.fill(v)
    C = lambda l, v: g.locator("dialog label", has_text=l).locator("select").first.select_option(v)
    print("== wifi")
    nav("Wi-Fi")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue tbody"))
    clic("wdefault_radio1")
    print(toast())
    clic("mdefault_radio1")
    F("Nom du", "Maison 5G")
    C("Sécurité", "sae-mixed")
    ok()
    print(err())
    F("Mot de passe", "court")
    ok()
    print(err())
    F("Mot de passe", "motdepasse5")
    ok()
    fin()
    print(CFG["wireless"]["default_radio1"])
    clic("raradio1")
    g.locator("dialog label", has_text="Radio allumée").locator("input").check()
    C("Canal", "149")
    F("Pays", "ca")
    ok()
    print(err())
    F("Pays", "CA")
    ok()
    fin()
    print(CFG["wireless"]["radio1"])
    g.wait_for_timeout(4200)
    clic("mdefault_radio1")
    F("Nom du", "Maison 5")
    ok()
    fin()
    print(
        "clé gardée:", CFG["wireless"]["default_radio1"]["key"], "| clé source visible:", "CLE-SECRETE" in g.content()
    )
    nav("Interfaces")
    clic("ni")
    F("Nom", "Invités")
    ok()
    print(err())
    F("Nom", "invites")
    F("Adresse", "192.168.1.1")
    ok()
    print(err())
    F("Adresse", "192.168.30.1")
    ok()
    fin()
    print([k for c in CFG for k in CFG[c] if "invites" in k])
    nav("Wi-Fi")
    g.wait_for_timeout(500)
    clic("ajradio0")
    F("Nom du", "Invites")
    C("Sécurité", "none")
    ok()
    print(err())
    print("réseaux", g.locator("dialog label", has_text="Réseau local").locator("option").all_inner_texts())
    C("Réseau local", "invites")
    ok()
    fin()
    print(sec("wireless", "wifi_"))
    g.wait_for_timeout(500)
    g.screenshot(path="w1.png")
    st["wwan"] = "Source"
    clic("scradio0")
    g.screenshot(path="w2.png")
    g.click("dialog .ligne >> nth=0")
    g.wait_for_timeout(200)
    F("Mot de passe", "motdepasse9")
    ok()
    g.wait_for_timeout(9000)
    print("échec attendu…")
    g.wait_for_timeout(43000)
    print(toast(), sec("wireless", "source_"), CFG["wireless"]["wifinet2"].get("disabled"))
    nav("Interfaces")
    g.wait_for_timeout(500)
    clic("sinvites")
    ok()
    fin()
    print([k for c in CFG for k in CFG[c] if "invites" in k], sec("wireless", "wifi_"))
    nav("Interfaces")
    M = lambda k: (g.click(f'[data-k="m{k}"]'), g.wait_for_timeout(300))
    g.wait_for_timeout(400)
    M("wwan")
    g.select_option("dialog select", "static")
    I = g.locator("dialog input")
    ok = lambda: (g.click("dialog .b >> nth=0"), g.wait_for_timeout(100))

    def essai(ip, ma, gw, dns=""):
        for k, x in enumerate((ip, ma, gw, dns)):
            I.nth(k).fill(x)
        ok()
        return g.inner_text("dialog .err") if g.locator("dialog[open]").count() else "ENVOYÉ"

    for a in [
        ("192.168.2", "24", "192.168.2.1"),
        ("192.168.2.255", "24", "192.168.2.1"),
        ("192.168.2.50", "24", "10.0.0.1"),
        ("192.168.1.50", "24", "192.168.1.254"),
        ("192.168.2.50", "24", "192.168.2.1", "abc"),
    ]:
        print(a, essai(*a))
    g.screenshot(path="f.png")
    print(essai("192.168.2.50", "24", "192.168.2.1", "1.1.1.1 9.9.9.9"))
    g.wait_for_timeout(3500)
    print(toast(), CFG["network"]["wwan"])
    M("wwan")
    g.select_option("dialog select", "dhcp")
    I.nth(3).fill("")
    ok()
    g.wait_for_timeout(3500)
    print(toast(), CFG["network"]["wwan"])
    M("lan")
    I.nth(0).fill("50")
    I.nth(1).fill("40")
    ok()
    print(g.inner_text("dialog .err"))
    I.nth(1).fill("199")
    ok()
    g.wait_for_timeout(3500)
    print(toast(), CFG["dhcp"]["lan"])
    err = lambda: g.inner_text("dialog .err") if g.locator("dialog[open]").count() else "ENVOYÉ"
    ok = lambda: (g.click("dialog button.b >> nth=0"), g.wait_for_timeout(150))
    fin = lambda: (g.wait_for_timeout(3600), print("  >", toast()))
    clic = lambda k: (g.click(f'[data-k="{k}"]'), g.wait_for_timeout(300))
    I = g.locator("dialog input")
    Se = g.locator("dialog select")
    sec = lambda c, p: [v for k, v in CFG[c].items() if k.startswith(p)]
    print("== système")
    nav("Appareils")
    g.wait_for_timeout(500)
    clic("f02:00:00:00:00:03")
    I.nth(0).fill("192.168.1.160")
    ok()
    print(err())
    I.nth(0).fill("192.168.1.50")
    ok()
    fin()
    print(sec("dhcp", "hote_"))
    g.wait_for_timeout(300)
    print(g.inner_text('[data-k="f02:00:00:00:00:03"]'))
    clic("f02:00:00:00:00:03")
    g.click("dialog .rouge")
    fin()
    print(sec("dhcp", "hote_"))
    nav("Réglages")
    g.wait_for_timeout(500)
    clic("ri")
    I.nth(0).fill("mon routeur")
    ok()
    print(err())
    I.nth(0).fill("Maison-1")
    Se.nth(0).select_option("Europe/Paris")
    ok()
    fin()
    print(CFG["system"]["cfg_s"])
    clic("rm")
    I.nth(0).fill("court")
    ok()
    print(err())
    I.nth(0).fill("motdepasse10")
    I.nth(1).fill("motdepasse10")
    ok()
    g.wait_for_timeout(300)
    print(toast(), appels[-1])
    g.screenshot(path="s1.png")
    with g.expect_download() as dl:
        clic("rs")
    print("sauvegarde", dl.value.suggested_filename, appels[-1])
    CFG["system"]["cfg_s"].update(timezone="UTC", zonename="UTC")
    staged.clear()
    nav("Services")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue tbody"))
    clic("vsysntpd")
    g.wait_for_timeout(400)
    print(appels[-1])
    nav("Processus")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue tbody"))
    nav("Diagnostic")
    g.fill(".outil input", "-c 1; reboot")
    g.click(".outil button")
    print(g.inner_text(".sortie"))
    g.fill(".outil input", "exemple.com")
    g.click(".outil button")
    g.wait_for_timeout(300)
    print(g.inner_text(".sortie"), appels[-1])
    g.wait_for_timeout(4500)
    print("gardé après rafraîchissement:", g.input_value(".outil input"))
    g.keyboard.press("Control+k")
    g.fill("#pq", "adresse fixe")
    g.wait_for_timeout(200)
    assert g.locator(".res").first.inner_text().startswith("DHCP et DNS"), g.locator(".res").all_inner_texts()
    g.fill("#pq", "tabl")
    g.keyboard.press("Enter")
    g.wait_for_timeout(300)
    assert "Tablette" in g.inner_text("dialog h2")
    g.keyboard.press("Escape")
    print("== vlan")
    nav("VLAN et prises")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue tbody"))
    fv = lambda: (g.wait_for_timeout(6500), print("  >", toast()))
    N = lambda: {
        k: {a: b for a, b in v.items() if a in ("vlan", "ports", "device")}
        for k, v in CFG["network"].items()
        if v[".type"] == "bridge-vlan" or k == "lan"
    }
    clic("va")
    ok()
    fv()
    print(N())
    g.wait_for_timeout(600)
    cas = lambda l, q: g.locator("dialog .jours").nth(l).locator("label", has_text=q).locator("input")
    clic("nvl")
    F("Numéro", "1")
    ok()
    print(err())
    F("Numéro", "20")
    F("Nom du réseau", "cameras")
    F("Adresse du", "192.168.2.1")
    ok()
    print(err())
    F("Adresse du", "192.168.20.1")
    [cas(0, q).check() for q in ("lan1", "lan2", "lan3", "lan4")]
    ok()
    print(err())
    [cas(0, q).uncheck() for q in ("lan2", "lan3", "lan4")]
    cas(1, "lan1").check()
    ok()
    print(err())
    cas(1, "lan1").uncheck()
    cas(1, "lan4").check()
    g.locator("dialog label", has_text="Accessible depuis").locator("input").check()
    ok()
    fv()
    print(N())
    print([k for c in CFG for k in CFG[c] if "cameras" in k], CFG["network"]["cameras"]["device"])
    g.wait_for_timeout(600)
    print(g.inner_text("#vue tbody >> nth=1"))
    g.screenshot(path="vl1.png")
    clic("pvlan2")
    Se.nth(0).select_option("20")
    cas(0, "20").check()
    ok()
    print(err())
    cas(0, "20").uncheck()
    g.screenshot(path="vl2.png")
    ok()
    fv()
    print(N())
    clic("nvl")
    F("Numéro", "30")
    g.locator("dialog label", has_text="Créer un réseau").locator("input").uncheck()
    ok()
    print(err())
    cas(0, "lan2").check()
    cas(1, "lan4").check()
    ok()
    fv()
    print(N())
    clic("pvlan3")
    Se.nth(0).select_option("20")
    ok()
    g.wait_for_timeout(200)
    fv()
    clic("pvlan4")
    Se.nth(0).select_option("_")
    ok()
    g.wait_for_timeout(300)
    print(g.inner_text("dialog h2"))
    g.click("dialog .sec")
    g.wait_for_timeout(200)
    nav("Wi-Fi")
    g.wait_for_timeout(500)
    clic("ajradio1")
    print("réseaux Wi-Fi", g.locator("dialog label", has_text="Réseau local").locator("option").all_inner_texts())
    g.click("dialog .sec")
    nav("VLAN et prises")
    g.wait_for_timeout(500)
    clic("sv20")
    print(g.inner_text("dialog form").replace(chr(10), " ")[:230])
    ok()
    fv()
    print(N(), [k for c in CFG for k in CFG[c] if "cameras" in k])
    clic("sv30")
    ok()
    fv()
    clic("vd")
    ok()
    fv()
    print(N())
    print("== LuCI avancé")
    print(
        g.locator("#nl summary").all_inner_texts(),
        g.locator("#nl details h2").all_text_contents(),
        g.locator("#nl details button").all_text_contents(),
    )
    g.click("#nl summary")
    g.click("#nl details button >> nth=0")
    g.wait_for_timeout(900)
    fr = g.frame_locator("#vue iframe")
    print(fr.locator("#maincontent").inner_text(), "| cadre caché:", not fr.locator(".brand").is_visible())
    g.screenshot(path="l1.png")
    # EN: any menu group can be folded, even the one of the current screen. FR : tout groupe se replie, même celui de l’écran affiché.
    g.click("#nl summary")
    g.click('#nl .grp:text-is("Outils")')
    assert g.locator("#nl details[open]").count() == 0, "LuCI avancé se rouvre"
    g.click('#nl .grp:text-is("Outils")')
    assert g.locator("#nl details[open]").count() == 0, "LuCI avancé se rouvre"
    nav("Interfaces")
    grp_ = g.locator('#nl .grp:text-is("Réseau")')
    grp_.click()
    g.wait_for_timeout(2500)
    assert grp_.get_attribute("aria-expanded") == "false", "groupe impossible à replier"
    grp_.click()
    print("== terminal")
    nav("Terminal SSH")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue")[:60])
    st["ttyd"] = True
    nav("État")
    nav("Terminal SSH")
    g.wait_for_timeout(500)
    clic("ns")
    F("Nom", "Vieux switch")
    F("Adresse", "-oProxy")
    ok()
    print(err())
    F("Adresse", "127.0.0.1")
    F("Port", "2222")
    F("Utilisateur", "essai")
    ok()
    fin()
    print(sec("maison_ssh", "session_"))
    k = [k for k in CFG["maison_ssh"]][0]
    if os.path.exists(TTYD) and os.environ.get("MAISON_SSH_TEST"):

        def term(attend, tape=None, n=0):
            f = g.frame_locator("#tcorps iframe >> nth=%d" % n)
            for _ in range(40):
                tx = g.frames[-1].evaluate(
                    "()=>{const b=window.term&&window.term.buffer.active;if(!b)return '';let s='';for(let i=0;i<b.length;i++)s+=b.getLine(i).translateToString(true)+'\\n';return s}"
                )
                if attend in tx:
                    break
                g.wait_for_timeout(250)
            else:
                print("PAS VU", attend, "|", tx[-300:])
                return tx
            if tape is not None:
                f.locator(".xterm-helper-textarea").focus()
                g.keyboard.type(tape)
                g.keyboard.press("Enter")
            return tx

        clic("c" + k)
        g.wait_for_timeout(1500)
        tx = term("Session terminée")
        print("refus normal:", [l for l in tx.split("\n") if "no matching" in l])
        g.click(".onglet [aria-label^=Fermer]")
        g.wait_for_timeout(500)
        print("fermé:", appels[-1], g.locator("#terms").is_visible())
        clic("m" + k)
        g.locator("dialog label", has_text="ancien").locator("input").check()
        ok()
        fin()
        clic("c" + k)
        g.wait_for_timeout(1200)
        term("(yes/no", "yes")
        term("password:", "MotTest123")
        term("$", "echo bonjour-$((40+2))")
        tx = term("bonjour-42")
        print("commande exécutée:", "bonjour-42" in tx, "| mot de passe visible:", "MotTest123" in tx)
        g.wait_for_timeout(4500)
        g.screenshot(path="tm.png")
        nav("Diagnostic")
        g.wait_for_timeout(300)
        nav("Terminal SSH")
        g.wait_for_timeout(600)
        print("gardé après navigation:", "bonjour-42" in term("bonjour-42"))
        import urllib.request, urllib.error

        j = (
            json.loads(appels[-1][2])
            if appels[-1][0] == "term"
            else [json.loads(z[2]) for z in appels if z[0] == "term" and "chemin" in z[2]][-1]
        )
        for p in ("/", "/token", "/" + j["chemin"][:-1] + "x/"):
            try:
                print(
                    "adresse devinée",
                    p[:8],
                    urllib.request.urlopen("http://127.0.0.1:%d%s" % (j["port"], p), timeout=3).status,
                )
            except Exception as z:
                print("adresse devinée", p[:8], z)
        clic("o" + k)
        ok()
        g.wait_for_timeout(500)
        print(toast(), "known_hosts:", open("/root/.ssh/known_hosts").read()[:20])
        g.click(".onglet [aria-label^=Fermer]")
        g.wait_for_timeout(600)
        print(
            "ttyd restant:", subprocess.run("pgrep -c ttyd", shell=True, capture_output=True, text=True).stdout.strip()
        )
    nav("Diagnostic")
    g.select_option(".outil select", "trace")
    g.fill(".outil input", "1.1.1.1")
    g.click(".outil button")
    g.wait_for_timeout(400)
    print("traceroute:", appels[-1][1]["command"], g.inner_text(".sortie")[:20])
    print("== nouveaux écrans")
    nav("DHCP et DNS")
    g.wait_for_timeout(400)
    clic("dn")
    g.locator("dialog label", has_text="seulement").locator("input").check()
    ok()
    print(err())
    F("Serveurs DNS", "1.1.1.1 9.9.9.9")
    ok()
    fin()
    print(CFG["dhcp"]["cfgd"])
    clic("an")
    F("Nom", "nas.lan")
    F("Adresse", "192.168.1.20")
    ok()
    fin()
    print(sec("dhcp", "nom_"))
    g.wait_for_timeout(300)
    g.screenshot(path="n1.png")
    nav("Routes")
    g.wait_for_timeout(400)
    clic("nt")
    F("Destination", "10.0.0.0/0")
    ok()
    print(err())
    F("Destination", "10.20.0.0/24")
    F("Passerelle", "192.168.1.254")
    ok()
    fin()
    print(sec("network", "route_"))
    nav("Zones")
    g.wait_for_timeout(400)
    clic("mcfg02")
    C("Accès au routeur", "DROP")
    ok()
    print(err())
    g.click("dialog .sec")
    clic("nz")
    F("Nom", "iot")
    g.locator("dialog .jours").nth(1).locator("input").nth(1).check()
    ok()
    fin()
    print(sec("firewall", "zone_"), sec("firewall", "passage_"))
    g.screenshot(path="n2.png")
    clic("mcfg02")
    ok()
    fin()
    print(
        "lan intact:",
        {k: v for k, v in CFG["firewall"]["cfg02"].items() if k[0] != "."},
        CFG["firewall"]["cfg04"]["src"],
    )
    nav("Règles NAT")
    clic("nn")
    F("Nom", "Test")
    C("Action", "SNAT")
    ok()
    print(err())
    F("Nouvelle adresse", "203.0.113.5")
    ok()
    fin()
    print(sec("firewall", "nat_"))
    nav("Groupes d’adresses")
    clic("ng")
    F("Nom", "pubs")
    F("Adresses", "203.0.113.0/24")
    ok()
    fin()
    k = [k for k in CFG["firewall"] if k.startswith("groupe_")][0]
    clic("g" + k)
    fin()
    print(sec("firewall", "groupe_"), [x for x in sec("firewall", "regle_") if "ipset" in x])
    k = [k for k, v in CFG["firewall"].items() if "ipset" in v][0]
    nav("Règles de pare-feu")
    print("modifier absent:", g.locator(f'[data-k="e{k}"]').count() == 0)
    clic("s" + k)
    ok()
    fin()
    nav("Accès SSH")
    g.wait_for_timeout(500)
    clic("mcfgb")
    g.locator("dialog label", has_text="Connexion par").locator("input").uncheck()
    ok()
    print(err())
    g.click("dialog .sec")
    clic("ac")
    F("Clé", "-----BEGIN PRIVATE KEY-----")
    ok()
    print(err())
    F("Clé", "ssh-ed25519 " + "A" * 68 + " pc-test")
    ok()
    g.wait_for_timeout(500)
    print(toast(), appels[-1], g.inner_text("#vue tbody >> nth=1"))
    nav("Tâches planifiées")
    g.wait_for_timeout(400)
    clic("ct")
    F("Contenu", "4 * reboot")
    ok()
    print(err())
    F("Contenu", "0 4 * * 1 reboot")
    ok()
    g.wait_for_timeout(500)
    print(toast(), FICH["/etc/crontabs/root"], appels[-1])
    nav("Voyants")
    g.wait_for_timeout(400)
    clic("mled_wan")
    C("Comportement", "none")
    ok()
    fin()
    print({k: v for k, v in CFG["system"]["led_wan"].items() if k[0] != "."})
    nav("Logiciels")
    g.wait_for_timeout(600)
    print(g.inner_text("#vue tbody"))
    g.fill("#q", "nano")
    clic("cp")
    print(appels[-1])
    g.screenshot(path="n3.png")
    clic("inano-plus")
    ok()
    g.wait_for_timeout(600)
    print(toast(), appels[-2:])
    g.fill("#q", "")
    nav("Journal du noyau")
    g.wait_for_timeout(500)
    print(g.inner_text("#vue tbody"))
    open("/tmp/f.bin", "w").write("abc")
    nav("Réglages")
    g.wait_for_timeout(300)
    clic("mj")
    g.set_input_files("dialog input", "/tmp/f.bin")
    ok()
    g.wait_for_timeout(600)
    print(toast(), err())
    st["fwok"] = True
    clic("mj")
    g.set_input_files("dialog input", "/tmp/f.bin")
    ok()
    g.wait_for_timeout(600)
    print(g.inner_text("dialog h2"), "|", toast(), e)
    F("INSTALLER", "oui")
    ok()
    print(err())
    g.screenshot(path="n4.png")
    g.click("dialog .sec")
    clic("re")
    g.set_input_files("dialog input", "/tmp/f.bin")
    ok()
    g.wait_for_timeout(600)
    print(g.inner_text("dialog form")[:150])
    g.click("dialog .sec")
    print("jamais flashé:", not any("sysupgrade" in str(z) for z in appels))
    print("== horaires")
    nav("Contrôle parental")
    g.wait_for_timeout(500)
    g.wait_for_timeout(400)
    clic("tz")
    fin()
    print(CFG["system"])
    clic("nh")
    Se.nth(0).select_option("02:00:00:00:00:03")
    I.nth(0).fill("00:00")
    I.nth(1).fill("00:00")
    ok()
    print(err())
    I.nth(1).fill("23:59")
    ok()
    fin()
    print(sec("maison", "horaire_"))
    print(g.inner_text("#vue tbody"))
    g.screenshot(path="h1.png")
    k = "e" + [k for k in CFG["maison"]][0]
    clic(k)
    I.nth(2).uncheck()
    g.screenshot(path="h2.png")
    ok()
    fin()
    print(sec("maison", "horaire_"))
    print("== nouveautés 1.1")
    nav("Carte du réseau")
    g.wait_for_timeout(1500)
    assert g.locator(".puce").count() >= 1 and not g.evaluate("window.X")
    print(g.inner_text(".tuiles").replace("\n", " "), "|", g.inner_text(".branches").replace("\n", " "))
    nav("Appareils")
    clic("n02:00:00:00:00:03")
    I.nth(0).fill("Télé du <salon>")
    Se.nth(0).select_option("tele")
    ok()
    fin()
    assert {"name": "Télé du salon", "genre": "tele"}.items() <= sec("maison", "app_")[0].items(), sec("maison", "app_")
    g.wait_for_timeout(800)
    assert "Télé du salon" in g.inner_text("#vue tbody")
    nav("Blocage des pubs")
    g.wait_for_timeout(700)
    dns = lambda: [z for z in CFG["dhcp"].values() if z[".type"] == "dnsmasq"][0]

    def poser(v):
        dns()["server"] = v
        nav("Trafic")
        nav("Blocage des pubs")
        g.wait_for_timeout(900)

    poser(["/bureau.lan/10.0.0.1"])
    clic("fstd")
    fin()
    assert dns()["server"] == ["/bureau.lan/10.0.0.1", "94.140.14.14", "94.140.15.15"] and dns()["noresolv"] == "1", dns()
    st["filtre"] = 1
    clic("tf")
    g.wait_for_timeout(600)
    assert "Ça marche" in toast(), toast()
    st["filtre"] = 0
    clic("tf")
    g.wait_for_timeout(600)
    assert "Pas de blocage" in toast(), toast()
    clic("df")
    fin()
    assert CFG["firewall"]["dns_force"]["src_dport"] == "53"
    g.wait_for_timeout(800)
    clic("df")
    fin()
    assert "dns_force" not in CFG["firewall"]
    g.wait_for_timeout(800)
    clic("foff")
    fin()
    assert dns()["server"] == ["/bureau.lan/10.0.0.1"] and "noresolv" not in dns(), dns()
    poser(["1.1.1.1"])
    clic("ffam")
    assert "1.1.1.1" in g.inner_text("dialog")
    g.click("dialog .sec")
    dns().pop("server")
    st["puce"] = "BCM43602"
    nav("Wi-Fi invités")
    g.wait_for_timeout(4500)
    clic("nvi")
    I.nth(0).fill('Chez "nous"')
    I.nth(1).fill("cle;secrete,1")
    ok()
    g.wait_for_timeout(4500)
    wi = [z for z in CFG["wireless"].values() if z.get("network") == "invites"][0]
    assert wi["encryption"] == "psk2" and wi["isolate"] == "1" and wi["key"] == "cle;secrete,1", wi
    assert CFG["firewall"]["zone_invites"]["input"] == "REJECT" and CFG["firewall"]["net_invites"]["dest"] == "wan"
    assert "cle;secrete,1" in g.inner_text("dialog")
    g.screenshot(path="qr_invites.png")
    from PIL import Image as Im
    import numpy as np, cv2

    lu = cv2.QRCodeDetector().detectAndDecode(np.array(Im.open("qr_invites.png").convert("RGB")))[0]
    assert lu == r'WIFI:T:WPA;S:Chez \"nous\";P:cle\;secrete\,1;;', lu
    g.click("dialog .b")
    nav("Wi-Fi")
    g.wait_for_timeout(4500)
    g.locator('[data-k^="aj"]').first.click()
    g.wait_for_timeout(200)
    assert Se.nth(0).locator("option").all_inner_texts() == ["WPA2 seulement", "Aucune (réseau ouvert)"]
    g.click("dialog .sec")
    st["puce"] = "MT7915E"
    g.wait_for_timeout(4500)
    g.locator('[data-k^="aj"]').first.click()
    g.wait_for_timeout(200)
    # EN: every other chip keeps WPA3, and it stays the default. FR : toutes les autres puces gardent WPA3, par défaut.
    assert Se.nth(0).input_value() == "sae-mixed" and Se.nth(0).locator("option").count() == 4
    g.click("dialog .sec")
    nav("Wi-Fi invités")
    g.wait_for_timeout(4500)
    clic("q" + wi[".name"])
    g.wait_for_timeout(300)
    assert "cle;secrete,1" in g.inner_text("dialog")
    g.click("dialog .b")
    clic("sinvites")
    ok()
    fin()
    assert not [k for c in ("network", "firewall", "wireless", "dhcp") for k, z in CFG[c].items() if "invites" in k or z.get("network") == "invites"]
    nav("Diagnostic")
    g.click("#vue .w .b")
    g.wait_for_timeout(1500)
    assert "Tout fonctionne" in g.inner_text(".verdict"), g.inner_text(".etapes")
    st["panne"] = 1
    g.click("#vue .w .b")
    g.wait_for_timeout(1500)
    assert "chez lui" in g.inner_text(".verdict"), g.inner_text(".etapes")
    st["panne"] = 0
    print("nouveautés : tout est bon")
    print("== règles")
    nav("Règles de pare-feu")
    clic("nr")

    def regle(n, de, vers, se, po, ac, sip=""):
        I.nth(0).fill(n)
        Se.nth(0).select_option(de)
        Se.nth(1).select_option(vers)
        Se.nth(2).select_option(se)
        Se.nth(3).select_option(ac)
        I.nth(1).fill(sip)
        if se in ("tcp", "udp", "tcp udp"):
            I.nth(3).fill(po)
        ok()
        return err()

    for a in [
        ("X", "wan", "lan", "all", "", "ACCEPT"),
        ("X", "lan", "@", "tcp", "80", "DROP"),
        ("X", "lan", "lan", "tcp", "1", "DROP"),
        ("X", "lan", "wan", "tcp", "99999", "DROP"),
        ("X", "lan", "wan", "tcp", "1", "DROP", "300.1.1.1"),
    ]:
        print(a, regle(*a))
    print(regle("Bloquer DNS <b>", "lan", "wan", "tcp udp", "53, 853", "REJECT", "192.168.1.134"))
    fin()
    print(sec("firewall", "regle_"))
    k = [k for k in CFG["firewall"] if k.startswith("regle_")][0]
    clic("e" + k)
    print("relu", [I.nth(i).input_value() for i in range(4)], Se.nth(2).input_value())
    Se.nth(2).select_option("all")
    ok()
    fin()
    print(sec("firewall", "regle_"))
    g.screenshot(path="r1.png")
    clic("s" + k)
    ok()
    fin()
    print(len(sec("firewall", "regle_")))
    print("== redirections")
    nav("Redirections de ports")
    clic("nd")
    for v in [
        ("Cam", "8080", "192.168.2.5", ""),
        ("Cam", "8080", "192.168.1.1", ""),
        ("Cam", "80-90", "192.168.1.134", "80"),
        ("Cam", "8080", "192.168.1.134", "80"),
    ]:
        for i, x in enumerate(v):
            I.nth(i).fill(x)
        ok()
        print(v, err())
    fin()
    print(sec("firewall", "redir_"))
    g.screenshot(path="r2.png")
    k = [k for k in CFG["firewall"] if k.startswith("redir_")][0]
    clic("s" + k)
    ok()
    fin()
    print(len(sec("firewall", "redir_")))
    print("== blocage")
    nav("Page de blocage")
    g.wait_for_timeout(400)
    clic("pt")
    I.nth(0).fill("Pause Internet")
    g.fill("dialog textarea", "C’est l’heure\nde dormir <b>")
    ok()
    fin()
    print(CFG["maison"].get("page"))
    clic("pb")
    fin()
    print(CFG["maison"]["page"]["enabled"])
    clic("pb")
    fin()
    print(CFG["maison"]["page"]["enabled"])
    g.wait_for_timeout(500)
    g.screenshot(path="pb.png")
    print("== vpn")
    nav("VPN")
    g.wait_for_timeout(300)
    print(g.inner_text("#vue")[:160])
    st["wg"] = 1
    g.wait_for_timeout(4300)
    clic("cv")
    for x in ("http://a.b", "192.168.2.40", "maison.exemple.net"):
        I.nth(0).fill(x)
        ok()
        print(x, err())
    fin()
    print(CFG["network"]["vpn"], CFG["firewall"]["cfg02"], CFG["firewall"]["vpn_entree"], CFG["maison"]["vpn"])
    g.wait_for_timeout(600)
    clic("na")
    I.nth(0).fill("Téléphone")
    ok()
    fin()
    g.screenshot(path="q.png")
    conf = g.locator("dialog textarea").input_value()
    print(conf)
    import cv2

    im = cv2.imread("q.png")
    print("QR identique:", cv2.QRCodeDetector().detectAndDecode(im)[0] == conf)
    ok()
    print(sec("network", "pair_"), "renew", st["renew"])
    g.wait_for_timeout(500)
    g.screenshot(path="v.png", full_page=True)
    print("clé privée dans la page:", "AgICAgIC" in g.content())
    clic("na")
    I.nth(0).fill("PC")
    Se.nth(0).select_option("maison")
    ok()
    fin()
    c2 = g.locator("dialog textarea").input_value()
    print([l for l in c2.split(chr(10)) if "Allowed" in l or "Address" in l])
    ok()
    k = [k for k in CFG["network"] if k.startswith("pair_")][0]
    clic("s" + k)
    ok()
    fin()
    clic("sv")
    ok()
    fin()
    print(
        list(CFG["network"]), CFG["firewall"]["cfg02"]["network"], "vpn_entree" in CFG["firewall"], list(CFG["maison"])
    )
    st["confirm"] = False
    nav("Règles de pare-feu")
    g.click('[data-k="rcfg05"]')
    g.wait_for_timeout(28500)
    print("échec:", toast(), "erreurs", e)
    st["confirm"] = True
    nav("État")
    g.wait_for_timeout(9000)
    g.screenshot(path="a.png", full_page=True)
    print("XSS", g.evaluate("window.X"))
    print("hors ligne test")
    st["exp"] = True
    g.wait_for_timeout(4600)
    print(g.inner_text("#msg"))
    st["exp"] = False
    g.set_viewport_size({"width": 390, "height": 844})
    g.click("#demo")
    g.wait_for_timeout(5000)
    g.screenshot(path="b.png", full_page=True)
    w = []
    for n in [
        "Trafic",
        "Interfaces",
        "Wi-Fi",
        "VLAN et prises",
        "Routes",
        "Règles de pare-feu",
        "Redirections de ports",
        "VPN",
        "Diagnostic",
        "Appareils",
        "Contrôle parental",
        "Page de blocage",
        "Terminal SSH",
        "Réglages",
        "Services",
        "Processus",
        "Zones",
        "Règles NAT",
        "Groupes d’adresses",
        "DHCP et DNS",
        "Logiciels",
        "Tâches planifiées",
        "Accès SSH",
        "Voyants",
        "Journal du noyau",
        "Page de blocage",
        "Événements système",
    ]:
        g.click("#burger")
        nav(n)
        w.append(g.evaluate("document.documentElement.scrollWidth"))
    import cv2, numpy as np

    bad = []
    for n in list(range(1, 700, 23)):
        s = ("aZ9/+é= " * 200)[:n]
        M = np.array(g.evaluate("t=>qr(t)", s), np.uint8)
        im = np.kron(np.pad(1 - M, 4, constant_values=1) * 255, np.ones((6, 6), np.uint8)).astype(np.uint8)
        if cv2.QRCodeDetector().detectAndDecode(im)[0] != s:
            bad.append((n, len(M)))
    print("QR illisibles", bad)
    print("largeurs", w)
    g.set_viewport_size({"width": 1360, "height": 900})
    nav("État")
    g.wait_for_timeout(9000)
    for m in ("light", "dark"):
        g.emulate_media(color_scheme=m)
        for k, n in enumerate(("petrole", "turquoise", "vert", "rouge")):
            g.click("#bt")
            g.locator(".th").nth(k).click()
            if n == "turquoise" and m == "light":
                g.screenshot(path="t_panneau.png")
            g.click("dialog .b")
            g.wait_for_timeout(150)
            g.screenshot(path=f"t_{m}_{n}.png")
    OUB = g.evaluate("[...(window.OUBLIS||[])]")
    json.dump(OUB, open("oublis.json", "w"), ensure_ascii=False)
    g.reload()
    print("thème gardé:", g.evaluate("document.documentElement.dataset.theme"), "erreurs", e)

    print("== version 1.2")
    b.close()
    b = p.chromium.launch()
    st["exp"] = False
    for loc, texte in (("en-GB", True), ("fr-FR", False)):
        g = b.new_page(locale=loc, viewport={"width": 1300, "height": 560}, color_scheme="light")
        e = []
        g.on("pageerror", lambda x: e.append(str(x)))
        g.goto("http://127.0.0.1:8099/")
        assert g.evaluate("LOC()") == loc and g.evaluate("nb(1234.5,1)") == ("1,234.5" if texte else "1\u202f234,5")
        g.fill("#u", "root")
        g.fill("#p", "bon")
        g.click("#f button")
        g.wait_for_timeout(900)
        va = lambda k: (g.evaluate("k=>aller(k)", k), g.wait_for_timeout(700))
        tout = lambda: g.inner_text("#vue")
        if texte:
            for k in g.evaluate("Object.keys(V)"):
                va(k)
                assert not re.search(r"\d,\d (?!\d)|\d,\d+ (G|M|k)", g.inner_text("#app")), (k, "virgule décimale en anglais")
        # Menu et page défilent chacun de leur côté, et l'actualisation garde les deux positions.
        g.evaluate("for(const z of document.querySelectorAll('#nl .grp[aria-expanded=false]'))z.click()")
        g.evaluate("for(let z;z=document.querySelector('#nl .grp[aria-expanded=false]');)z.click()")
        va("reglages")
        P = lambda: g.evaluate("[scrollY,document.querySelector('#nav').scrollTop,document.querySelector('#app>main').scrollTop]")
        g.evaluate("document.querySelector('#nav').scrollTop=0")
        g.mouse.move(100, 300)
        g.mouse.wheel(0, 200)
        g.wait_for_timeout(300)
        assert P() == [0, 200, 0], P()
        g.mouse.move(800, 300)
        g.mouse.wheel(0, 90)
        g.wait_for_timeout(300)
        q = P()
        assert q[:2] == [0, 200] and q[2] > 0, q
        g.wait_for_timeout(4500)
        assert P() == q, "l'actualisation déplace la page"
        N = g.locator("#nl > button").all_text_contents()
        i = N.index("System" if texte else "Système")
        assert N[N.index("Network" if texte else "Réseau") - 1] == ("About" if texte else "À propos"), N
        assert N.count("Wi-Fi") == 2
        # Sans Dropbear : une explication, pas un chargement sans fin.
        st["absents"] = ("dropbear",)
        va("ssh")
        g.wait_for_timeout(4500)
        assert "Dropbear" in tout() and "…" not in tout(), tout()
        st["absents"] = ("network",)
        va("vlan")
        g.wait_for_timeout(4500)
        assert "OpenWrt" in tout() and "…" not in tout(), tout()
        st["absents"] = ()
        va("ssh")
        g.wait_for_timeout(4500)
        assert "Dropbear," not in tout(), tout()
        # Réglages qui visent un ancien réseau : signalés, sauf s'ils sont désactivés ou couverts par un réseau.
        CFG["dhcp"]["vieux"] = {".name": "vieux", ".type": "host", ".index": 90, "name": "Ancien", "mac": ["AA:BB:CC:00:11:22"], "ip": "10.77.0.5"}
        for k, z in (("a", {"src_ip": ["10.77.0.6"]}), ("b", {"src_ip": ["10.77.0.7"], "enabled": "0"}), ("c", {"src_ip": ["192.168.1.50"]}), ("d", {"src_ip": ["0.0.0.0/0"]}), ("e", {"dest": "wan", "dest_ip": ["10.77.0.8"]})):
            CFG["firewall"]["t" + k] = {".name": "t" + k, ".type": "rule", ".index": 90, "name": "Essai_" + k, "src": "lan", "target": "REJECT", **z}
        va("regles")
        va("etat")
        g.wait_for_timeout(4500)
        assert "10.77.0.5" in tout() and "Essai_a" in tout(), tout()
        assert not re.search("Essai_[bcde]", tout()), tout()
        del CFG["dhcp"]["vieux"]
        for k in "abcde":
            del CFG["firewall"]["t" + k]
        va("regles")
        va("etat")
        g.wait_for_timeout(4500)
        assert "10.77" not in tout()
        va("noyau")
        g.wait_for_timeout(600)
        assert re.search(r"20\d\d.*\d\d:\d\d", tout()), tout()
        # Luminosité et thème Nuit, gardés après rechargement.
        S = lambda: g.evaluate("RACINE.hasAttribute('data-sombre')")
        assert not S()
        g.emulate_media(color_scheme="dark")
        assert S()
        g.click("#bt")
        g.select_option("dialog select", "clair")
        assert not S()
        g.locator(".th").nth(4).click()
        assert S() and g.locator("dialog select").is_disabled()
        g.click("dialog .b")
        g.reload()
        g.wait_for_timeout(900)
        assert S() and g.evaluate("RACINE.dataset.theme") == "nuit"
        # Mise à jour depuis « À propos ».
        nul = len([z for z in appels if z[0] == "maj"])
        st["publie"] = {"version": "0.0.1"}
        va("apropos")
        assert len([z for z in appels if z[0] == "maj"]) == nul, "aucune vérification sans clic"
        cl = lambda k: (g.click(f'[data-k="{k}"]'), g.wait_for_timeout(500))
        cl("mv")
        assert not g.locator('[data-k="mi"]').count()
        st["publie"] = {"erreur": "reseau"}
        cl("mv")
        assert "GitHub" in tout()
        st["publie"] = {"version": "9.9.9", "en": "News <b>x</b>", "fr": "Nouveau <b>x</b>"}
        cl("mv")
        assert "<b>x</b>" in tout() and "9.9.9" in tout()
        st["finmaj"] = {"etape": "erreur", "code": "somme"}
        cl("mi")
        g.click("dialog .b")
        g.wait_for_timeout(7500)
        assert ("does not match" if texte else "ne correspond pas") in g.inner_text("#toast"), g.inner_text("#toast")
        st["finmaj"] = {"etape": "fini", "code": ""}
        cl("mi")
        g.click("dialog .b")
        g.wait_for_url("**/*")
        g.wait_for_timeout(12000)
        assert g.is_visible("#entree"), "la page doit se recharger et redemander la connexion"
        print(loc, g.inner_text("#msg"), "|", g.inner_text("#toast"), e)
        assert not e
        st["exp"] = False
        st.pop("page")
        g.close()
    print("version 1.2 : tout est bon")
