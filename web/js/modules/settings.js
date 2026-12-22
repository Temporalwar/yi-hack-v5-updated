// The plain settings pages: read a config file, edit it, write it back.
(function ($, ui) {
    function simple(conf) {
        return { init: function () {
            ui.load(conf);
            $('#button-save').on('click', function () { ui.saving(ui.post(conf, ui.collect())); });
        } };
    }

    APP.mqtt_adv = simple('mqtt_advertise');

    APP.configurations = { init: function () {
        ui.load('system', function (data) {
            ui.fill(data);
            var picked = null;
            try { picked = sessionStorage.getItem('yi-tz'); sessionStorage.removeItem('yi-tz'); } catch (e) { /* private mode */ }
            if (picked) $('#TIMEZONE').val(picked).trigger('change');
        });
        $('#button-save').on('click', function () {
            var values = ui.collect();
            if (values.HTTPD === 'no' && !confirm('Turn off the web server? You will no longer be able to open this site after the camera restarts.')) return;
            ui.saving(ui.post('system', values));
        });
    } };

    APP.tz = { init: function () {
        $('#tz-filter').on('input', function () {
            var q = this.value.trim().toLowerCase(), shown = 0;
            $('.tz-list li').each(function () {
                var hit = this.textContent.toLowerCase().indexOf(q) >= 0;
                this.hidden = !hit;
                if (hit) shown++;
            });
            $('.tz-list').prop('hidden', shown === 0);
            $('#tz-empty').prop('hidden', shown > 0);
        });
        $('.tz-list').on('click', 'a', function () {
            try { sessionStorage.setItem('yi-tz', this.getAttribute('data-tz')); } catch (e) { /* private mode */ }
        });
    } };

    // MQTT settings live in two files: the broker config, and the on/off
    // switch in system.conf. Written one after the other.
    APP.mqtt = { init: function () {
        ui.load('mqtt', function (data) {
            ui.fill(data);
            $('#button-save').prop('disabled', true);
            ui.load('system', function (sys) { $('#enable-mqtt').prop('checked', sys.MQTT === 'yes'); });
        });
        $('#button-save').on('click', function () {
            var values = ui.collect(), enabled = values.MQTT;
            delete values.MQTT;
            ui.saving(ui.post('mqtt', values).then(function () { return ui.post('system', { MQTT: enabled }); }));
        });
    } };

    // Camera settings are applied live by camera_settings.sh. It reads at most
    // 17 parameters, by position, so keep this list at 17.
    var CAMERA = ['SAVE_VIDEO_ON_MOTION', 'SENSITIVITY', 'SOUND_DETECTION', 'SOUND_SENSITIVITY', 'BABY_CRYING_DETECT',
        'LED', 'IR', 'ROTATE', 'SWITCH_ON', 'AI_HUMAN_DETECTION', 'AI_VEHICLE_DETECTION', 'AI_ANIMAL_DETECTION',
        'MOTION_DETECTION', 'FACE_DETECTION', 'MIC', 'MOTION_TRACKING', 'CRUISE'];
    APP.camera_settings = { init: function () {
        ui.load('camera');
        $('#button-save').on('click', function () {
            var values = ui.collect();
            var query = CAMERA.map(function (k) { return k.toLowerCase() + '=' + encodeURIComponent(values[k]); }).join('&');
            ui.saving($.ajax({ url: 'cgi-bin/camera_settings.sh?' + query, dataType: 'json' }));
            ui.status('#save-status', 'Applying, about 20 seconds...');
        });
    } };

    // iwlist writes unusual bytes in network names as \xNN. Turn them back
    // into text, so names with accents or emoji display and save correctly.
    function decodeName(raw) {
        var bytes = [];
        for (var i = 0; i < raw.length; i++) {
            var m = /^\\x([0-9A-Fa-f]{2})/.exec(raw.substr(i, 4));
            if (m) { bytes.push(parseInt(m[1], 16)); i += 3; }
            else Array.prototype.push.apply(bytes, Array.from(new TextEncoder().encode(raw[i])));
        }
        return new TextDecoder().decode(new Uint8Array(bytes));
    }

    // One row per name. Routers often use the same name on both bands, and
    // the camera only stores the name, so those are joined.
    function byName(networks) {
        var seen = {}, list = [];
        networks.forEach(function (n) {
            var name = decodeName(n.name), key = '$' + name;
            if (!name) return;
            if (!seen[key]) { seen[key] = { name: name, bands: [], signal: -1 }; list.push(seen[key]); }
            if (n.band && seen[key].bands.indexOf(n.band) < 0) seen[key].bands.push(n.band);
            seen[key].signal = Math.max(seen[key].signal, n.signal === '' ? -1 : Number(n.signal));
        });
        list.forEach(function (n) {
            n.bands.sort();
            n.usable = !n.bands.length || n.bands.indexOf('2.4') >= 0;
        });
        return list.sort(function (a, b) { return b.usable - a.usable || b.signal - a.signal || a.name.localeCompare(b.name); });
    }

    function label(n) {
        var parts = [];
        if (n.bands.length) parts.push(n.bands.map(function (b) { return b + ' GHz'; }).join(' and '));
        if (n.signal >= 0) parts.push(n.signal >= 70 ? 'strong signal' : n.signal >= 40 ? 'fair signal' : 'weak signal');
        return n.name + (parts.length ? ' (' + parts.join(', ') + ')' : '');
    }

    APP.wifi = { init: function () {
        ui.status('#loading-status', 'Searching for networks...');
        var $list = $('#WIFI_ESSID'), usable = {};
        function manual() {
            var v = $list.val();
            $('#manual-row').prop('hidden', v !== '\u0000other');
            $('#band-warning').prop('hidden', usable['$' + v] !== false);
        }
        function show(networks) {
            // Network names come from anyone nearby, so they are only ever set as text.
            $list.empty();
            byName(networks).forEach(function (n) {
                usable['$' + n.name] = n.usable;
                $list.append($('<option>').val(n.name).text(label(n)));
            });
            $list.append($('<option>').val('\u0000other').text('Other network...'));
            manual();
        }
        $.ajax({ url: 'cgi-bin/wifi.sh?action=scan', dataType: 'json' }).done(function (data) {
            ui.status('#loading-status', '');
            show(data.networks || []);
        }).fail(function () {
            ui.status('#loading-status', 'Could not search for networks. Type the name instead.', true);
            show([]);
        });
        $list.on('change', manual);
        $('#button-save').on('click', function () {
            var other = $list.val() === '\u0000other';
            var v = { WIFI_ESSID: other ? $('#WIFI_ESSID_MANUAL').val() : $list.val(), WIFI_PASSWORD: $('#WIFI_PASSWORD').val(), WIFI_PASSWORD2: $('#WIFI_PASSWORD2').val() };
            if (!v.WIFI_ESSID) return ui.status('#save-status', 'Choose a network first.', true);
            if (!v.WIFI_PASSWORD) return ui.status('#save-status', 'Enter the Wi-Fi password.', true);
            if (v.WIFI_PASSWORD !== v.WIFI_PASSWORD2) return ui.status('#save-status', 'The passwords do not match.', true);
            ui.saving($.ajax({ type: 'POST', url: 'cgi-bin/wifi.sh?action=save', data: JSON.stringify(v), dataType: 'json' }).then(function (r) {
                return r && String(r.error) === 'false' ? r : $.Deferred().reject(r);
            }));
        });
    } };

    APP.proxy = { init: function () {
        ui.load('proxychains');
        $('#button-save').on('click', function () { ui.saving(ui.post('proxychains', ui.collect())); });
        $('#button-test-proxy').on('click', function () {
            var $btn = $(this);
            if (!$('#PROXYCHAINS_SERVERS').val()) return ui.status('#test-status', 'Add a proxy server first.', true);
            $btn.prop('disabled', true);
            ui.status('#test-status', 'Testing...');
            $('#TEST_WITH_PROXY, #TEST_WITHOUT_PROXY').val('');
            function run(n, box) {
                return $.ajax({ url: 'cgi-bin/proxy.sh?proxy=' + n, dataType: 'json' }).then(function (r) {
                    $(box).val(JSON.stringify(r.result, null, 2));
                });
            }
            run(0, '#TEST_WITHOUT_PROXY').then(function () { return run(1, '#TEST_WITH_PROXY'); })
                .done(function () { ui.status('#test-status', 'Test finished.'); })
                .fail(function () { ui.status('#test-status', 'The test failed. Check the proxy address and try again.', true); })
                .always(function () { $btn.prop('disabled', false); });
        });
    } };
})(jQuery, APP.ui);
