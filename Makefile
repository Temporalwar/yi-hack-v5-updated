# ============================================================ #
# yi-hack-v5 updated package update build system
# (Optimized Lightweight Pure C Client Implementation)
# ============================================================ #

# ââ Toolchain âââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
TOOLCHAIN_DIR ?= /opt/hisi-linux/x86-arm/arm-hisiv300-linux
TC_BIN       := $(TOOLCHAIN_DIR)/bin
CROSS_PREFIX := arm-hisiv300-linux-uclibcgnueabi-
CROSS        := $(TC_BIN)/$(CROSS_PREFIX)
SYSROOT      := $(TOOLCHAIN_DIR)/target
export PATH  := $(TC_BIN):$(PATH)

CC      := $(CROSS)gcc
CXX     := $(CROSS)g++
AR      := $(CROSS)ar
RANLIB  := $(CROSS)ranlib
STRIP   := $(CROSS)strip
LD      := $(CROSS)ld
HOST_TRIPLE := arm-hisiv300-linux-uclibcgnueabi

# ââ Output layout âââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
BUILD_DIR   := $(CURDIR)/build
STAGING_DIR := $(CURDIR)/staging
OUT_DIR     := $(CURDIR)/output
STAGING_LIB  := $(STAGING_DIR)/lib
STAGING_BIN  := $(STAGING_DIR)/bin
STAGING_SBIN := $(STAGING_DIR)/sbin
STAGING_INC  := $(STAGING_DIR)/include

# ââ Compiler flags ââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
COMMON_CFLAGS := -Os -mcpu=arm926ej-s -march=armv5te -mfloat-abi=soft -msoft-float -fno-short-enums -ffunction-sections -fdata-sections --sysroot=$(SYSROOT)
# --as-needed: the camera has no libatomic.so.1. Nothing uses it, but without
# this flag every binary still lists it and refuses to start.
COMMON_LDFLAGS := -Wl,--gc-sections -Wl,--as-needed -L$(STAGING_LIB) -L$(SYSROOT)/armv5te_arm9_soft/lib --sysroot=$(SYSROOT) -latomic
PKG_CONFIG_PATH := $(STAGING_LIB)/pkgconfig

# ââ Package versions âââââââââââââââââââââââââââââââââââââââââââââââââââââââ
OPENSSL_VER  := 3.5.10
CURL_VER     := 8.24.0
DROPBEAR_VER := 2026.95
MOSQUITTO_VER := 2.0.23
PUREFTPD_VER := 1.0.55
LIBFUSE_VER  := 3.16.2
JQ_VER       := 1.8.2

# ââ Download URLs ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
OPENSSL_URL := https://github.com/openssl/openssl/releases/download/openssl-$(OPENSSL_VER)/openssl-$(OPENSSL_VER).tar.gz
CURL_URL := https://github.com/curl/curl/releases/download/curl-$(subst .,_,$(CURL_VER))/curl-$(CURL_VER).tar.gz
DROPBEAR_URL := https://matt.ucc.asn.au/dropbear/releases/dropbear-$(DROPBEAR_VER).tar.bz2
JQ_URL := https://github.com/jqlang/jq/releases/download/jq-$(JQ_VER)/jq-$(JQ_VER).tar.gz
MOSQUITTO_URL := https://github.com/eclipse-mosquitto/mosquitto/archive/refs/tags/v$(MOSQUITTO_VER).tar.gz
PUREFTPD_URL := https://download.pureftpd.org/pub/pure-ftpd/releases/pure-ftpd-$(PUREFTPD_VER).tar.gz
LIBFUSE_URL := https://github.com/libfuse/libfuse/releases/download/fuse-$(LIBFUSE_VER)/fuse-$(LIBFUSE_VER).tar.gz
DOWNLOAD_DIR := $(CURDIR)/downloads

# ââ Phony targets ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
.PHONY: all clean distclean dirs openssl curl dropbear jq mosquitto pureftpd libfuse strip-all package

all: dirs openssl curl dropbear jq mosquitto pureftpd libfuse strip-all package
	@echo ""
	@echo "========================================================"
	@echo " Build complete! Artifacts in: $(OUT_DIR)"
	@echo "========================================================"

