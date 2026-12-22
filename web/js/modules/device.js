// Restart, backup, reset and firmware pages.
(function ($, ui) {
    function reboot() {
        if (!confirm('Restart the camera now?')) return;
        var $b = $('#button-reboot').prop('disabled', true);
        var say = function (t) { ui.status('#reboot-status', t); };
        say('Restarting...');
        // The connection often drops before the reply arrives, so both outcomes mean "wait".
        $.ajax({ url: 'cgi-bin/reboot.sh', dataType: 'json', timeout: 15000 }).always(function (r, state) {
            if (state === 'error' && r && r.status >= 400) {
                $b.prop('disabled', false);
                return ui.status('#reboot-status', 'The camera refused to restart. Try again.', true);
            }
            ui.waitForBoot(say);
        });
    }

    APP.reboot = { init: function () { $('#button-reboot').on('click', reboot); } };

    APP.maintenance = { init: function () {
        var sd = true, uploaded = false;
        $('#button-reboot').on('click', reboot);

        $('#button-save').on('click', function () {
            var $b = $(this).prop('disabled', true), xhr = new XMLHttpRequest();
            function done(text, bad) { $b.prop('disabled', false); ui.status('#save-result', text, bad); }
            xhr.open('GET', 'cgi-bin/save.sh');
            xhr.responseType = 'blob';
            xhr.onload = function () {
                if (xhr.status !== 200) return done('Could not create the backup. Try again.', true);
                var url = URL.createObjectURL(xhr.response), a = document.createElement('a');
                a.href = url;
                a.download = 'config.tar.bz2';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                done('Saved as config.tar.bz2.');
            };
            xhr.onerror = function () { done('Could not create the backup. Try again.', true); };
            xhr.send();
        });

        $('#button-load').on('click', function () {
            var files = document.getElementById('button-file').files;
            if (!files.length) return ui.status('#text-load', 'Choose a config.tar.bz2 file first.', true);
            if (!confirm('Replace the current settings with ' + files[0].name + '?')) return;
            var $b = $(this).prop('disabled', true), form = new FormData(), xhr = new XMLHttpRequest();
            form.append('files[]', files[0], files[0].name);
            ui.status('#text-load', 'Restoring...');
            xhr.open('POST', 'cgi-bin/load.sh');
            xhr.onload = function () { $b.prop('disabled', false); ui.status('#text-load', xhr.responseText || 'The camera gave no reply.', xhr.status !== 200); };
            xhr.onerror = function () { $b.prop('disabled', false); ui.status('#text-load', 'Upload failed. Try again.', true); };
            xhr.send(form);
        });

        $('#button-reset').on('click', function () {
            if (!confirm('Reset all settings to the defaults? Download a backup first if you may need them again.')) return;
            var $b = $(this).prop('disabled', true);
            $.ajax({ url: 'cgi-bin/reset.sh', dataType: 'json' }).done(function () { ui.status('#reset-status', 'Settings reset. Restart the camera to finish.'); })
                .fail(function () { ui.status('#reset-status', 'Reset failed. Try again.', true); }).always(function () { $b.prop('disabled', false); });
        });

        // Upstream firmware. fw_upgrade.sh checks GitHub in the background and
        // answers "checking" until the result is in.
        var tries = 0;
        function info() {
            $.ajax({ url: 'cgi-bin/fw_upgrade.sh?get=info', dataType: 'json' }).done(function (d) {
                if (d.checking && ++tries < 24) return setTimeout(info, 5000);
                $('#fw-status').text(d.latest_fw ? 'Available: ' + d.latest_fw : 'Could not reach GitHub.');
                $('#prefw-status').text(d.prerelease_fw ? 'Available: ' + d.prerelease_fw : 'None available.');
                $('#button-upgrade').prop('disabled', !d.latest_fw || d.latest_fw === d.fw_version);
                $('#button-preupgrade').prop('disabled', !d.prerelease_fw || d.prerelease_fw === d.fw_version);
            }).fail(function () { $('#fw-status, #prefw-status').text('Could not check for versions.'); });
        }
        function upgrade(kind, statusId) {
            if (!confirm('Install the original upstream firmware? It replaces this site and the hardened scripts. The camera restarts by itself.')) return;
            $('#button-upgrade, #button-preupgrade').prop('disabled', true);
            var say = function (t) { ui.status(statusId, t); };
            say('Downloading. This can take several minutes. Keep the camera powered.');
            $.ajax({ url: 'cgi-bin/fw_upgrade.sh?get=' + kind, dataType: 'text' }).done(function (text) {
                say(text);
                if (/download completed/i.test(text)) ui.waitForBoot(say); else $('#button-upgrade, #button-preupgrade').prop('disabled', false);
            }).fail(function () { say('No reply from the camera. It may already be installing, so wait a few minutes before trying again.'); });
        }
        $('#button-upgrade').on('click', function () { upgrade('upgrade', '#fw-status'); });
        $('#button-preupgrade').on('click', function () { upgrade('preupgrade', '#prefw-status'); });

        $('#button-fwpkg-upload').on('click', function () {
            var file = document.getElementById('file-fwpkg').files[0], $b = $(this), say = function (t, bad) { ui.status('#fwpkg-status', t, bad); };
            if (!sd) return say('Insert an SD card first.', true);
            if (!file || !/\.tgz$/i.test(file.name)) return say('Choose a .tgz package first.', true);
            uploaded = false;
            $('#button-fwpkg-install').prop('disabled', true);
            $b.prop('disabled', true);
            upload(file, 'fw_upload.tgz', function (p) { say('Uploading: ' + p + '%'); }).done(function () {
                uploaded = true;
                $('#button-fwpkg-install').prop('disabled', false);
                say('Uploaded. Ready to install.');
            }).fail(function (m) { say(m, true); }).always(function () { $b.prop('disabled', false); });
        });
        $('#button-fwpkg-install').on('click', function () {
            if (!uploaded || !confirm('Install the uploaded package? It replaces this site and the hardened scripts, and the camera restarts.')) return;
            $(this).prop('disabled', true);
            var say = function (t) { ui.status('#fwpkg-status', t); };
            say('Installing. Keep the camera powered.');
            $.ajax({ url: 'cgi-bin/fw_upgrade.sh?get=tgz', dataType: 'text', timeout: 30000 }).done(say)
                .fail(function () { say('Install started. The camera restarts shortly.'); });
        });

        $.ajax({ url: 'cgi-bin/update_backend.sh', dataType: 'json' }).done(function (d) {
            sd = d.IS_SD_PRESENT !== 'NO';
            $('#fork-version').text(d.LOCAL_VERSION || 'unknown');
            $('#fork-update').text(d.NEEDS_UPDATE === 'yes' ? 'Version ' + d.REMOTE_VERSION + ' is available.' : d.NEEDS_UPDATE === 'no' ? 'This is the newest version.' : '');
        }).always(info);
    } };

    // Uploads one file and reports progress. Rejects with a message to show.
    function upload(file, name, progress) {
        var form = new FormData();
        form.append('file', file);
        return $.ajax({
            url: 'cgi-bin/upload.sh?file=' + encodeURIComponent(name), type: 'POST', data: form, contentType: false, processData: false,
            xhr: function () {
                var x = new XMLHttpRequest();
                x.upload.addEventListener('progress', function (e) { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 100)); });
                return x;
            }
        }).then(function (r) {
            return r && String(r.error) === 'true' ? $.Deferred().reject((r.message || 'Upload failed.') + ' Try again.') : r;
        }, function (x) {
            return $.Deferred().reject(x.status ? 'Upload failed (HTTP ' + x.status + '). Try again.' : 'The connection dropped before the upload finished. Try again.');
        });
    }

    APP.update = { init: function () {
        var sd = true;
        $.ajax({ url: 'cgi-bin/update_backend.sh', dataType: 'json' }).done(function (d) {
            sd = d.IS_SD_PRESENT !== 'NO';
            if (!sd) ui.status('#upload-status', 'Insert an SD card first.', true);
        });
        $('#button-upload').on('click', function () {
            var home = document.getElementById('file-home').files[0], root = document.getElementById('file-rootfs').files[0], $b = $(this);
            var say = function (t, bad) { ui.status('#upload-status', t, bad); };
            if (!sd) return say('Insert an SD card first.', true);
            if (!home || !root) return say('Choose both files.', true);
            if (home.name.indexOf('home') !== 0) return say('The home file name must start with home.', true);
            if (root.name.indexOf('rootfs') !== 0) return say('The rootfs file name must start with rootfs.', true);
            $b.prop('disabled', true);
            upload(home, home.name, function (p) { say('Uploading home: ' + p + '%'); }).then(function () {
                return upload(root, root.name, function (p) { say('Uploading rootfs: ' + p + '%'); });
            }).done(function () { say('Both files uploaded. Restart the camera to install them, and keep it powered for a few minutes.'); })
                .fail(function (m) { say(m, true); }).always(function () { $b.prop('disabled', false); });
        });
    } };
})(jQuery, APP.ui);
