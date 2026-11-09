#!/usr/bin/env bash
# Privacidade dos dados no servidor do Huddle (LGPD Art. 46). Pode rodar mais
# de uma vez: cada passo confere antes de mudar.
#
#   scp -i ~/.ssh/eco-server.key ops/privacidade-servidor.sh ubuntu@129.159.51.96:/tmp/
#   ssh -i ~/.ssh/eco-server.key ubuntu@129.159.51.96 'sudo bash /tmp/privacidade-servidor.sh'
#
# O que faz:
#   1. chave que criptografa as mensagens no banco, em /etc/eco/data.key (fora do
#      banco e dos backups; só root e o app leem) e o app passa a usá-la
#   2. arquivos do app criados só para o próprio app (banco, WAL, uploads)
#   3. backup diário criptografado (AES-256, chave /etc/eco/backup.key), 14 dias
#   4. cópias antigas do banco (backup-before-*, pastas eco-*): as de até 14 dias
#      são criptografadas e guardadas, as mais velhas são apagadas
#   5. registros do sistema (journald) guardados por no máximo 30 dias
#
# Guarde uma cópia das duas chaves fora do servidor (sem data.key as mensagens
# não podem ser lidas; sem backup.key os backups não abrem).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode com sudo."; exit 1; }
say() { printf '\n== %s\n' "$1"; }
DATA=/var/lib/eco
BK=/var/backups/eco-diario

say "1. Chave dos dados"
install -d -m 750 -o root -g eco /etc/eco
if [ ! -s /etc/eco/data.key ]; then
  head -c 32 /dev/urandom | base64 > /etc/eco/data.key
  echo "chave nova criada"
fi
chown root:eco /etc/eco/data.key && chmod 640 /etc/eco/data.key
# Uma chave criada antes pelo próprio app, dentro da pasta de dados, vira a oficial
if [ -s "$DATA/data.key" ] && ! cmp -s "$DATA/data.key" /etc/eco/data.key; then
  if [ "$(sqlite3 "$DATA/discord_platform_v2.sqlite" "SELECT COUNT(*) FROM messages WHERE content LIKE 'enc1:%'" 2>/dev/null || echo 0)" != "0" ]; then
    cp "$DATA/data.key" /etc/eco/data.key && chown root:eco /etc/eco/data.key && chmod 640 /etc/eco/data.key
    echo "chave anterior do app adotada"
  fi
fi
rm -f "$DATA/data.key"
install -d -m 755 /etc/systemd/system/eco.service.d
cat > /etc/systemd/system/eco.service.d/privacidade.conf <<'EOF'
[Service]
Environment=ECO_DATA_KEY_FILE=/etc/eco/data.key
# Tudo que o app cria (banco, WAL, uploads) fica legível só para ele
UMask=0077
EOF
systemctl daemon-reload

say "2. Permissões dos dados"
chmod 700 "$DATA"
find "$DATA" -maxdepth 1 -type f -user eco -exec chmod 600 {} +
[ -d "$DATA/uploads" ] && chmod 700 "$DATA/uploads" && find "$DATA/uploads" -type f -user eco -exec chmod 600 {} +
ls -la "$DATA" | head -5

say "3. Backup diário criptografado"
if [ ! -s /etc/eco/backup.key ]; then
  head -c 48 /dev/urandom | base64 > /etc/eco/backup.key
  echo "chave dos backups criada"
fi
chmod 600 /etc/eco/backup.key
install -d -m 700 "$BK"
cat > /usr/local/sbin/eco-backup <<'EOF'
#!/usr/bin/env bash
# Cópia consistente do banco do Huddle (VACUUM INTO), criptografada e guardada 14 dias.
# Abrir: openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:/etc/eco/backup.key -in X.sqlite.enc -out X.sqlite
set -euo pipefail
umask 077
name=eco-$(date +%Y%m%d-%H%M)${1:+-$1}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync('/var/lib/eco/discord_platform_v2.sqlite',{readOnly:true}).exec(\"VACUUM INTO '$tmp/db.sqlite'\")"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:/etc/eco/backup.key -in "$tmp/db.sqlite" -out "/var/backups/eco-diario/$name.sqlite.enc"
find /var/backups/eco-diario -name 'eco-*.sqlite*' -mtime +14 -delete
echo "/var/backups/eco-diario/$name.sqlite.enc"
EOF
chmod 700 /usr/local/sbin/eco-backup
/usr/local/sbin/eco-backup >/dev/null && echo "backup de teste ok"

say "4. Cópias antigas sem criptografia"
encrypt_or_delete() {
  local f=$1 label=$2
  if [ -n "$(find "$f" -maxdepth 0 -mtime +14)" ]; then
    rm -rf "$f"; echo "apagada (mais de 14 dias): $f"
  else
    local out="$BK/eco-$(date -r "$f" +%Y%m%d-%H%M)-$label"
    if [ -d "$f" ]; then
      tar -C "$(dirname "$f")" -cf - "$(basename "$f")" | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:/etc/eco/backup.key -out "$out.tar.enc"
      touch -r "$f" "$out.tar.enc"
    else
      openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:/etc/eco/backup.key -in "$f" -out "$out.sqlite.enc"
      touch -r "$f" "$out.sqlite.enc"
    fi
    rm -rf "$f"; echo "criptografada: $f"
  fi
}
for f in "$DATA"/backup-*.sqlite "$BK"/eco-*.sqlite; do
  [ -e "$f" ] && encrypt_or_delete "$f" "$(basename "$f" .sqlite | sed 's/^backup-//')"
done
for d in /var/backups/eco-2*; do
  [ -d "$d" ] && encrypt_or_delete "$d" "pasta"
done
chmod 600 "$BK"/* 2>/dev/null || true
ls -la "$BK"

say "5. Registros do sistema por até 30 dias"
install -d -m 755 /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/huddle.conf <<'EOF'
[Journal]
MaxRetentionSec=30day
EOF
systemctl restart systemd-journald
journalctl --vacuum-time=30d >/dev/null 2>&1 || true

say "Pronto"
echo "Reinicie o app para usar a chave: sudo systemctl restart eco"
echo "Copie /etc/eco/data.key e /etc/eco/backup.key para um lugar seguro fora do servidor."
