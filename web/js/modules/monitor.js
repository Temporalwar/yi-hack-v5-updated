// Overview, snapshot, pan and tilt, recordings.
(function ($, ui) {
    function now() { return new Date().toLocaleTimeString(); }

    // Requests run one after another, and stop while the tab is hidden:
    // the camera has very little memory and a small web server.
    APP.status = { init: function () {
        var auto = false, busy = false, timer;

        function band(freq) {
            var f = parseFloat(freq);
            return f >= 2.4 && f < 2.5 ? ' (2.4 GHz)' : f >= 4.9 && f < 5.925 ? ' (5 GHz)' : '';
        }

        function meter(id, pct, lowAt) {
            pct = Math.max(0, Math.min(100, pct || 0));
            $(id).toggleClass('low', pct < lowAt).find('i').css('width', pct + '%');
        }

        function refreshStatus() {
            return $.ajax({ url: 'cgi-bin/status.json', dataType: 'json', cache: false }).done(function (d) {
                ['hostname', 'fw_version', 'basefw_version', 'home_version', 'model_suffix', 'hardware_id', 'serial_number',
                    'local_time', 'load_avg', 'local_ip', 'netmask', 'gateway', 'mac_addr'].forEach(function (k) { $('#' + k).text(d[k] || '-'); });
                $('#wlan_essid').empty().append(document.createTextNode((d.wlan_essid || 'Not connected') + band(d.wlan_freq) + ' '), $('<a href="?page=wifi">').text('Change'));
                $('#ptz').text(d.ptz === 'yes' ? 'Supported' : 'Not supported');
                $('#uptime').text(ui.duration(parseFloat(d.uptime)));
                var free = parseInt(d.free_memory, 10), total = parseInt(d.total_memory, 10);
                $('#memory').text(Math.round(free / 1024) + ' of ' + Math.round(total / 1024) + ' MB');
                meter('#m-mem', free / total * 100, 15);
                var sd = parseInt(d.free_sd, 10);
                $('#free_sd').text(isNaN(sd) ? 'No SD card found' : sd + '%');
                meter('#m-sd', sd, 5);
                var w = parseInt(d.wlan_strength, 10);
                $('#wlan_strength_text').text(isNaN(w) ? 'No signal' : w + '%, ' + (w >= 80 ? 'strong' : w >= 40 ? 'fair' : 'weak'));
                meter('#m-wifi', w, 40);
                ui.status('#loading-status', '');
            }).fail(function () {
                ui.status('#loading-status', 'Camera is not responding. Trying again...', true);
            });
        }

        function refreshImage() {
            if (busy) return $.Deferred().resolve();
            busy = true;
            return ui.snapshot(document.getElementById('live'), 'res=low').then(function () {
                $('#live-msg').text('');
                $('#live-time').text('Taken ' + now());
            }, function (xhr) {
                document.getElementById('live').hidden = true;
                $('#live-time').text('');
                ui.snapshotError('#live-msg', xhr, 'No image available. Try Refresh.');
                return $.Deferred().resolve();
            }).always(function () { busy = false; });
        }

        function links() {
            var names = { high_res_stream: 'High quality stream', low_res_stream: 'Low quality stream', audio_stream: 'Audio stream', high_res_snapshot: 'High quality snapshot', low_res_snapshot: 'Low quality snapshot' };
            return $.ajax({ url: 'cgi-bin/links.sh', dataType: 'json', cache: false }).then(function (d) {
                var $l = $('#links').empty();
                Object.keys(names).forEach(function (k) {
                    if (!d[k]) return;
                    var url = new URL(d[k], window.location.href).href;
                    $('<li>').append($('<span class="name">').text(names[k]), $('<a>').attr('href', url).text(url),
                        $('<button type="button" class="btn">Copy</button>').attr('aria-label', 'Copy ' + names[k].toLowerCase() + ' link').on('click', function () { ui.copy(url, this); })).appendTo($l);
                });
                if (!d.high_res_stream && !d.low_res_stream) $l.append('<li><span>Video streaming is off. <a href="?page=configurations">Turn on the RTSP server</a></span></li>');
            }, function () {
                $('#links').html('<li class="empty">The links could not be loaded. Reload the page to try again.</li>');
                return $.Deferred().resolve();
            });
        }

        function loop() {
            clearTimeout(timer);
            timer = setTimeout(function () {
                if (document.hidden) return loop();
                refreshStatus().always(function () {
                    if (auto) refreshImage().always(loop); else loop();
                });
            }, auto ? 5000 : 10000);
        }

        refreshStatus().always(function () { links().always(function () { refreshImage().always(loop); }); });
        $('#live-refresh').on('click', function () { $('#live-time').text('Refreshing...'); refreshImage(); });
        $('#live-auto').on('click', function () {
            auto = !auto;
            this.setAttribute('aria-pressed', String(auto));
            if (auto) refreshImage();
            loop();
        });
    } };

    APP.snapshot = { init: function () {
        var img = document.getElementById('shot');
        function take() {
            $('#shot-take').prop('disabled', true);
            $('#shot-time').text('Taking a snapshot...');
            ui.snapshot(img, 'res=high&watermark=yes').then(function () {
                $('#shot-msg').text('');
                $('#shot-time').text('Taken ' + now());
                $('#shot-save').prop('hidden', false).attr({ href: img.src, download: 'snapshot-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.jpg' });
            }, function (xhr) {
                $('#shot-time').text('');
                img.hidden = true;
                $('#shot-save').prop('hidden', true);
                ui.snapshotError('#shot-msg', xhr, 'No snapshot. If this keeps happening, turn on the swap file under System.');
            }).always(function () { $('#shot-take').prop('disabled', false); });
        }
        $('#shot-take').on('click', take);
        take();
    } };

    APP.ptz = { init: function () {
        var stopped = false;
        function image() {
            if (document.hidden) return setTimeout(image, 2000);
            ui.snapshot(document.getElementById('live'), 'res=low').then(function () { $('#live-msg').text(''); }, function (xhr) {
                document.getElementById('live').hidden = true;
                ui.snapshotError('#live-msg', xhr, 'No image available.');
                // Snapshots stay off until a restart, so asking again is pointless.
                if (xhr && xhr.status === 409) stopped = true;
            }).always(function () { if (!stopped) setTimeout(image, 3000); });
        }
        function call(btn, query, done, message) {
            $(btn).prop('disabled', true);
            $.ajax({ type: query.indexOf('preset') === 0 ? 'POST' : 'GET', url: 'cgi-bin/' + query, dataType: 'json' }).then(function (r) {
                return r && String(r.error) === 'true' ? $.Deferred().reject() : r;
            }).done(function () { ui.status('#ptz-status', message || ''); if (done) done(); })
                .fail(function () { ui.status('#ptz-status', 'That did not work. Try again.', true); })
                .always(function () { $(btn).prop('disabled', false); });
        }
        function presets() {
            return $.ajax({ url: 'cgi-bin/get_configs.sh?conf=ptz_presets', dataType: 'json' }).done(function (d) {
                var $s = $('#preset').empty();
                $.each(d, function (k, v) {
                    if (k !== 'NULL' && v) $s.append($('<option>').val(k).text(k + ' - ' + String(v).split(',')[0]));
                });
                var none = !$s.children().length;
                if (none) $s.append('<option value="">No saved positions</option>');
                $('#button-goto, #button-del, #button-del-all, #preset').prop('disabled', none);
            });
        }
        $('.pad').on('click', '[data-dir]', function () { call(this, 'ptz.sh?dir=' + this.getAttribute('data-dir')); });
        $('#button-goto').on('click', function () { call(this, 'preset.sh?action=go_preset&num=' + $('#preset').val(), null, 'Moving to position.'); });
        $('#button-add').on('click', function () {
            var name = $('#PRESET_NAME').val().trim();
            if (!/^[A-Za-z0-9_-]+$/.test(name)) return ui.status('#ptz-status', 'Enter a name using letters, numbers, - and _.', true);
            call(this, 'preset.sh?action=add_preset&name=' + name, function () { $('#PRESET_NAME').val(''); presets(); }, 'Position saved.');
        });
        $('#button-del').on('click', function () {
            if (confirm('Delete position ' + $('#preset option:selected').text() + '?')) call(this, 'preset.sh?action=del_preset&num=' + $('#preset').val(), presets, 'Position deleted.');
        });
        $('#button-del-all').on('click', function () {
            if (confirm('Delete every saved position?')) call(this, 'preset.sh?action=del_preset&num=all', presets, 'All positions deleted.');
        });
        $.ajax({ url: 'cgi-bin/status.json', dataType: 'json', cache: false }).done(function (d) {
            var can = d.ptz === 'yes' || d.model_suffix === 'yi_dome';
            $('#ptz_main').prop('hidden', !can);
            $('#ptz_unavailable').prop('hidden', can);
            if (can) presets().always(image);
        }).fail(function () {
            $('#ptz_unavailable').prop('hidden', false).text('The camera is not responding. Reload the page to try again.');
        });
    } };

    function remove(btn, url, question) {
        if (!confirm(question)) return;
        $(btn).prop('disabled', true).text('Deleting...');
        // The delete scripts answer with an empty reply when they refuse a name.
        $.ajax({ url: url, dataType: 'json' }).done(function () { window.location.reload(); }).fail(function () {
            $(btn).prop('disabled', false).text('Delete');
            ui.status('#loading-status', 'Could not delete that. Try again.', true);
        });
    }

    APP.eventsdir = { init: function () {
        ui.load('system').always(function () {
            $.ajax({ url: 'cgi-bin/eventsdir.sh', dataType: 'json', cache: false }).done(function (d) {
                var recs = d.records || [], $w = $('#table-container').empty();
                if (!recs.length) return $w.append('<div class="panel empty">No recordings on the SD card yet.</div>');
                var $body = $('<tbody>');
                recs.forEach(function (r) {
                    var m = /^(\d{4})Y(\d\d)M(\d\d)D(\d\d)H$/.exec(r.dirname);
                    if (!m) return;
                    var label = m[1] + '-' + m[2] + '-' + m[3] + ', ' + m[4] + ':00';
                    $('<tr>').append($('<td>').append($('<a>').attr('href', '?page=eventsfile&dirname=' + r.dirname).text(label)), $('<td class="hide-sm">').text(r.dirname),
                        $('<td class="act">').append($('<button type="button" class="btn">Delete</button>').attr('aria-label', 'Delete ' + label).on('click', function () {
                            remove(this, 'cgi-bin/eventsdirdel.sh?dir=' + r.dirname, 'Delete all recordings from ' + label + '? This cannot be undone.');
                        }))).appendTo($body);
                });
                $w.append($('<div class="list-head">').append($('<h2>').text(recs.length + (recs.length === 1 ? ' hour' : ' hours') + ' recorded'),
                    $('<button type="button" class="btn danger">Delete all</button>').on('click', function () {
                        remove(this, 'cgi-bin/eventsdirdel.sh?dir=all', 'Delete every recording on the SD card? This cannot be undone.');
                    })), $('<div class="panel">').append($('<table>').append('<thead><tr><th>Date and hour</th><th class="hide-sm">Folder</th><th></th></tr></thead>', $body)));
            }).fail(function () { $('#table-container').html('<div class="panel empty">The recordings could not be read. Check the SD card, then reload the page.</div>'); });
        });
        $('#button-save').on('click', function () { ui.saving(ui.post('system', ui.collect())); });
    } };

    APP.eventsfile = { init: function () {
        var dir = new URL(window.location.href).searchParams.get('dirname') || '', $w = $('#table-container');
        var d = /^(\d{4})Y(\d\d)M(\d\d)D(\d\d)H$/.exec(dir);
        if (!d) return $w.html('<div class="panel empty">Choose an hour from the recordings list.</div>');
        $('#events-title').text(d[1] + '-' + d[2] + '-' + d[3] + ', ' + d[4] + ':00');
        ui.status('#loading-status', 'Loading...');
        $.ajax({ url: 'cgi-bin/eventsfile.sh?dirname=' + dir, dataType: 'json' }).done(function (data) {
            ui.status('#loading-status', '');
            var $body = $('<tbody>');
            (data.records || []).forEach(function (r) {
                if (!/^[\w.]+$/.test(r.filename)) return;
                var path = 'record/' + dir + '/' + r.filename, time = d[4] + ':' + r.filename.slice(0, 2);
                $('<tr>').append($('<td>').text(time), $('<td class="hide-sm">').text(r.filename), $('<td class="act">').append($('<div class="btns">').append(
                    $('<button type="button" class="btn">Play</button>').attr('aria-label', 'Play ' + time).on('click', function () {
                        var v = document.getElementById('video');
                        v.hidden = false;
                        v.src = path;
                        v.scrollIntoView({ block: 'center' });
                        var p = v.play();
                        if (p) p.catch(function () { ui.status('#loading-status', 'This browser cannot play the clip. Save it and open it in VLC.', true); });
                    }),
                    $('<a class="btn">Save</a>').attr({ href: path, download: dir + '-' + r.filename, 'aria-label': 'Save ' + time }),
                    $('<button type="button" class="btn">Delete</button>').attr('aria-label', 'Delete ' + time).on('click', function () {
                        remove(this, 'cgi-bin/eventsfiledel.sh?file=' + dir + '/' + r.filename, 'Delete the ' + time + ' clip? This cannot be undone.');
                    })))).appendTo($body);
            });
            if (!$body.children().length) return $w.html('<div class="panel empty">No clips in this hour.</div>');
            $w.empty().append($('<div class="panel">').append($('<table>').append('<thead><tr><th>Time</th><th class="hide-sm">File</th><th></th></tr></thead>', $body)));
        }).fail(function () { ui.status('#loading-status', 'The clips could not be read. Reload the page to try again.', true); });
    } };
})(jQuery, APP.ui);
