#!/bin/sh

# 1.5.0

YI_HACK_PREFIX="/tmp/sd/yi-hack-v5"
ACTION="none"

removedoublequotes(){
  echo "$(sed 's/^"//g;s/"$//g')"
}

PARAM="$(echo $QUERY_STRING | cut -d'=' -f1)"
VAL="$(echo $QUERY_STRING | cut -d'=' -f2)"
PWD=""
PWD2=""

if [ "$PARAM" == "action" ]; then
     ACTION=$VAL
fi

if [ $ACTION == "scan" ]; then

# Set content type header
printf "Content-type: application/json\r\n\r\n"

# One entry per access point: name, band ("2.4", "5", "6" or "") and signal
# in percent. iwlist reports either a frequency or only a channel, depending
# on the Wi-Fi driver. It writes unusual bytes in names as \xNN; the
# backslash is escaped here for JSON and the page decodes the name.
iwlist wlan0 scan 2>/dev/null | awk '
function flush() {
    if (name != "") {
        gsub(/\\/, "\\\\", name)
        gsub(/"/, "\\\"", name)
        printf "%s{\"name\":\"%s\",\"band\":\"%s\",\"signal\":\"%s\"}", sep, name, band, signal
        sep = ","
    }
    name = ""; band = ""; signal = ""
}
function band_of(ghz) {
    if (ghz >= 2.4 && ghz < 2.5) return "2.4"
    if (ghz >= 4.9 && ghz < 5.925) return "5"
    if (ghz >= 5.925 && ghz < 7.2) return "6"
    return ""
}
BEGIN { printf "{\"networks\":[" }
/Cell [0-9]+ - Address/ { flush() }
/ESSID:"/ {
    name = $0
    sub(/^.*ESSID:"/, "", name)
    sub(/"[^"]*$/, "", name)
    next
}
/Frequency[:=]/ {
    f = $0
    sub(/^.*Frequency[:=]/, "", f)
    band = band_of(f + 0)
}
/Channel[: ]/ && band == "" {
    c = $0
    sub(/^.*Channel[: ]/, "", c)
    c = c + 0
    if (c >= 1 && c <= 14) band = "2.4"
    else if (c >= 32) band = "5"
}
/Quality[:=]/ {
    q = $0
    sub(/^.*Quality[:=]/, "", q)
    split(q, part, "/")
    if (part[2] + 0 > 0) signal = int(part[1] * 100 / part[2])
}
END { flush(); print "]}" }
'

elif [ $ACTION == "save" ]; then

    read -r POST_DATA
    rm -f /tmp/configure_wifi.cfg

    KEYS=$(echo "$POST_DATA" | jq keys_unsorted[])
    for KEY in $KEYS; do
        KEY=$(echo $KEY | removedoublequotes)
        VALUE=$(echo "$POST_DATA" | jq -r .$KEY)
        if [ $KEY == "WIFI_ESSID" ]; then
            KEY="wifi_ssid"
            echo "$KEY=$VALUE" >> /tmp/configure_wifi.cfg
        elif [ $KEY == "WIFI_PASSWORD" ]; then
            PWD=$VALUE
            KEY="wifi_psk"
            echo "$KEY=$VALUE" >> /tmp/configure_wifi.cfg
        elif [ $KEY == "WIFI_PASSWORD2" ]; then
            PWD2=$VALUE
        fi
    done

    if [ "$PWD" == "$PWD2" ]; then
        $YI_HACK_PREFIX/script/configure_wifi.sh
        sleep 1
        rm -f /tmp/configure_wifi.cfg

        printf "Content-type: application/json\r\n\r\n"
        printf "{\n"
        printf "\"%s\":\"%s\"\\n" "error" "false"
        printf "}"
    else
        rm -f /tmp/configure_wifi.cfg

        printf "Content-type: application/json\r\n\r\n"
        printf "{\n"
        printf "\"%s\":\"%s\"\\n" "error" "true"
        printf "}"
    fi

fi
