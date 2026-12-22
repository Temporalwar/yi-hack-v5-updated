#!/bin/sh

# 1.5.0

# Accept only machine-generated names, e.g. 2026Y07M03D14H/05M00S.mp4 or
# 2026Y07M03D14H/05M00S60.mp4. Anything else (.., extra slashes, wildcards,
# shell characters) does not match and is refused.
validateFile()
{
    case $1 in
        [0-9][0-9][0-9][0-9]Y[0-9][0-9]M[0-9][0-9]D[0-9][0-9]H/[0-9][0-9]M[0-9][0-9]S.mp4 ) return 0;;
        [0-9][0-9][0-9][0-9]Y[0-9][0-9]M[0-9][0-9]D[0-9][0-9]H/[0-9][0-9]M[0-9][0-9]S[0-9][0-9].mp4 ) return 0;;
        * ) return 1;;
    esac
}

FILE="none"

CONF="$(echo "$QUERY_STRING" | cut -d'=' -f1)"
VAL="$(echo "$QUERY_STRING" | cut -d'=' -f2)"

if [ "$CONF" = "file" ] ; then
    FILE="$VAL"
fi

validateFile "$FILE" || exit

if [ "$FILE" != "none" ] ; then
    rm -f "/tmp/sd/record/$FILE"
fi

printf "Content-type: application/json\r\n\r\n"

printf "{\n"
printf "}"
