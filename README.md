# yi-hack-v5-updated

Local control for the **Yi Home 1080p** and the other Hi3518ev200 Yi cameras that upstream yi-hack-v5 supports, without the Yi cloud. This is a security-hardened fork of [alienatedsec/yi-hack-v5](https://github.com/alienatedsec/yi-hack-v5). It adds a new web interface, replaces the old bundled programs with current, patched versions, and fixes bugs in the camera scripts.

**Current release: [v1.6.0](https://github.com/Temporalwar/yi-hack-v5-updated/releases/latest)**. It is installed over the upstream 0.4.5 base on the SD card.

![Overview page](docs/images/overview.png)

![Overview, Camera and Recordings pages on a phone, dark theme](docs/images/phone.png)

Screenshots come from an emulated camera with a sample image.

---

## Features

* **Web interface** for phones and desktops: current image, Wi-Fi, SD card and memory levels, settings, recordings, pan and tilt, light and dark themes.
* **RTSP server** for an NVR, Home Assistant, Agent DVR or VLC.
* **ONVIF and WS-Discovery** for ONVIF NVRs and UniFi Protect.
* **MQTT** motion and sound events, with Home Assistant discovery.
* **SSH and FTP** access to the camera and its recordings (Dropbear, Pure-FTPd).
* **Cloud bypass**: the camera runs fully locally, with no Yi app or outside servers.

---

## Install

You need a FAT32 MicroSD card.

1. **Install the base.** Set up the card with the upstream **[yi-hack-v5 0.4.5 release](https://github.com/alienatedsec/yi-hack-v5/releases/tag/0.4.5)**, following the upstream instructions, and check that the camera starts with it. Older bases are not supported.
2. **Download** `yi-hack-v5-updated.tar.gz` from the **[latest release](https://github.com/Temporalwar/yi-hack-v5-updated/releases/latest)**.
3. **Extract it to the top of the card.** The archive holds one `yi-hack-v5` folder, which merges with the one already there. Your settings are not overwritten.
   ```bash
   tar -xzf yi-hack-v5-updated.tar.gz -C /path/to/sdcard/
   ```
   On Windows, 7-Zip can extract it. Choose the card's top folder as the destination and allow it to merge and replace files.
4. **Start the camera** with the card in. Leave it powered until it has fully started.
5. **Open the camera's IP address** in a browser. The Overview page shows the version.
6. **Set a username and password** under System. Set a root password there before you turn on SSH, FTP or Telnet: with no root password, the camera accepts a blank one.

A rolling build tagged `latest` is rebuilt on every push to `master`. Use it only if you want unreleased changes.

### Upgrading from an earlier version

* **From v1.5.1 or older, update the base first.** v1.6.0 needs the upstream 0.4.5 base: the fast snapshot mode and the Yi app update block use programs that only 0.4.5 has. Install 0.4.5 from the Maintenance page or by the upstream instructions, check that the camera starts, then extract this package over it. Your settings are kept.
* **Up to v1.4.0**, the archive unpacked one level too high and the camera ignored it. Delete the leftover `script`, `www`, `etc` and `output` folders from the top of the card.
* **If SSH was ever used**, delete `yi-hack-v5/etc/dropbear/dropbear_ecdsa_host_key` once. The camera makes a new key at startup, and your SSH client will warn once that the key changed. The old key may be exposed by CVE-2026-146431.
* **NVRs and Home Assistant:** `cgi-bin/snapshot.sh` answers **409 Conflict** when snapshots are turned off. Before, it sent an empty image with a success code.

### Going back

Copy the SD card to a computer before you install. To go back, copy that backup over the card.

> The upstream firmware buttons on the Maintenance page install the *original* yi-hack-v5 and replace the files in `yi-hack-v5/`. Extract this package over the card again afterwards.

---

## Web interface

The pages the camera serves are maintained in this repository under `web/` and replace the upstream ones.

![Wi-Fi page showing bands and a 5 GHz warning](docs/images/wifi.png)

* Works on phones, by keyboard and with screen readers.
* The Wi-Fi page shows each network's band (2.4 GHz or 5 GHz) and signal, and warns when a network has no 2.4 GHz. These cameras have 2.4 GHz radios.
* When there is no image, the page says why: camera switched off, snapshots turned off, or a restart still needed.
* The System page has the three settings that upstream 0.4.5 added: fast (hardware) snapshots, blocking firmware updates started from the Yi app, and muting the alarm siren.
* The Proxy page shows the servers that are saved. Before, the box was always empty.
* Network names are always shown as plain text. The upstream pages inserted them as HTML, so a nearby network's name could run code in the browser.
* Saving is turned off when the current settings could not be read, so a failed load can no longer overwrite them with blanks.
* Deleting a single clip works again, and every delete asks first.
* The upstream firmware buttons say that they replace this package.

`web/build.sh` joins and compresses the files; `package.sh` runs it. jQuery and the icons come from the 0.4.5 base install.

---

## Updated packages

All bundled binaries are cross-compiled for `arm-hisiv300-linux` (ARMv5te, uClibc). Versions are the **newest releases verified to build** for this toolchain (last checked December 2026).

| Package | Updated to | Why this version |
| :--- | :--- | :--- |
| **OpenSSL** | **3.5.10 (LTS)** | Replaces EOL 1.1.x. Moved from the 3.3.x branch (upstream support ended April 2026) to the 3.5 LTS branch, supported until April 2030. Includes the 3.5.7 fixes (CVE-2026-45447, a High-severity use-after-free in `PKCS7_verify()`; CVE-2026-34182, CVE-2026-34183, CVE-2026-42764), the 3.5.8 fixes (three Moderate), a High-severity fix in 3.5.9 (CVE-2026-84782), and the Low-severity fixes in 3.5.10. |
| **curl** | **8.24.0** | Replaces the base install's 7.86 development snapshot. 8.24.0 (9 December 2026) fixes a group of Low-severity CVEs present in 8.23.0. |
| **dropbear** | **2026.95** | Replaces 2018.76. 2026.95 (9 December 2026) fixes CVE-2026-146431: a timing leak in ECDSA signing that can expose the private host key, with only about 1,300 to 2,000 signatures needed on 32-bit devices for P-256 keys. Also includes CVE-2025-14282 and the later 2026.x fixes. |
| **jq** | **1.8.2** | Parses every settings save. Fixes the 2026 jq CVEs, including CVE-2026-54679 (buffer overrun on 32-bit systems, fixed only in 1.8.2). Built with its bundled regex library since v1.6.0, like the upstream 0.4.5 build. |
| **mosquitto** | **2.0.23** | Client library, `mosquitto_pub` and `mosquitto_sub`; replaces 1.5.8. Fixes CVE-2024-10525 (a malicious broker could corrupt client memory; affects 1.3.2 to 2.0.18, so the 1.6.15 used before was affected). Built without TLS, because nothing on the camera can turn it on. |
| **pure-ftpd** | **1.0.55** | Current stable release. |
| **libfuse3** | **3.16.2** | Not used by any program on the camera at present. The 2026 libfuse CVEs (CVE-2026-33150, CVE-2026-33179) affect only 3.18.0 and 3.18.1. |

> Versions and CVEs were last checked on 22 December 2026. Re-check them before each release. cJSON was removed: nothing on the camera used it, and its newest release (1.7.19) has unpatched CVEs.
>
> **Not covered by this package:** BusyBox 1.36.1 (shell and web server) and the stock Yi programs are in the camera's flash, not on the SD card. BusyBox has open CVEs, some without a fixed release. `fw_upgrade.sh` works around CVE-2026-157324. Keep the camera off the internet and set a username and password.

---

## What's fixed

### Synced with upstream 0.4.5 (v1.6.0)

The scripts, CGI files and default settings now track upstream `alienatedsec/yi-hack-v5` **0.4.5**, with this fork's fixes kept on top. From upstream:

* **Fast snapshots** — `SNAPSHOT=hw` takes a ready-made JPEG from the video chip (`hwsnap`) in under a second. `SNAPSHOT=yes` keeps the older software method.
* **Block Yi app updates** (`BLOCK_YI_OTA`) — a firmware update started from the Yi app can no longer overwrite the hack. Blocked attempts are logged in `upgrade_blocked.log` on the card.
* **Alarm siren mute** (`SPEAKER_AUDIO=no`).
* **DNS after an upgrade** — `default.script` is refreshed on the camera and `resolv.conf` is mirrored to `/etc`, so time sync by host name works.
* **RTSP watchdog** — also restarts the stream when the clock jumps shortly after startup (time sync).
* **Firmware updater** — logs to `fw_upgrade.log` on the card and gives up on a stalled download after 30 seconds.
* **Settings save** — one pass over the file, and keys missing from an older settings file are added.

Fixed here on top of upstream 0.4.5 (`set_configs.sh`, `get_configs.sh`, `system.sh`):

* **Proxy save damaged `proxychains.conf`.** Saving the Proxy page added `=` to the end of every line and put all servers on one line. Now the file is the template plus one server per line.
* **A second scheduled command was lost.** A two-line entry under Scheduled commands was split into a stray line in `system.conf`, and only the first line came back. It is now kept on one line and written to the crontab as separate lines. Entries saved by v1.5.1 and older are read correctly too.
* **A save could blank the settings file** if `jq` had no regex support, as in this fork's earlier builds. The save script no longer needs regex, and never rewrites the file when it got no settings.
* **Values with `=` or `\`** (an MQTT password, for example) were read back wrongly or broke the page. They now survive a round trip.
* **Snapshot answers** — `snapshot.sh` keeps this fork's distinct answers: 503 when the camera is switched off, 409 when snapshots are off or waiting for a restart. Upstream answers 503 for the first two and an empty image for the third.

### Package and build fixes in v1.5.1

Earlier builds of the programs below could not work on the camera. This went unnoticed because the archive layout kept them from being used.

* **All programs** needed `libatomic.so.1`, which the camera does not have, so none of them started.
* **dropbear** refused every login (`DROPBEAR_SVR_MULTIUSER 0` needs a special kernel) and looked for its keys in `/etc/dropbear` instead of on the SD card.
* **curl** hung on every request, because this uClibc ignores the `eventfd` flags.
* **Libraries** were packed as symlinks, which a FAT32 card cannot store.

### Script and CGI fixes

Shell and CGI bug fixes carried in this fork (see the [release notes](https://github.com/Temporalwar/yi-hack-v5-updated/releases) for each version):

* **Cron overwrite bugs** — several scripts used `>` (overwrite) instead of `>>` when writing crontab entries, so only the last entry survived. Fixed in `system.sh` and `mqtt_advertise/startup.sh`.
* **RTSP watchdog** — `wd_rtsp.sh` used the wrong port variable, so locked-stream recovery never triggered. Fixed.
* **ONVIF startup** — corrected boot ordering and binary placement so ONVIF and WS-Discovery start reliably on fresh installs; `onvif_simple_server` is detached with `setsid` to stop crash loops.
* **Web UI persistence** — `camera_settings.sh` now writes toggles (LED, IR, sensitivity, rotation, etc.) back to `camera.conf`, and adds missing handlers for motion and AI-human detection.
* **CGI guards** — fixed broken variable assignments (`DIR = "none"` → `DIR="none"`) in the event-deletion scripts.
* **MQTT Home Assistant** — fixed an undefined config variable, a wrong QOS key, and a `grep` anchoring bug that broke config matching.
* **`check_conf.sh`** — aligned the `ONVIF_WSDD` default to `no` to match `system.conf`.
* **Update checker** — `check_update.sh` now queries this repository's releases (it was checking the upstream project) and verifies TLS certificates instead of running `wget --no-check-certificate`.
* **CGI input validation** — record-directory names are checked against an allowlist, and the event-deletion scripts now also reject backticks, pipes, redirects, `&` and `/`. The missing `validateDT()` helper was added (timelapse settings were being rejected), and broken `if ! $(validateX ...)` calls were replaced with direct status checks. This also fixed snapshot-to-file and `record.sh` time validation, which silently never worked.
* **Build checks** — ShellCheck runs on every push and blocks the build if it finds problems.

* **MQTT links schedule** — `mqtt_advertise/startup.sh` scheduled `mqtt_adv_link.sh`, which does not exist. It now schedules `mqtt_adv_links.sh`.
* **Firmware updater** — `fw_upgrade.sh` ignores a proxy set by the visitor (CVE-2026-157324 in BusyBox httpd).

### From upstream 0.4.3

v1.4.0 first synced the scripts, CGI files and default configs with upstream **0.4.3**. Notable upstream fixes from that release:

* **Boot-time `/lib` symlinks** (`system.sh`) — `libpthread`, `librt` and `libdl` are linked into `/lib` on every boot, so `ipc_cmd` works from dropbear shells, cron and CGI. Without them every web-UI setting button silently did nothing.
* **RTSP watchdog** (`wd_rtsp.sh`) — reads process, socket and CPU state from `/proc` instead of `top`/`netstat`.
* **Crontab write** (`system.sh`) — user crontab and free-space entries are written in one pass so they no longer clobber each other.
* **MQTT** — `mqttv4` and its watchdog only run when `MQTT=yes`.
* **ONVIF** — stable, configurable ONVIF/WS-Discovery UID (`ONVIF_UID`).
* **Web UI backend** — camera settings persist to `camera.conf` (`camera_settings.sh`); firmware package upload and install (`fw_upgrade.sh`, `upload.sh`) with a baseline-version check.

> **These scripts expect the 0.4.5 base install.** Several of the fixes above call binaries that ship in the base package (`ipc_cmd`, `mqttv4`, `wsd_simple_server`, `rRTSPServer`, `hwsnap`). Install the upstream 0.4.5 baseline first (Deploy step 1), then extract this package over it.

### Default settings

Extracting the package never overwrites your settings. The default files are in `etc/templates/` for reference; the camera adds missing keys at startup.

`camera.conf` defaults have the detection keys present and enabled (`MOTION_DETECTION`, `AI_HUMAN_DETECTION`, `AI_VEHICLE_DETECTION`, `AI_ANIMAL_DETECTION`, `FACE_DETECTION`, `MOTION_TRACKING`, `CRUISE`).

---

## Build it yourself

Builds run automatically on every push via GitHub Actions. The published artifact is `yi-hack-v5-updated.tar.gz`. To build locally you need the `arm-hisiv300-linux` toolchain.

### Docker (recommended)

```bash
docker build -t yi-hack-builder .
docker run --rm -v "$PWD/output:/build/output" yi-hack-builder
```

The cross-compiled binaries land in `./output/`. Run `./package.sh` to pack them for the SD card. It fails if a program needs a library the camera does not have.

---

---

## UniFi Protect

ONVIF and WS-Discovery are functional. WS-Discovery uses multicast, which does not cross subnet boundaries — if the camera is on a different subnet, add it manually in UniFi Protect using its IP address, port `8080`, username `admin`.

---

## Problems and questions

Report problems on the [issues page](https://github.com/Temporalwar/yi-hack-v5-updated/issues). Include the camera model, the version shown on the Overview page, and what you did before the problem appeared.

---

## Credits

Based on the work of [alienatedsec/yi-hack-v5](https://github.com/alienatedsec/yi-hack-v5) and the wider yi-hack community: gaggi, TheCrypt0, ramundomario, roleo and alienatedsec. Licensed under the [GNU GPL v3](LICENSE), like the upstream project.
