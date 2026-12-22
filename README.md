# yi-hack-v5-updated

A security-hardened fork of [alienatedsec/yi-hack-v5](https://github.com/alienatedsec/yi-hack-v5) for the *Yi Home 1080p* camera (Hi3518ev200 chipset). This fork focuses on two things: fixing shell-level bugs in the original firmware scripts, and replacing end-of-life or outdated bundled binaries with newer, patched versions that still cross-compile cleanly for the camera's ARMv5te / uClibc target.

Releases are built automatically via GitHub Actions and published as ready-to-deploy tarballs.

---

## Key Features

* **RTSP Server** — stream video locally to an NVR, Home Assistant, Agent DVR, or VLC.
* **SSH Server** — root command-line access to the camera's Linux OS (Dropbear).
* **Web Interface** — manage settings, view the stream and logs from a browser.
* **FTP Server** — access and download recordings from the MicroSD card.
* **Cloud Bypass** — run the camera fully locally, no official app or external servers.
* **ONVIF / WS-Discovery** — integrate with ONVIF-compatible NVRs and UniFi Protect.

---

## Download

**[→ Latest Releases](https://github.com/Temporalwar/yi-hack-v5-updated/releases)**

Download **`yi-hack-v5-updated.tar.gz`** from the **Assets** section of the newest versioned release (for example **v1.4.0**). A rolling build tagged `latest` is also rebuilt and republished on every push to `master`; use it only if you want unreleased changes.

> **Requires the upstream 0.4.3 base install on the SD card.** See [Deploy to Camera](#deploy-to-camera).

---

## Updated Packages

All bundled binaries are cross-compiled for `arm-hisiv300-linux` (ARMv5te, uClibc). Versions are the **newest releases verified to build** for this toolchain (last checked December 2026).

| Package | Updated to | Why this version |
| :--- | :--- | :--- |
| **OpenSSL** | **3.5.10 (LTS)** | Replaces EOL 1.1.x. Moved from the 3.3.x branch (upstream support ended April 2026) to the 3.5 LTS branch, supported until April 2030. Includes the 3.5.7 fixes (CVE-2026-45447, a High-severity use-after-free in `PKCS7_verify()`; CVE-2026-34182, CVE-2026-34183, CVE-2026-42764), the 3.5.8 fixes (three Moderate), a High-severity fix in 3.5.9 (CVE-2026-84782), and the Low-severity fixes in 3.5.10. |
| **curl** | **8.24.0** | Replaces the base install's 7.86 development snapshot. 8.24.0 (9 December 2026) fixes a group of Low-severity CVEs present in 8.23.0. |
| **dropbear** | **2026.95** | Replaces 2018.76. 2026.95 (9 December 2026) fixes CVE-2026-146431: a timing leak in ECDSA signing that can expose the private host key, with only about 1,300 to 2,000 signatures needed on 32-bit devices for P-256 keys. Also includes CVE-2025-14282 and the later 2026.x fixes. |
| **jq** | **1.8.2** | Replaces 1.6, which parses every settings save. Fixes the 2026 jq CVEs, including CVE-2026-54679 (buffer overrun on 32-bit systems, fixed only in 1.8.2). |
| **mosquitto** | **2.0.23** | Client library, `mosquitto_pub` and `mosquitto_sub`; replaces 1.5.8. Fixes CVE-2024-10525 (a malicious broker could corrupt client memory; affects 1.3.2 to 2.0.18, so the 1.6.15 used before was affected). Built without TLS, because nothing on the camera can turn it on. |
| **pure-ftpd** | **1.0.55** | Current stable release. |
| **libfuse3** | **3.16.2** | Not used by any program on the camera at present. The 2026 libfuse CVEs (CVE-2026-33150, CVE-2026-33179) affect only 3.18.0 and 3.18.1. |

> Versions and CVEs were last checked on 22 December 2026. Re-check them before each release. cJSON was removed: nothing on the camera used it, and its newest release (1.7.19) has unpatched CVEs.
>
> **Not covered by this package:** BusyBox 1.36.1 (shell and web server) and the stock Yi programs are in the camera's flash, not on the SD card. BusyBox has open CVEs, some without a fixed release. `fw_upgrade.sh` works around CVE-2026-157324. Keep the camera off the internet and set a username and password.

---
## What's Fixed

Shell and CGI bug fixes carried in this fork (see the [release notes](https://github.com/Temporalwar/yi-hack-v5-updated/releases) for the full changelog):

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

### Behaviour change for NVRs and Home Assistant

`cgi-bin/snapshot.sh` answers **409 Conflict** when snapshots are turned off. Before, it sent an empty image with a success code. Apps that poll it will now show an error.

### Build fixes in v1.5.1

Earlier builds of the programs below could not work on the camera. This went unnoticed because the archive layout kept them from being used.

* **All programs** needed `libatomic.so.1`, which the camera does not have, so none of them started.
* **dropbear** refused every login (`DROPBEAR_SVR_MULTIUSER 0` needs a special kernel) and looked for its keys in `/etc/dropbear` instead of on the SD card.
* **curl** hung on every request, because this uClibc ignores the `eventfd` flags.
* **Libraries** were packed as symlinks, which a FAT32 card cannot store.

### Synced with upstream 0.4.3

As of v1.4.0 the scripts, CGI files and default configs track upstream `alienatedsec/yi-hack-v5` **0.4.3**, with this fork's hardening re-applied on top. Notable upstream fixes now included:

* **Boot-time `/lib` symlinks** (`system.sh`) — `libpthread`, `librt` and `libdl` are linked into `/lib` on every boot, so `ipc_cmd` works from dropbear shells, cron and CGI. Without them every web-UI setting button silently did nothing.
* **RTSP watchdog** (`wd_rtsp.sh`) — reads process, socket and CPU state from `/proc` instead of `top`/`netstat`.
* **Crontab write** (`system.sh`) — user crontab and free-space entries are written in one pass so they no longer clobber each other.
* **MQTT** — `mqttv4` and its watchdog only run when `MQTT=yes`.
* **ONVIF** — stable, configurable ONVIF/WS-Discovery UID (`ONVIF_UID`).
* **Web UI backend** — camera settings persist to `camera.conf` (`camera_settings.sh`); firmware package upload and install (`fw_upgrade.sh`, `upload.sh`) with a baseline-version check.

> **These scripts expect the 0.4.3 base install.** Several of the fixes above call binaries that ship in the base package (`ipc_cmd`, `mqttv4`, `wsd_simple_server`, `rRTSPServer`). Install the upstream 0.4.3 baseline first (Deploy step 1), then extract this package over it.

### Web interface

The pages the camera serves are maintained in this repository under `web/` and replace the upstream ones:

* Works on phones, by keyboard and with screen readers. Light and dark themes.
* The overview shows a current image, Wi-Fi, SD card and memory levels, and stream links to copy.
* The Wi-Fi page shows each network's band (2.4 GHz or 5 GHz) and signal, and warns when a network has no 2.4 GHz. These cameras have 2.4 GHz radios.
* Network names are always shown as plain text. The upstream pages inserted them as HTML, so a nearby network's name could run code in the browser.
* Saving is turned off when the current settings could not be read, so a failed load can no longer overwrite them with blanks.
* Deleting a single clip works again (`eventsfiledel.sh` refused the `/` in every file path), and every delete asks first.
* When there is no image, the page says why: camera switched off, snapshots turned off, or a restart still needed.
* The upstream firmware buttons say that they replace this package.

`web/build.sh` joins and compresses the files; `package.sh` runs it. jQuery and the icons come from the 0.4.3 base install.

### Default config templates

Extracting the package never overwrites your settings. The default files are in `etc/templates/` for reference; the camera adds missing keys at boot.

`camera.conf` ships with the AI/detection keys present and enabled (`MOTION_DETECTION`, `AI_HUMAN_DETECTION`, `AI_VEHICLE_DETECTION`, `AI_ANIMAL_DETECTION`, `FACE_DETECTION`, `MOTION_TRACKING`, `CRUISE`).

---

## Deploy to Camera

1. Set up your MicroSD card (FAT32) with the base `yi-hack-v5` files from the upstream **[0.4.3 baseline release](https://github.com/alienatedsec/yi-hack-v5/releases/tag/0.4.3)**, following the upstream installation instructions. Older base installs are not supported by v1.4.0 and later.
2. Download **`yi-hack-v5-updated.tar.gz`** from the [Latest Releases](https://github.com/Temporalwar/yi-hack-v5-updated/releases).
3. Extract it over your existing `yi-hack-v5` SD-card folder:
   ```bash
   tar -xzf yi-hack-v5-updated.tar.gz -C /path/to/sdcard/
   ```
   The archive contains a single `yi-hack-v5` folder that merges with the one on the card. Up to v1.4.0 the files were packed one level too high, so the camera ignored them. If you installed one of those, delete the leftover `script`, `www`, `etc` and `output` folders from the top of the card.

   If SSH was in use before v1.5.1, also delete `yi-hack-v5/etc/dropbear/dropbear_ecdsa_host_key`. The camera makes a new key at boot, and your SSH client will warn once that the key changed.
4. Insert the card and power on the camera. Do not remove power until it fully reboots.

> **Note:** installing a firmware package from the web UI's Service/Update page flashes the *upstream* baseline and replaces the files in `yi-hack-v5/`. Re-extract this package over the card afterwards to restore the hardened scripts and binaries.
5. (Recommended) Harden permissions on your config files after first boot:
   ```bash
   chmod 600 /tmp/sd/yi-hack-v5/etc/system.conf
   chmod 600 /tmp/sd/yi-hack-v5/etc/camera.conf
   ```

---

## Build It Yourself

Builds run automatically on every push via GitHub Actions. The published artifact is `yi-hack-v5-updated.tar.gz`. To build locally you need the `arm-hisiv300-linux` toolchain.

### Docker (recommended)

```bash
docker build -t yi-hack-builder .
docker run --rm -v "$PWD/output:/build/output" yi-hack-builder
```

The cross-compiled binaries land in `./output/`. Run `./package.sh` to pack them for the SD card. It fails if a program needs a library the camera does not have.

---

## UniFi Protect Integration

ONVIF and WS-Discovery are functional. WS-Discovery uses multicast, which does not cross subnet boundaries — if the camera is on a different subnet, add it manually in UniFi Protect using its IP address, port `8080`, username `admin`.

---

## Credits

Based on the work of [alienatedsec/yi-hack-v5](https://github.com/alienatedsec/yi-hack-v5) and the wider yi-hack community.
