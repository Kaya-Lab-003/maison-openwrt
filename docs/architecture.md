# Architecture

By Adnen Yakoubi, Kaya Lab

```
Browser ── /maison/ (one static page) ──> uhttpd
   └────── /ubus (JSON-RPC) ──> rpcd ──> uci, netifd, iwinfo, LuCI modules
```

Maison has no server of its own. The page calls OpenWrt's `ubus` API, with the rights of the signed-in account.

| Path | Role |
|---|---|
| `src/web/js/` | The console. Files are joined in name order, from `00-noyau.js` to `90-cadre.js` |
| `src/web/i18n/en.json` | English texts. French is the source language |
| `src/router/acl.json` | Access rules for `rpcd` |
| `src/router/horaires.sh` | Service that applies schedules and the block page redirect, in its own nftables table |
| `src/router/bloque.sh` | Block page, served on port 8088 |
| `src/router/maj.sh` | Self-update from the About page: reads `dist/version.json`, checks the SHA-256, then runs the installer |
| `src/router/terminal.sh` | Starts one `ttyd` per SSH session, on ports 7691 to 7693 |
| `src/installer/installer.sh` | Installer template |
| `build.py` | Puts everything into `dist/maison-openwrt.sh` |

## How a change is applied

1. Values are staged with `uci set`, `uci add` or `uci delete`.
2. `uci apply` starts with a rollback timer: 30 seconds, 60 for VLANs.
3. The page waits, then calls `uci confirm`.
4. If that call never arrives, the router restores the previous configuration by itself.

This is LuCI's own mechanism. See `appliquer()` in `00-noyau.js`.

## Files on the router

| File | Content |
|---|---|
| `/www/maison/index.html` | The console |
| `/etc/config/maison` | Schedules, block page text, VPN address |
| `/etc/config/maison_ssh` | Saved SSH sessions, without passwords, readable by root only |
| `/etc/init.d/maison` | Service for schedules and the block page |
| `/usr/libexec/maison/` | Schedule and terminal scripts |
