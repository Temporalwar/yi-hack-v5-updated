// Page shell: navigation, theme, page loading and helpers shared by the modules.
var APP = {};

APP.ui = (function ($) {
    function esc(s) {
        return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
            return '&#' + c.charCodeAt(0) + ';';
        });
    }

    function status(sel, text, isError) {
        $(sel).text(text).toggleClass('is-error', !!isError);
    }

    // Shows a value the camera reports even when it is not one of the listed
    // options, so that saving the page never changes it by accident.
    function setSelect($el, value) {
        if (!$el.length) return;
        var known = $el.find('option').filter(function () { return this.value === value; }).length;
        if (!known) {
            $el.prepend($('<option>').val(value).text(value === '' ? 'Not set' : 'Not set (' + value + ')'));
        }
        $el.val(value);
    }

    // Fills every matching control from a get_configs.sh response.
    function fill(data) {
        $.each(data, function (key, value) {
            var $el = $('#container [data-key]').filter(function () {
                return this.getAttribute('data-key') === key;
            });
            if ($el.is('input[type="checkbox"]')) $el.prop('checked', value === 'yes');
            else if ($el.is('select')) setSelect($el, value);
            else $el.val(value);
        });
    }

    // Reads the controls inside .configs-switch into a key/value object.
    function collect() {
        var out = {};
        $('.configs-switch [data-key]').each(function () {
            var value = this.type === 'checkbox' ? (this.checked ? 'yes' : 'no') : $(this).val();
            out[this.getAttribute('data-key')] = value === null ? '' : value;
        });
        return out;
    }

    function load(conf, done) {
        status('#loading-status', 'Loading...');
        $('#button-save').prop('disabled', true);
        // No cache-busting parameter: get_configs.sh would read it as part of the name.
        return $.ajax({ url: 'cgi-bin/get_configs.sh?conf=' + conf, dataType: 'json' })
            .done(function (data) {
                status('#loading-status', '');
                $('#button-save').prop('disabled', false);
                if (done) done(data); else fill(data);
            })
            .fail(function () {
                // Save stays disabled: saving now would overwrite good settings with blanks.
                status('#loading-status', 'Could not read the settings. Reload the page to try again.', true);
            });
    }

    function post(conf, values) {
        return $.ajax({
            type: 'POST',
            url: 'cgi-bin/set_configs.sh?conf=' + conf,
            data: JSON.stringify(values),
            dataType: 'json'
        }).then(function (r) {
            return r && String(r.error) === 'true' ? $.Deferred().reject(r) : r;
        });
    }

    // Runs a save request and reports the outcome next to the button.
    function saving(request, statusSel) {
        var sel = statusSel || '#save-status';
        status(sel, 'Saving...');
        $('#button-save').prop('disabled', true);
        return request.done(function () {
            status(sel, 'Saved');
        }).fail(function () {
            status(sel, 'Not saved. Check the camera connection and try again.', true);
        }).always(function () {
            $('#button-save').prop('disabled', false);
        });
    }

    // navigator.clipboard is unavailable on plain http, so fall back to execCommand.
    function copy(text, btn) {
        function ok(done) {
            var old = btn.textContent;
            btn.textContent = done ? 'Copied' : 'Copy failed';
            setTimeout(function () { btn.textContent = old; }, 1500);
        }
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(function () { ok(true); }, function () { ok(false); });
            return;
        }
        var t = document.createElement('textarea');
        t.value = text;
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.appendChild(t);
        t.select();
        var done = false;
        try { done = document.execCommand('copy'); } catch (e) { done = false; }
        t.remove();
        btn.focus();
        ok(done);
    }

    function duration(seconds) {
        var s = Math.floor(seconds || 0), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
        return (d ? d + 'd ' : '') + (d || h ? h + 'h ' : '') + m + 'm';
    }

    // Loads one snapshot into an <img>. The camera answers in base64.
    // Standard (software) snapshots take about 20 seconds at full resolution.
    function snapshot(img, query) {
        return $.ajax({ url: 'cgi-bin/snapshot.sh?' + query + '&base64=yes', dataType: 'text', cache: false, timeout: 45000 })
            .then(function (data) {
                var clean = String(data).replace(/\s+/g, '');
                if (!clean) return $.Deferred().reject();
                img.src = 'data:image/jpeg;base64,' + clean;
                img.hidden = false;
            });
    }

    // Says why there is no image. snapshot.sh answers 503 when the camera is
    // switched off and 409 when snapshots are off or waiting for a restart.
    function snapshotError(sel, xhr, fallback) {
        var code = xhr && xhr.status, $el = $(sel).empty();
        function say(before, page, link, after) {
            $el.append(document.createTextNode(before), $('<a>').attr('href', '?page=' + page).text(link), document.createTextNode(after));
        }
        if (code === 503) say('The camera is switched off. ', 'camera_settings', 'Turn it on under Camera', '.');
        else if (code === 409 && /"restart"/.test(xhr.responseText)) say('Snapshots are on, but the camera has not restarted yet. ', 'maintenance', 'Restart it under Maintenance', '.');
        else if (code === 409) say('Snapshots are turned off. ', 'configurations', 'Turn them on under System', ', then restart the camera.');
        else $el.text(fallback);
    }

    // Waits for a restart: only reports success after the camera has gone
    // offline once, or after a minute if the outage was too short to notice.
    function waitForBoot(onStatus) {
        var wentDown = false, started = Date.now();
        function check() {
            $.ajax({ url: 'index.html', cache: false, timeout: 3000 }).done(function () {
                if (wentDown || Date.now() - started > 60000) {
                    onStatus('Camera is back online.');
                    window.location.href = 'index.html';
                } else setTimeout(check, 3000);
            }).fail(function () {
                wentDown = true;
                onStatus('Waiting for the camera to come back online...');
                setTimeout(check, 3000);
            });
        }
        setTimeout(check, 3000);
    }

    return { esc: esc, status: status, fill: fill, collect: collect, load: load, post: post, saving: saving,
        copy: copy, duration: duration, snapshot: snapshot, snapshotError: snapshotError, waitForBoot: waitForBoot, setSelect: setSelect };
})(jQuery);

