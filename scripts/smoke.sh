#!/usr/bin/env bash
# Confere as páginas e a API com o TENET ligado. Precisa de ao menos uma vaga pronta; ela volta ao estado original.
P=$(mktemp); trap 'rm -f "$P"' EXIT
B=http://127.0.0.1:3777
H='X-Tenet: 1'
pass=0; fail=0
chk(){ if [ "$2" = "$3" ]; then echo "OK   $1"; pass=$((pass+1)); else echo "FALHA $1 (esperado $3, veio $2)"; fail=$((fail+1)); fi; }
code(){ curl -s -o /dev/null -w "%{http_code}" "$@"; }
J=$(curl -s -H "$H" "$B/api/jobs?status=pronta&order=score&limit=1" | python3 -c "import json,sys;print(json.load(sys.stdin)[0]['id'])")
for p in / /fila /vagas /vagas/$J /emails /empresas /perfil /config /icon.svg; do chk "página $p" $(code $B$p) 200; done
for p in status jobs "jobs?status=pronta&order=score" jobs/$J emails companies profile settings; do chk "api $p" $(code -H "$H" "$B/api/$p") 200; done
chk "proteção contra outro endereço (Host)" $(code -H "Host: evil.example" -H "$H" "$B/api/profile") 403
chk "proteção sem cabeçalho X-Tenet" $(code "$B/api/profile") 403
chk "pdf da vaga" "$(curl -s -H "$H" -o /dev/null -w '%{content_type}' $B/api/jobs/$J/pdf)" application/pdf
chk "mudar etapa (pronta→aplicada)" $(code -X PATCH -H "$H" -H 'content-type: application/json' -d '{"status":"aplicada"}' $B/api/jobs/$J) 200
chk "etapa gravada" $(curl -s -H "$H" $B/api/jobs/$J | python3 -c "import json,sys;print(json.load(sys.stdin)['job']['status'])") aplicada
code -X PATCH -H "$H" -H 'content-type: application/json' -d '{"status":"pronta"}' $B/api/jobs/$J >/dev/null
chk "voltar etapa" $(curl -s -H "$H" $B/api/jobs/$J | python3 -c "import json,sys;print(json.load(sys.stdin)['job']['status'])") pronta
I=$(curl -s -H "$H" $B/api/settings | python3 -c "import json,sys;print(json.load(sys.stdin)['intervalHours'])")
chk "salvar ajuste" $(code -X PATCH -H "$H" -H 'content-type: application/json' -d "{\"intervalHours\":$I}" $B/api/settings) 200
chk "extensão: vaga aberta" $(code -X POST -H "$H" -H 'content-type: application/json' -d "{\"jobId\":$J}" $B/api/ext/opened) 200
chk "extensão: dados da vaga" $(code -H "$H" $B/api/ext/job/$J) 200
code -X PATCH -H "$H" -H 'content-type: application/json' -d '{"status":"pronta"}' $B/api/jobs/$J >/dev/null
chk "extensão: vaga encerrada sai da fila" $(code -X POST -H "$H" -H 'content-type: application/json' -d "{\"jobId\":$J}" $B/api/ext/closed; curl -s -H "$H" $B/api/jobs/$J | python3 -c "import json,sys;print(json.load(sys.stdin)['job']['status'])") 200arquivada
code -X PATCH -H "$H" -H 'content-type: application/json' -d '{"status":"pronta"}' $B/api/jobs/$J >/dev/null
chk "perfil volta igual ao salvar" $(curl -s -H "$H" $B/api/profile > $P; code -X PUT -H "$H" -H 'content-type: application/json' --data-binary @$P $B/api/profile) 200
echo "== $pass ok, $fail falhas (vaga de teste #$J)"
