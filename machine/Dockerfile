# OWASP Juice Shop on a small 32-bit Debian, built to run inside the v86 browser
# emulator (https://github.com/copy/v86). Everything here is 32-bit x86 because
# v86 emulates a 32-bit PC.
#
# Juice Shop publishes its releases for 64-bit computers. Its own files are the
# same on every computer, with two exceptions: the modules sqlite3 and
# libxmljs2 hold compiled code. Those two are compiled again here for 32-bit,
# from the sources that are inside the release. One word is added to one file
# of Juice Shop, build/package.json: "ia32" in its list of processors, because
# Juice Shop reads that list when it starts and stops on a processor that is
# not in it. And one number is changed in build/routes/metrics.js: the shop
# counts for its statistics page once a minute, not every five seconds.
# Nothing else of Juice Shop is changed.
#
# Node.js has no official 32-bit Linux build any more. The Node.js project
# still builds one in its "unofficial builds" service, up to the 20 series.
# The last Juice Shop series that runs on Node.js 20 is 19.

# The 32-bit kernel of Debian 12.
FROM --platform=linux/386 debian:bookworm-slim AS kernel
RUN apt-get update \
 && mkdir /debs && cd /debs \
 && apt-get download "$(apt-cache depends linux-image-686 | awk '/Depends: linux-image-[0-9]/{print $2; exit}')" \
 && ls -l /debs

# Node.js and Juice Shop, with the two compiled modules built for 32-bit.
FROM --platform=linux/386 debian:bookworm-slim AS app
ARG NODE_VERSION=20.20.2
ARG NODE_SHA256=6cc5fc8b4b71b02b8a3bae4ab55f40fb805f46627e53030c8b2cf2eb468f3e07
ARG JUICE_VERSION=19.2.1
ARG JUICE_SHA256=5ebba552a8e003ba28f312b6c496551fb3e424b63eb125fec4f4495e82a20930
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      ca-certificates curl xz-utils python3 make g++ libc6-dev \
 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --retry 5 -o /tmp/node.tar.xz "https://unofficial-builds.nodejs.org/download/release/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x86.tar.xz" \
 && echo "${NODE_SHA256}  /tmp/node.tar.xz" | sha256sum -c - \
 && mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 \
 && rm /tmp/node.tar.xz \
 && /opt/node/bin/node -p "process.version + ' ' + process.arch"
RUN curl -fsSL --retry 5 -o /tmp/juice.tgz "https://github.com/juice-shop/juice-shop/releases/download/v${JUICE_VERSION}/juice-shop-${JUICE_VERSION}_node20_linux_x64.tgz" \
 && echo "${JUICE_SHA256}  /tmp/juice.tgz" | sha256sum -c - \
 && mkdir -p /opt/juice-shop && tar -xzf /tmp/juice.tgz -C /opt/juice-shop --strip-components=1 \
 && rm /tmp/juice.tgz
# The two compiled modules, from their own sources, for this processor.
RUN cd /opt/juice-shop \
 && export PATH=/opt/node/bin:$PATH npm_config_nodedir=/opt/node npm_config_build_from_source=true npm_config_update_notifier=false \
 && find node_modules -name '*.node' -not -path '*/obj.target/*' | sort \
 && npm rebuild sqlite3 libxmljs2 --build-from-source --foreground-scripts 2>&1 | tail -n 15 \
 && for f in node_modules/sqlite3/build/Release/node_sqlite3.node node_modules/libxmljs2/build/Release/xmljs.node; do \
      head -c 20 "$f" | od -An -tx1 | tr -d ' \n' | grep -q '^7f454c4601' || { echo "$f is not a 32-bit module"; exit 1; }; done \
 && node -e "require('sqlite3'); require('libxmljs2'); console.log('sqlite3 and libxmljs2 load on', process.arch)" \
 && find node_modules/sqlite3 node_modules/libxmljs2 -depth \( -name obj.target -o -name .deps -o -name '*.o' -o -name '*.a' \) -exec rm -rf {} + \
 && rm -rf /root/.npm /root/.cache /root/.node-gyp
