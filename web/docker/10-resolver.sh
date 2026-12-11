#!/bin/sh
# nginx resolves API_UPSTREAM per request (so the site still starts when the API isn't up yet),
# which needs a DNS resolver. Use whichever one the container was given.
set -e
NS="$(awk '/^nameserver/ { print $2; exit }' /etc/resolv.conf)"
case "$NS" in
  *:*) NS="[$NS]" ;; # IPv6 resolvers need brackets in nginx
esac
echo "resolver ${NS:-127.0.0.11} valid=10s ipv6=off;" > /etc/nginx/conf.d/00-resolver.conf