APP.shell = (function ($) {
    var root = document.documentElement;

    function currentPage() {
        var page = new URL(window.location.href).searchParams.get('page') || 'status';
        return /^[a-z_]+$/.test(page) ? page : 'status';
    }

    function isDark() {
        var t = root.getAttribute('data-theme');
        return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    function themeLabel() {
        $('#theme-switcher span').text(isDark() ? 'Use light theme' : 'Use dark theme');
    }

    function setNav(open) {
        document.body.classList.toggle('nav-open', open);
        $('#nav-toggle').attr('aria-expanded', String(open));
        $('#scrim').prop('hidden', !open);
        if (open) $('#sidebar a').first().trigger('focus');
    }

    function init() {
        var page = currentPage();
        var name = typeof window.hostname === 'string' && window.hostname ? window.hostname : 'Yi camera';
        $('[data-hostname]').text(name);
        $('[data-nav]').each(function () {
            if (this.getAttribute('data-nav').split(' ').indexOf(page) >= 0) this.setAttribute('aria-current', 'page');
        });

        themeLabel();
        $('#theme-switcher').on('click', function () {
            var next = isDark() ? 'light' : 'dark';
            root.setAttribute('data-theme', next);
            try { localStorage.setItem('yi-theme', next); } catch (e) { /* private mode */ }
            themeLabel();
        });
        $('#nav-toggle').on('click', function () { setNav(!document.body.classList.contains('nav-open')); });
        $('#scrim').on('click', function () { setNav(false); });
        $(document).on('keydown', function (e) {
            if (e.key === 'Escape' && document.body.classList.contains('nav-open')) {
                setNav(false);
                $('#nav-toggle').trigger('focus');
            }
        });
        $(document).on('input change', '.configs-switch [data-key]', function () {
            $('#save-status').removeClass('is-error').text('Unsaved changes');
        });
        $(document).on('click', '[data-reveal]', function () {
            var input = document.getElementById(this.getAttribute('data-reveal'));
            var show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            this.textContent = show ? 'Hide' : 'Show';
        });

        $.ajax({ url: 'pages/' + page + '.html?v=@VERSION@', dataType: 'html' }).done(function (html) {
            $('#container').html(html);
            $('#container input[type="password"]').each(function () {
                var label = $('label[for="' + this.id + '"]').text();
                $(this).wrap('<div class="with-btn"></div>').after(
                    $('<button type="button" class="btn">Show</button>').attr({ 'data-reveal': this.id, 'aria-label': 'Show or hide ' + label }));
            });
            document.title = ($('#container h1').text() || page) + ' - ' + name;
            if (APP[page] && APP[page].init) APP[page].init();
        }).fail(function () {
            $('#container').html('<p class="empty">This page could not be loaded. <a href="index.html">Go to the overview</a></p>');
        });
    }

    return { init: init };
})(jQuery);

jQuery(APP.shell.init);