# Juice Shop starts only on the processors that its build/package.json lists.
RUN /opt/node/bin/node -e "const fs = require('fs'), f = '/opt/juice-shop/build/package.json', p = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(p.cpu)) throw new Error('package.json has no list of processors'); if (!p.cpu.includes('ia32')) { p.cpu.push('ia32'); fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\\n'); } console.log('processors that Juice Shop accepts:', p.cpu.join(', '));"
# Juice Shop counts its users, orders and solved challenges for its statistics page (/metrics) every
# 5 seconds. On the emulated processor those counts kept a third of the processor busy all day, with
# nobody in the shop. Here it counts once a minute. One number in one file, build/routes/metrics.js.
RUN f=/opt/juice-shop/build/routes/metrics.js \
 && test "$(grep -c '}, 5000);' "$f")" = 1 \
 && sed -i 's/}, 5000);/}, 60000);/' "$f" \
 && grep -n '}, 60000);' "$f"
# Three more changes for the emulated processor. machine/patches/lab-speed.js makes them and explains
# them: the database checks for challenges run where their answer can be new instead of at every request,
# the list of languages is kept until a translation file changes, and the configuration is written once.
COPY patches/lab-speed.js /tmp/lab-speed.js
RUN /opt/node/bin/node /tmp/lab-speed.js /opt/juice-shop
# The shop must start and answer on this processor before it goes into the machine.
RUN useradd --system --home-dir /opt/juice-shop juice && chown -R juice /opt/juice-shop \
 && cd /opt/juice-shop \
 && (su juice -s /bin/sh -c 'PORT=39017 LAB_CHECKS_LOG=1 /opt/node/bin/node build/app > /tmp/first.log 2>&1 &') \
 && ok=0 && for i in $(seq 1 90); do sleep 2; if curl -fs -o /tmp/version.json http://127.0.0.1:39017/rest/admin/application-version; then ok=1; break; fi; done \
 && { [ "$ok" = 1 ] || { tail -n 30 /tmp/first.log; exit 1; }; } \
 && cat /tmp/version.json && echo \
 && curl -fs http://127.0.0.1:39017/ | grep -q '<app-root>' \
 && curl -fs 'http://127.0.0.1:39017/rest/products/search?q=' | head -c 200 && echo \
 && curl -fs -o /tmp/l1.json http://127.0.0.1:39017/rest/languages && curl -fs -o /tmp/l2.json http://127.0.0.1:39017/rest/languages \
 && cmp /tmp/l1.json /tmp/l2.json && grep -q '"key":"de_DE"' /tmp/l1.json \
 && curl -fs http://127.0.0.1:39017/rest/admin/application-configuration | grep -q '"config":{' \
 && for i in 1 2 3 4 5 6 7 8 9 10; do curl -fs -o /dev/null http://127.0.0.1:39017/rest/admin/application-version; done \
 && quiet=$(grep -c 'lab: database checks' /tmp/first.log) \
 && test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{"email":"nobody@lab.invalid","password":"made-up"}' http://127.0.0.1:39017/rest/user/login)" = 401 \
 && for i in 1 2 3; do curl -fs -o /dev/null http://127.0.0.1:39017/rest/admin/application-version; done \
 && after=$(grep -c 'lab: database checks' /tmp/first.log) \
 && echo "database checks: $quiet in the first 15 reading requests, $after after one writing request and 3 more" \
 && test "$quiet" -ge 1 && test "$quiet" -le 3 && test "$after" -ge "$((quiet + 2))" && test "$after" -le "$((quiet + 3))" \
 && (pkill -f '[n]ode build/app' || true) && sleep 2 \
 && rm -rf /opt/juice-shop/logs/* /tmp/first.log /tmp/version.json /tmp/l1.json /tmp/l2.json /tmp/lab-speed.js \
 && du -sh /opt/node /opt/juice-shop

FROM --platform=linux/386 debian:bookworm-slim AS vm
ARG DEBIAN_FRONTEND=noninteractive
ARG LAB_TZ=America/New_York

# Leave out documentation and translations.
RUN printf '%s\n' \
      'path-exclude=/usr/share/doc/*' \
      'path-include=/usr/share/doc/*/copyright' \
      'path-exclude=/usr/share/man/*' \
      'path-exclude=/usr/share/locale/*' \
      'path-include=/usr/share/locale/en*' \
      'path-exclude=/usr/share/info/*' \
      > /etc/dpkg/dpkg.cfg.d/lab-slim

