# Maison

**A clear, friendly web console for OpenWrt routers.** Created by **Adnen Yakoubi**, **Kaya Lab**.

[Français](README.fr.md) · [Install](#install) · [VPN](#join-your-home-network-by-vpn) · [Live demo](https://kaya-lab-003.github.io/maison-openwrt/) · [Architecture](docs/architecture.md)

**[Try the live demo](https://kaya-lab-003.github.io/maison-openwrt/)**: no router needed. It runs in your browser with made-up data, so you can click everything safely.

[![Network map](docs/images/map-en.png)](https://kaya-lab-003.github.io/maison-openwrt/)

Maison ("home" in French) puts everyday router tasks one click away: see what is happening, cut a device off, open a port, split your network, join your home VPN from a phone. It is organised like an enterprise firewall console, but written in plain words, in English and French.

It is a single page served by the router itself. No cloud, no account, no tracking.

## What it does

| Area | Features |
|---|---|
| **Everyday** | Live network map, device names, pause and schedules, guest Wi-Fi with a QR code, ad blocking, connection check |
| **Dashboard** | Internet status, live throughput, ports, memory, alerts, top users |
| **Network** | Interfaces, Wi-Fi (networks, radios, change of source), VLANs per port, isolated guest networks, DHCP, DNS, static routes |
| **Policies** | Firewall rules by zone pair, port forwards, zones, NAT, address groups, WireGuard VPN with QR codes |
| **Devices** | Cut internet per device, access schedules, static addresses, block page |
| **Tools** | SSH terminal in the browser, ping, traceroute, DNS lookup |
| **System** | Packages, services, scheduled tasks, SSH keys, LEDs, backup, restore, OpenWrt upgrade |

**Quick search:** `Ctrl+K`, then an everyday word such as "ads" or "guest". **Help:** a "?" explains technical words where they appear.

![Ad blocking](docs/images/adblock-en.png)
![Parental controls](docs/images/parental-en.png)
![Firewall rules](docs/images/firewall-en.png)
![VLANs and ports](docs/images/vlan-en.png)

Five colour themes, including a neutral dark one called Night, with automatic, light or dark brightness, on computers and phones.

![Themes](docs/images/themes.png)

## Before you start

1. **Check that your router is supported** in the [Table of Hardware](https://openwrt.org/toh/start).
2. **Install OpenWrt.** Follow your model's own page, then these official guides:
   - [First-time installation](https://openwrt.org/docs/guide-quick-start/factory_installation)
   - [Firmware Selector](https://firmware-selector.openwrt.org/), to download the right image
   - [Installing OpenWrt, all methods](https://openwrt.org/docs/guide-user/installation/generic.flashing)
   - [Failsafe mode, factory reset and recovery](https://openwrt.org/docs/guide-user/troubleshooting/failsafe_and_factory_reset), worth reading **before** you need it
3. **Set a root password** and make sure LuCI opens at `http://192.168.1.1`.
4. **Make a backup** in LuCI: System > Backup / Flash Firmware.

> Flashing a router can make it unusable. Use the image for your exact model and hardware version.

## Install

Download [`dist/maison-openwrt.sh`](dist/maison-openwrt.sh), then from your computer (Windows PowerShell, macOS or Linux):

```sh
scp -O maison-openwrt.sh root@192.168.1.1:/tmp/
ssh -t root@192.168.1.1 "sh /tmp/maison-openwrt.sh"
```

Open **http://192.168.1.1/maison/**.

| Account | Rights |
|---|---|
| `maison` | View only. You choose its password during installation |
| `root` | View and change. Same password as LuCI and SSH |

The installer changes no network, Wi-Fi or firewall setting, and keeps LuCI. It offers two optional add-ons: the WireGuard VPN and the SSH terminal.

**Update:** as `root`, open **System > About**, then **Check for updates** (from version 1.2). The router contacts GitHub only when you press that button, and checks the file (SHA-256) before installing it. From an older version, run the same two commands with the new file. **Remove:** `sh /tmp/maison-openwrt.sh uninstall`.

After an OpenWrt upgrade, run the installer again.

## Join your home network by VPN

The VPN links your phone or laptop to your home through an encrypted [WireGuard](https://www.wireguard.com) tunnel. You reach your NAS, your cameras and the console itself without exposing anything else to the internet. Maison creates the keys, the interface and the firewall rule for you.

![VPN with two devices](docs/images/vpn-en.png)

**You need**

- WireGuard on the router. The installer offers it; otherwise the VPN screen shows the command to run.
- A public address, or a [dynamic DNS](https://openwrt.org/docs/guide-user/services/ddns/client) name if it changes often.
- The [WireGuard app](https://www.wireguard.com/install/) on the device you want to connect.

**Steps**

1. Sign in to Maison as `root`, then open **VPN**.
2. Click **Create the VPN**, enter your public address or domain name, and keep UDP port 51820.
3. Click **Add a device**, name it and choose what goes through the VPN:
   - **All internet traffic and home**, useful on public Wi-Fi;
   - **Only the home network**, everything else keeps its normal connection.
4. In the WireGuard app, tap **+**, then **Scan from QR code**. For a computer, copy the text configuration shown under the code instead.
5. Test **from outside**: turn off the phone's Wi-Fi, switch the tunnel on, then open `http://192.168.1.1/maison/`. The device turns to "Connected" in the list.

<img src="docs/images/vpn-qr-en.png" alt="QR code to scan with WireGuard" width="360">

*Demo code. Yours contains a secret key and is shown only once: do not share or publish it.*

**If it does not connect**

- **Your router is behind another router**, such as your provider's: also forward UDP port 51820 from that router to yours. The VPN screen shows both addresses.
- **Your provider shares one public address between customers** (CGNAT): incoming connections are impossible unless you ask them for a public address.
- **The address has changed**: correct it with **Change the address**. Devices already added keep the old one, so edit it in their app too, or add them again.

Device lost or sold? Click **Remove** next to its name: its access is withdrawn.

## Compatibility

| Requirement | Detail |
|---|---|
| OpenWrt | 25.12 recommended. 22.03 to 24.10 should work, not tested |
| LuCI | Required, Maison uses its router modules |
| Storage | About 300 KB. The SSH terminal adds 3 to 4 MB |

| Device | OpenWrt | Status |
|---|---|---|
| TP-Link Archer AX23 v1 | 25.12.7 | In daily use by the author. VLANs, guest networks and the most recent screens still need field confirmation |
| Netgear R8000 | 25.12.7 | Installs and runs. Wi-Fi with WPA2 only (Broadcom chip), the rest needs confirmation |

Tried it on another router? [Tell us](CONTRIBUTING.md), working or not.

## Safety

- **Automatic rollback.** If the page loses contact after a change, the router returns to the previous settings within 30 to 60 seconds.
- **Risky settings are refused**, such as locking yourself out or accepting everything from the internet.
- **Read-only account** that cannot see Wi-Fi or VPN secrets.
- **Plain HTTP by default**, like LuCI. Do not expose the console to the internet: use the VPN.

Details and how to report a problem: [SECURITY.md](SECURITY.md).

## Build from source

```sh
python3 build.py              # writes dist/
python3 tests/test_console.py # simulated router, real browser
```

Python 3 is enough. With [esbuild](https://esbuild.github.io/) in your path, the page is also minified.

## Credits

**Maison is created and maintained by Adnen Yakoubi, Kaya Lab** (3D printing and training), Québec, Canada.

Developed with the help of [Claude](https://claude.com), Anthropic's AI assistant.

YouTube [@Kaya_Lab_003](https://www.youtube.com/@Kaya_Lab_003) · Instagram [@kaya_lab003](https://www.instagram.com/kaya_lab003) · TikTok [@kaya.lab](https://www.tiktok.com/@kaya.lab)

Built on the work of the [OpenWrt](https://openwrt.org) and [LuCI](https://github.com/openwrt/luci) communities. Optional add-ons: [WireGuard](https://www.wireguard.com), [ttyd](https://github.com/tsl0922/ttyd) and OpenSSH. Maison is an independent project, neither affiliated with nor endorsed by them.

## Licence

[MIT](LICENSE) © 2026 Adnen Yakoubi (Kaya Lab)