dirs:
	@mkdir -p $(BUILD_DIR) $(STAGING_DIR) $(STAGING_LIB) $(STAGING_BIN) $(STAGING_SBIN) $(STAGING_INC) $(OUT_DIR) $(DOWNLOAD_DIR)

# ============================================================
# 1. OpenSSL
# ============================================================
OPENSSL_SRC := $(BUILD_DIR)/openssl-$(OPENSSL_VER)
openssl: $(STAGING_LIB)/libssl.so.3

$(STAGING_LIB)/libssl.so.3:
	@if [ ! -f $(DOWNLOAD_DIR)/openssl-$(OPENSSL_VER).tar.gz ]; then echo " DL openssl-$(OPENSSL_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(OPENSSL_URL); fi
	@if [ ! -d $(OPENSSL_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/openssl-$(OPENSSL_VER).tar.gz -C $(BUILD_DIR); fi
	@echo " CFG openssl-$(OPENSSL_VER)"
	cd $(OPENSSL_SRC) && PATH="$(TC_BIN):$$PATH" CFLAGS="$(COMMON_CFLAGS)" LDFLAGS="-Wl,--as-needed" ./Configure linux-armv4 --cross-compile-prefix="$(CROSS_PREFIX)" --prefix=$(STAGING_DIR) --openssldir=$(STAGING_DIR)/etc/ssl shared no-asm no-hw no-engine no-async no-tests no-docs -fPIC -D_GNU_SOURCE
	@echo " BUILD openssl-$(OPENSSL_VER)"
	$(MAKE) -C $(OPENSSL_SRC) -j$(shell nproc) PATH="$(TC_BIN):$$PATH"
	@echo " INSTALL openssl-$(OPENSSL_VER)"
	$(MAKE) -C $(OPENSSL_SRC) install_sw PATH="$(TC_BIN):$$PATH"
	@echo " OK openssl-$(OPENSSL_VER)"

# ============================================================
# 2. curl
# ============================================================
CURL_SRC := $(BUILD_DIR)/curl-$(CURL_VER)
curl: openssl $(STAGING_BIN)/curl

# eventfd is off: this uClibc ignores its flags, so EFD_NONBLOCK is lost and
# curl hangs forever on its first request.
$(STAGING_BIN)/curl:
	@if [ ! -f $(DOWNLOAD_DIR)/curl-$(CURL_VER).tar.gz ]; then echo " DL curl-$(CURL_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(CURL_URL); fi
	@if [ ! -d $(CURL_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/curl-$(CURL_VER).tar.gz -C $(BUILD_DIR); fi
	@echo " CFG curl-$(CURL_VER)"
	cd $(CURL_SRC) && ac_cv_header_sys_eventfd_h=no ac_cv_func_eventfd=no CC="$(CC)" AR="$(AR)" RANLIB="$(RANLIB)" CFLAGS="$(COMMON_CFLAGS) -I$(STAGING_INC)" LDFLAGS="$(COMMON_LDFLAGS)" PKG_CONFIG_PATH="$(PKG_CONFIG_PATH)" ./configure --host=$(HOST_TRIPLE) --prefix=$(STAGING_DIR) --with-openssl=$(STAGING_DIR) --disable-shared --enable-static --disable-ldap --disable-manual --disable-verbose --without-libpsl --without-libidn2 --without-brotli --without-zstd --disable-ftp --disable-file --disable-dict --disable-telnet --disable-tftp --disable-pop3 --disable-imap --disable-smtp --disable-gopher --disable-rtsp --disable-mqtt
	@echo " BUILD curl-$(CURL_VER)"
	$(MAKE) -C $(CURL_SRC) -j$(shell nproc)
	$(MAKE) -C $(CURL_SRC) install
	@echo " OK curl-$(CURL_VER)"

# ============================================================
# 3. Dropbear
# ============================================================
DROPBEAR_SRC := $(BUILD_DIR)/dropbear-$(DROPBEAR_VER)
dropbear: openssl $(STAGING_SBIN)/dropbear

# Keys and programs live on the SD card (same paths as upstream): the camera has no /etc/dropbear, and without
# a key the server closes every connection.
# Do not set DROPBEAR_SVR_MULTIUSER 0: it is for kernels built without
# CONFIG_MULTIUSER. On the camera (Linux 3.4.35) it refuses every login.
$(STAGING_SBIN)/dropbear:
	@if [ ! -f $(DOWNLOAD_DIR)/dropbear-$(DROPBEAR_VER).tar.bz2 ]; then echo " DL dropbear-$(DROPBEAR_VER).tar.bz2"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(DROPBEAR_URL); fi
	@if [ ! -d $(DROPBEAR_SRC) ]; then tar -xjf $(DOWNLOAD_DIR)/dropbear-$(DROPBEAR_VER).tar.bz2 -C $(BUILD_DIR); fi
	@if [ -f patches/dropbear-uclibc-compat.patch ]; then patch -N -p1 -d $(DROPBEAR_SRC) < patches/dropbear-uclibc-compat.patch || true; fi
	@echo " CFG dropbear-$(DROPBEAR_VER)"
	cd $(DROPBEAR_SRC) && CC="$(CC)" AR="$(AR)" RANLIB="$(RANLIB)" CFLAGS="$(COMMON_CFLAGS) -I$(STAGING_INC)" LDFLAGS="$(COMMON_LDFLAGS)" ./configure --host=$(HOST_TRIPLE) --prefix=$(STAGING_DIR) --sysconfdir=/tmp/sd/yi-hack-v5/etc --disable-zlib --disable-wtmp --disable-lastlog --enable-bundled-libtom
	@echo "#define DROPBEAR_SVR_DROP_PRIVS 0" > $(DROPBEAR_SRC)/localoptions.h
	@echo "#define DROPBEAR_SVR_LOCALSTREAMFWD 0" >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define RSA_PRIV_FILENAME "/tmp/sd/yi-hack-v5/etc/dropbear/dropbear_rsa_host_key"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define ECDSA_PRIV_FILENAME "/tmp/sd/yi-hack-v5/etc/dropbear/dropbear_ecdsa_host_key"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define ED25519_PRIV_FILENAME "/tmp/sd/yi-hack-v5/etc/dropbear/dropbear_ed25519_host_key"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define DEFAULT_PATH "/usr/bin:/usr/sbin:/bin:/sbin:/tmp/sd/yi-hack-v5/bin:/tmp/sd/yi-hack-v5/sbin:/tmp/sd/yi-hack-v5/usr/bin:/tmp/sd/yi-hack-v5/usr/sbin"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define DEFAULT_ROOT_PATH "/usr/bin:/usr/sbin:/bin:/sbin:/tmp/sd/yi-hack-v5/bin:/tmp/sd/yi-hack-v5/sbin:/tmp/sd/yi-hack-v5/usr/bin:/tmp/sd/yi-hack-v5/usr/sbin"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo '#define DROPBEAR_PATH_SSH_PROGRAM "/tmp/sd/yi-hack-v5/bin/dbclient"' >> $(DROPBEAR_SRC)/localoptions.h
	@echo " BUILD dropbear-$(DROPBEAR_VER)"
	$(MAKE) -C $(DROPBEAR_SRC) -j$(shell nproc) PROGRAMS="dropbear dbclient dropbearkey dropbearconvert scp"
	$(MAKE) -C $(DROPBEAR_SRC) install PROGRAMS="dropbear dbclient dropbearkey dropbearconvert scp"
	@echo " OK dropbear-$(DROPBEAR_VER)"

# ============================================================
# 4. jq (the base install has 1.6; it parses every settings save)
# ============================================================
JQ_SRC := $(BUILD_DIR)/jq-$(JQ_VER)
jq: $(STAGING_BIN)/jq

# With the bundled oniguruma: upstream scripts use jq's regex functions
# (gsub in set_configs.sh since 0.4.5), and upstream's own jq has them.
$(STAGING_BIN)/jq:
	@if [ ! -f $(DOWNLOAD_DIR)/jq-$(JQ_VER).tar.gz ]; then echo " DL jq-$(JQ_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(JQ_URL); fi
	@if [ ! -d $(JQ_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/jq-$(JQ_VER).tar.gz -C $(BUILD_DIR); fi
	@echo " CFG jq-$(JQ_VER)"
	cd $(JQ_SRC) && CC="$(CC)" AR="$(AR)" RANLIB="$(RANLIB)" CFLAGS="$(COMMON_CFLAGS)" LDFLAGS="$(COMMON_LDFLAGS)" ./configure --host=$(HOST_TRIPLE) --prefix=$(STAGING_DIR) --with-oniguruma=builtin --disable-docs --disable-maintainer-mode --disable-shared --enable-static
	@echo " BUILD jq-$(JQ_VER)"
	$(MAKE) -C $(JQ_SRC) -j$(shell nproc)
	$(MAKE) -C $(JQ_SRC) install
	@echo " OK jq-$(JQ_VER)"

# ============================================================
# 5. Mosquitto client library and mosquitto_pub/mosquitto_sub (2.0.x)
# ============================================================
# TLS is off: nothing on the camera can turn it on (the base clients and
# mqttv4 have no TLS options), and it would load OpenSSL into every MQTT
# process. Threading is on because mosquitto_pub needs it.
MOSQUITTO_SRC := $(BUILD_DIR)/mosquitto-$(MOSQUITTO_VER)
MOSQUITTO_BUILD_DIR := $(BUILD_DIR)/mosquitto-$(MOSQUITTO_VER)-build

mosquitto: $(STAGING_DIR)/usr/lib/libmosquitto.so.1

$(STAGING_DIR)/usr/lib/libmosquitto.so.1:
	@if [ ! -f $(DOWNLOAD_DIR)/v$(MOSQUITTO_VER).tar.gz ]; then echo " DL v$(MOSQUITTO_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(MOSQUITTO_URL); fi
	@if [ ! -d $(MOSQUITTO_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/v$(MOSQUITTO_VER).tar.gz -C $(BUILD_DIR); fi
	@cd $(MOSQUITTO_SRC) && { grep -q __UCLIBC__ lib/thread_mosq.c || patch -p1 < $(CURDIR)/patches/mosquitto-uclibc-compat.patch; }
	@echo "Configuring Mosquitto..."
	rm -rf $(MOSQUITTO_BUILD_DIR)
	mkdir -p $(MOSQUITTO_BUILD_DIR)
	cd $(MOSQUITTO_BUILD_DIR) && cmake \
		-DCMAKE_TOOLCHAIN_FILE=$(CURDIR)/toolchain/hisiv300.cmake \
		-DCMAKE_BUILD_TYPE=Release \
		-DCMAKE_INSTALL_PREFIX=$(STAGING_DIR)/usr \
		-DCMAKE_C_FLAGS="$(COMMON_CFLAGS)" \
		-DCMAKE_INTERPROCEDURAL_OPTIMIZATION=OFF \
		-DWITH_STATIC_LIBRARIES=OFF \
		-DWITH_PIC=ON \
		-DDOCUMENTATION=OFF \
		-DINC_MEMTRACK=OFF \
		-DWITH_THREADING=ON \
		-DWITH_BROKER=OFF \
		-DWITH_CLIENTS=ON \
		-DWITH_CJSON=OFF \
		-DWITH_APPS=OFF \
		-DWITH_PLUGINS=OFF \
		-DWITH_TLS=OFF \
		-DWITH_TLS_PSK=OFF \
		-DWITH_EC=OFF \
		$(MOSQUITTO_SRC)
	@echo "Building Mosquitto..."
	$(MAKE) -C $(MOSQUITTO_BUILD_DIR) -j$(shell nproc)
	@echo "Installing Mosquitto to Staging..."
	$(MAKE) -C $(MOSQUITTO_BUILD_DIR) install
	@echo "OK mosquitto-$(MOSQUITTO_VER)"

# ============================================================
# 6. Pure-FTPd
# ============================================================
PUREFTPD_SRC := $(BUILD_DIR)/pure-ftpd-$(PUREFTPD_VER)
pureftpd: openssl $(STAGING_SBIN)/pure-ftpd

$(STAGING_SBIN)/pure-ftpd:
	@if [ ! -f $(DOWNLOAD_DIR)/pure-ftpd-$(PUREFTPD_VER).tar.gz ]; then echo " DL pure-ftpd-$(PUREFTPD_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(PUREFTPD_URL); fi
	@if [ ! -d $(PUREFTPD_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/pure-ftpd-$(PUREFTPD_VER).tar.gz -C $(BUILD_DIR); fi
	@echo " CFG pure-ftpd-$(PUREFTPD_VER)"
	cd $(PUREFTPD_SRC) && CC="$(CC)" AR="$(AR)" RANLIB="$(RANLIB)" CFLAGS="$(COMMON_CFLAGS) -I$(STAGING_INC)" LDFLAGS="$(COMMON_LDFLAGS)" ./configure --host=$(HOST_TRIPLE) --prefix=$(STAGING_DIR) --sysconfdir=/tmp/sd/yi-hack-v5/etc --without-ldap --without-mysql --without-pgsql --without-pam --without-extauth --with-tls --with-openssl=$(STAGING_DIR) --without-bonjour --without-inetd --with-privsep --without-capabilities
	@echo " BUILD pure-ftpd-$(PUREFTPD_VER)"
	$(MAKE) -C $(PUREFTPD_SRC) -j$(shell nproc)
	$(MAKE) -C $(PUREFTPD_SRC) install
	@echo " OK pure-ftpd-$(PUREFTPD_VER)"

# ============================================================
# 7. libfuse3
# ============================================================
LIBFUSE_SRC := $(BUILD_DIR)/fuse-$(LIBFUSE_VER)
LIBFUSE_BUILD := $(BUILD_DIR)/fuse-$(LIBFUSE_VER)-build
libfuse: $(STAGING_LIB)/libfuse3.so.3

$(STAGING_LIB)/libfuse3.so.3:
	@if [ ! -f $(DOWNLOAD_DIR)/fuse-$(LIBFUSE_VER).tar.gz ]; then echo " DL fuse-$(LIBFUSE_VER).tar.gz"; wget -q --show-progress -P $(DOWNLOAD_DIR) $(LIBFUSE_URL); fi
	@if [ ! -d $(LIBFUSE_SRC) ]; then tar -xzf $(DOWNLOAD_DIR)/fuse-$(LIBFUSE_VER).tar.gz -C $(BUILD_DIR); fi
	@rm -rf $(LIBFUSE_BUILD)
	@mkdir -p $(LIBFUSE_BUILD)
	@echo " CFG libfuse-$(LIBFUSE_VER)"
	cd $(LIBFUSE_BUILD) && PKG_CONFIG_PATH="$(PKG_CONFIG_PATH)" meson setup $(LIBFUSE_SRC) --cross-file $(CURDIR)/toolchain/hisiv300-meson.txt --prefix=$(STAGING_DIR) --buildtype=minsize -Ddefault_library=shared -Dexamples=false -Dtests=false -Duseroot=false -Dutils=false
	@echo " BUILD libfuse-$(LIBFUSE_VER)"
	ninja -C $(LIBFUSE_BUILD)
	@echo " INSTALL libfuse-$(LIBFUSE_VER)"
	ninja -C $(LIBFUSE_BUILD) install
	@echo " OK libfuse-$(LIBFUSE_VER)"

# ============================================================
# Strip and package
# ============================================================
strip-all:
	@echo " STRIP binaries"
	@find $(STAGING_BIN) $(STAGING_SBIN) $(STAGING_DIR)/usr/sbin $(STAGING_DIR)/usr/bin -type f -exec $(STRIP) --strip-unneeded {} \; 2>/dev/null || true
	@find $(STAGING_LIB) $(STAGING_DIR)/usr/lib -name "*.so*" -type f -exec $(STRIP) --strip-unneeded {} \; 2>/dev/null || true

package:
	@echo " PKG firmware.tgz"
	@mkdir -p $(OUT_DIR)/bin $(OUT_DIR)/sbin $(OUT_DIR)/lib
	@cp -a $(STAGING_BIN)/. $(OUT_DIR)/bin/ 2>/dev/null || true
	@cp -a $(STAGING_SBIN)/. $(OUT_DIR)/sbin/ 2>/dev/null || true
	@cp -a $(STAGING_LIB)/. $(OUT_DIR)/lib/ 2>/dev/null || true
	@cp -a $(STAGING_DIR)/usr/bin/. $(OUT_DIR)/bin/ 2>/dev/null || true
	@cp -a $(STAGING_DIR)/usr/sbin/. $(OUT_DIR)/sbin/ 2>/dev/null || true
	@cp -a $(STAGING_DIR)/usr/lib/. $(OUT_DIR)/lib/ 2>/dev/null || true
	@cd $(OUT_DIR) && tar -czf $(CURDIR)/firmware.tgz .
	@echo " OUT firmware.tgz"

clean:
	rm -rf $(BUILD_DIR) $(STAGING_DIR) $(OUT_DIR)

distclean: clean
	rm -rf $(DOWNLOAD_DIR)