# Base system: init, device manager, the pieces the kernel package needs, and
# a few tools for looking around.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      systemd-sysv udev dbus kmod initramfs-tools linux-base zstd \
      adduser tzdata ca-certificates sudo \
      iproute2 iputils-ping procps less nano curl netcat-openbsd \
 && ln -snf "/usr/share/zoneinfo/${LAB_TZ}" /etc/localtime \
 && echo "${LAB_TZ}" > /etc/timezone \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/* /var/cache/apt/*.bin /var/log/apt /var/log/dpkg.log

# The kernel, and an initramfs that can mount the root file system over 9p.
# v86 serves the root file system to the guest through a virtio 9p device and
# fetches each file over HTTP the first time the guest reads it.
COPY --from=kernel /debs /tmp/debs
COPY rootfs/usr/local/sbin/lab-prune-modules /usr/local/sbin/lab-prune-modules
RUN chmod +x /usr/local/sbin/lab-prune-modules \
 && printf '%s\n' virtio virtio_ring virtio_pci 9pnet 9pnet_virtio 9p virtio_console \
      >> /etc/initramfs-tools/modules \
 && printf '%s\n' \
      '#!/bin/sh' \
      'case $1 in prereqs) exit 0;; esac' \
      '. /scripts/functions' \
      'if [ "${ROOT}" = "host9p" ]; then' \
      '    mkdir -p ${rootmnt}' \
      '    mount -n -t 9p -o trans=virtio,version=9p2000.L,cache=loose,rw host9p ${rootmnt}' \
      'else' \
      '    . /scripts/local' \
      'fi' \
      > /etc/initramfs-tools/scripts/boot-9p \
 && chmod +x /etc/initramfs-tools/scripts/boot-9p \
 && echo 'BOOT=boot-9p' >> /etc/initramfs-tools/initramfs.conf \
 && sed -i 's/^MODULES=.*/MODULES=list/' /etc/initramfs-tools/initramfs.conf \
 && dpkg -i /tmp/debs/*.deb \
 && rm -rf /tmp/debs \
 && lab-prune-modules \
 && update-initramfs -u \
 && ls -l /boot /vmlinuz /initrd.img

# Node.js and Juice Shop from the stage above.
COPY --from=app /opt/node/bin/node /opt/node/bin/node
COPY --from=app /opt/node/LICENSE /opt/node/LICENSE
COPY --from=app /opt/juice-shop /opt/juice-shop

# The user that runs the shop, and the user of the terminal in the page.
RUN useradd --system --home-dir /opt/juice-shop --shell /usr/sbin/nologin juice \
 && chown -R juice:juice /opt/juice-shop \
 && useradd --create-home --shell /bin/bash --groups sudo lab \
 && echo "lab:lab" | chpasswd \
 && passwd -d root \
 && echo "lab ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/lab \
 && chmod 0440 /etc/sudoers.d/lab \
 && touch /home/lab/.hushlogin /root/.hushlogin \
 && chown lab:lab /home/lab/.hushlogin

# Files that make it a lab machine: consoles, banner, the service of the shop.
COPY rootfs/ /
RUN chmod +x /usr/local/bin/* /usr/local/sbin/* \
 && printf '127.0.0.1 localhost juice-shop\n::1 localhost ip6-localhost ip6-loopback\n' > /etc/hosts.lab \
 && touch /var/log/juice-shop.log && chown juice:juice /var/log/juice-shop.log && chmod 644 /var/log/juice-shop.log \
 && systemctl enable lab-setup.service juice-shop.service serial-getty@hvc0.service serial-getty@ttyS0.service \
 && systemctl mask apt-daily.timer apt-daily-upgrade.timer e2scrub_all.timer \
      fstrim.timer dpkg-db-backup.timer logrotate.timer systemd-tmpfiles-clean.timer \
      systemd-random-seed.service systemd-update-utmp.service systemd-rfkill.socket \
      getty@tty1.service console-getty.service
