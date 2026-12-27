#!/bin/sh

# 0.4.1

YI_HACK_PREFIX="/tmp/sd/yi-hack-v5"

get_conf_type()
{
    local IFS="="      # Set IFS to "=" to easily split query string
    set -- $QUERY_STRING
    [ "$1" = "conf" ] && echo "$2"
}

printf "Content-type: application/json\r\n\r\n"

CONF_TYPE="$(get_conf_type)"
CONF_FILE=""

if [ "$CONF_TYPE" = "mqtt" ] ; then
    CONF_FILE="$YI_HACK_PREFIX/etc/mqttv4.conf"
else
    CONF_FILE="$YI_HACK_PREFIX/etc/$CONF_TYPE.conf"
fi

printf "{\n"

TAB=$(printf '\t')
while read -r LINE ; do
    case $LINE in
        \#*) continue ;;         # Skip comments
        *=*) KEY=${LINE%%=*}     # Get key before first "=" (the value may hold "=" too)
             VALUE=${LINE#*=}    # Get value after first "="
             # Escape backslashes and double quotes for JSON. The literals \n and
             # \t stay as they are: set_configs.sh stores line breaks that way.
             VALUE=${VALUE//\\/\\\\}
             VALUE=${VALUE//\\\\n/\\n}
             VALUE=${VALUE//\\\\t/\\t}
             # 1.5.1 and older stored a line break as a real tab
             VALUE=${VALUE//$TAB/\\n}
             printf "\"%s\":\"%s\",\n" "$KEY" "${VALUE//\"/\\\"}" ;;
    esac
done < "$CONF_FILE"

if [ "$CONF_TYPE" = "system" ] ; then
    HOSTNAME=$(cat "$YI_HACK_PREFIX/etc/hostname")
    printf "\"%s\":\"%s\",\n" "HOSTNAME" "${HOSTNAME//\"/\\\"}"  # Escape double quotes in hostname
fi

if [ "$CONF_TYPE" = "proxychains" ] ; then
    # The servers are the lines after [ProxyList]; the page shows them
    # separated by semicolons, the way set_configs.sh takes them.
    SERVERS=$(awk 'f && !/^[ \t]*#/ && NF { gsub(/[\\"]/, ""); printf "%s%s", s, $0; s = ";" } /^\[ProxyList\]/ { f = 1 }' "$CONF_FILE")
    printf "\"%s\":\"%s\",\n" "PROXYCHAINS_SERVERS" "$SERVERS"
fi

if [ "$CONF_TYPE" = "camera" ] ; then
    HOMEVER=$(cat /home/homever)
    printf "\"%s\":\"%s\",\n" "HOMEVER" "$HOMEVER"
fi

printf "\"%s\":\"%s\"\n" "NULL" "NULL"  # Add empty key-value pair to "close" the JSON object

printf "}"
