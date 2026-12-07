# ============================================================
#  CloudFinOps - bateria de testes da API
# ============================================================
#
#  COMO USAR
#
#  1. Em um terminal, deixe o servidor rodando:
#       npm run dev
#
#  2. Em OUTRO terminal, na mesma pasta:
#       .\testes.ps1 -Email seu@email -Senha suaSenha
#
#  Cada teste mostra PASSOU ou FALHOU com o que era esperado.
#  Os testes criam e apagam os proprios dados, entao funcionam
#  inclusive com o banco vazio.
#
#  OBSERVACAO: a API bloqueia 10 tentativas de login falhas a cada
#  15 minutos, e esta bateria gasta 6 por rodada. Rodando duas vezes
#  seguidas voce esbarra no limite. Para zerar o contador, reinicie
#  o servidor - ele e mantido em memoria.
# ============================================================

param(
    [string]$Base  = 'http://localhost:3000/api/v1',
    [string]$Email = 'admin@cloudfinops.local',
    [string]$Senha
)

if (-not $Senha) {
    $Senha = Read-Host "Senha do administrador (a que voce pos em SEED_ADMIN_PASSWORD)"
}

$script:ok = 0
$script:falhou = 0
$script:avisos = @()

# ---------- utilitarios ----------

# Usa Invoke-WebRequest, e nao curl.exe, de proposito.
#
# Ao chamar um programa externo, o PowerShell 5.1 reprocessa a linha de
# comando e come as aspas de dentro de um JSON passado em -d. O corpo
# chegava quebrado no servidor e TODA requisicao com corpo voltava 400,
# mesmo estando correta. O Invoke-WebRequest manda o corpo como string,
# sem passar por linha de comando nenhuma.
function Chamar {
    param($Metodo, $Rota, $Corpo, $Cabecalho, [switch]$SemToken)

    $parametros = @{
        Uri             = "$Base$Rota"
        Method          = $Metodo
        UseBasicParsing = $true
        ErrorAction     = 'Stop'
    }

    if (-not $SemToken -and $Cabecalho) {
        # O cabecalho chega como "Authorization: Bearer xyz" e precisa
        # virar tabela para o Invoke-WebRequest.
        $pedacos = $Cabecalho -split ':\s*', 2
        $parametros.Headers = @{ $pedacos[0] = $pedacos[1] }
    }

    if ($Corpo) {
        # UTF-8 explicito: sem isso o PowerShell 5.1 manda em ISO-8859-1
        # e qualquer acento no corpo chega corrompido.
        $parametros.Body = [System.Text.Encoding]::UTF8.GetBytes($Corpo)
        $parametros.ContentType = 'application/json; charset=utf-8'
    }

    $status = 0
    $json = ''

    try {
        $resposta = Invoke-WebRequest @parametros
        $status = [int]$resposta.StatusCode
        $json = $resposta.Content
    }
    catch {
        # Status 4xx e 5xx chegam como excecao. O corpo do erro fica em
        # lugares diferentes conforme a versao do PowerShell.
        $resp = $_.Exception.Response
        if ($resp) {
            try { $status = [int]$resp.StatusCode } catch { $status = 0 }

            if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
                # PowerShell 6+
                $json = $_.ErrorDetails.Message
            }
            elseif ($resp.GetResponseStream) {
                # PowerShell 5.1
                try {
                    # Nao tentar reposicionar: um stream de rede nao
                    # aceita seek, e a excecao faria perder o corpo.
                    $fluxo = $resp.GetResponseStream()
                    $leitor = New-Object System.IO.StreamReader($fluxo, [System.Text.Encoding]::UTF8)
                    $json = $leitor.ReadToEnd()
                    $leitor.Close()
                } catch { }
            }
        }
    }

    $corpoObj = $null
    if ($json -and $json.Trim()) { try { $corpoObj = $json | ConvertFrom-Json } catch { } }

    [PSCustomObject]@{ Status = $status; Corpo = $corpoObj; Texto = $json }
}

function Verificar {
    param($Nome, $Esperado, $Obtido, $Detalhe)

    $passou = $Esperado -eq $Obtido
    $rotulo = if ($passou) { 'PASSOU' } else { 'FALHOU' }
    $cor    = if ($passou) { 'Green' }  else { 'Red' }

    $linha = "  [{0}] {1}" -f $rotulo, $Nome
    Write-Host $linha -ForegroundColor $cor
    if (-not $passou) {
        Write-Host "           esperado: $Esperado   obtido: $Obtido" -ForegroundColor DarkGray
        if ($Detalhe) { Write-Host "           $Detalhe" -ForegroundColor DarkGray }
        $script:falhou++
    } else {
        $script:ok++
    }
}

function Secao($titulo) {
    Write-Host ""
    Write-Host "  $titulo" -ForegroundColor Cyan
    Write-Host "  $('-' * $titulo.Length)" -ForegroundColor DarkGray
}

# ---------- 0. servidor no ar ----------

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " CloudFinOps - bateria de testes" -ForegroundColor Cyan
Write-Host " $Base" -ForegroundColor DarkGray
Write-Host "============================================================"

$saude = Chamar GET '/health' -SemToken
if ($saude.Status -ne 200) {
    Write-Host ""
    Write-Host " O servidor nao respondeu em $Base" -ForegroundColor Red
    Write-Host " Rode 'npm run dev' em outro terminal e tente de novo." -ForegroundColor Red
    Write-Host ""
    exit 1
}

# ---------- 0.1 autoverificacao: o corpo chega inteiro? ----------
#
# Antes de julgar a API, confere se o proprio script consegue enviar um
# JSON. Se o corpo chegar quebrado, toda requisicao com corpo falha com
# 400 e o relatorio culparia o servidor por um defeito do script.
$sonda = Chamar POST '/auth/login' '{"email":"sonda@verificacao.local","password":"naoImporta123"}' -SemToken

if ($sonda.Status -eq 429) {
    Write-Host ""
    Write-Host " Limite de tentativas atingido no /auth/login." -ForegroundColor Yellow
    Write-Host " A API bloqueia 10 tentativas falhas a cada 15 minutos -" -ForegroundColor Yellow
    Write-Host " essa protecao e proposital, e esta bateria gasta 6 por rodada." -ForegroundColor Yellow
    Write-Host ""
    Write-Host " Para rodar de novo agora, reinicie o servidor (Ctrl+C e" -ForegroundColor Yellow
    Write-Host " 'npm run dev'): o contador e mantido em memoria." -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

if ($sonda.Corpo.error.code -ne 'INVALID_CREDENTIALS') {
    Write-Host ""
    Write-Host " O corpo JSON nao esta chegando inteiro ao servidor." -ForegroundColor Red
    Write-Host " Esperava INVALID_CREDENTIALS e recebi: $($sonda.Corpo.error.code)" -ForegroundColor Red
    Write-Host " Status: $($sonda.Status)" -ForegroundColor DarkGray
    Write-Host " Resposta: $($sonda.Texto)" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host " Isso e problema deste script, nao da API." -ForegroundColor Yellow
    Write-Host " Mande esta saida para quem te passou o arquivo." -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

Secao 'CRITERIO 1 - Back-end com Express'
Verificar 'GET /health responde 200' 200 $saude.Status

$r404 = Chamar GET '/rota-que-nao-existe' -SemToken
Verificar 'rota inexistente devolve 404' 404 $r404.Status
Verificar 'erro 404 traz codigo NOT_FOUND' 'NOT_FOUND' $r404.Corpo.error.code

$rJson = Chamar POST '/auth/login' '{"email":' -SemToken
Verificar 'JSON malformado devolve 400' 400 $rJson.Status
Verificar 'JSON malformado usa VALIDATION_ERROR' 'VALIDATION_ERROR' $rJson.Corpo.error.code

Secao 'CRITERIO 4 - Cadastro, hashing e papel'

$emailTeste = "teste$(Get-Random)@cloudfinops.local"

$rFraca = Chamar POST '/auth/register' '{"name":"T","email":"nao-e-email","password":"123"}' -SemToken
Verificar 'cadastro com dados ruins devolve 400' 400 $rFraca.Status
Verificar 'erro lista mais de um problema' $true ($rFraca.Corpo.error.details.Count -ge 3) `
    "details veio com $($rFraca.Corpo.error.details.Count) item(ns)"

$corpoNovo = "{""name"":""Usuario de Teste"",""email"":""$emailTeste"",""password"":""senhaForte123""}"
$rNovo = Chamar POST '/auth/register' $corpoNovo -SemToken
Verificar 'cadastro valido devolve 201' 201 $rNovo.Status
Verificar 'novo usuario nasce VIEWER' 'VIEWER' $rNovo.Corpo.user.role
Verificar 'resposta nao contem passwordHash' $false ($rNovo.Texto -match 'passwordHash')
Verificar 'cadastro ja entrega accessToken' $true ($null -ne $rNovo.Corpo.accessToken)

$tokenViewer = $rNovo.Corpo.accessToken
$refreshViewer = $rNovo.Corpo.refreshToken
$hViewer = "Authorization: Bearer $tokenViewer"

$rDup = Chamar POST '/auth/register' $corpoNovo -SemToken
Verificar 'e-mail repetido devolve 409' 409 $rDup.Status
Verificar 'erro de duplicidade usa CONFLICT' 'CONFLICT' $rDup.Corpo.error.code

Secao 'CRITERIO 4 - Login'

$rLogin = Chamar POST '/auth/login' "{""email"":""$Email"",""password"":""$Senha""}" -SemToken
if ($rLogin.Status -eq 429) {
    Write-Host ""
    Write-Host " Limite de tentativas atingido. Reinicie o servidor" -ForegroundColor Yellow
    Write-Host " (Ctrl+C e 'npm run dev') e rode a bateria de novo." -ForegroundColor Yellow
    Write-Host ""
    exit 1
}
if ($rLogin.Status -ne 200) {
    Write-Host ""
    Write-Host " Nao consegui entrar como $Email." -ForegroundColor Red
    Write-Host " Resposta: $($rLogin.Texto)" -ForegroundColor DarkGray
    Write-Host ""
    Write-Host " Confira a senha em SEED_ADMIN_PASSWORD no .env." -ForegroundColor Red
    Write-Host " Se voce trocou a senha depois de semear, rode:" -ForegroundColor Red
    Write-Host "   npm run db:reset" -ForegroundColor Red
    Write-Host " e nao 'db:seed' - a semente usa upsert e nao sobrescreve" -ForegroundColor Red
    Write-Host " a senha de um usuario que ja existe." -ForegroundColor Red
    Write-Host ""
    exit 1
}
Verificar 'login correto devolve 200' 200 $rLogin.Status
Verificar 'login devolve accessToken' $true ($null -ne $rLogin.Corpo.accessToken)
Verificar 'login devolve refreshToken' $true ($null -ne $rLogin.Corpo.refreshToken)

$hAdmin = "Authorization: Bearer $($rLogin.Corpo.accessToken)"

$rSenhaErrada = Chamar POST '/auth/login' "{""email"":""$Email"",""password"":""naoEhEssa123""}" -SemToken
Verificar 'senha errada devolve 401' 401 $rSenhaErrada.Status
Verificar 'senha errada usa INVALID_CREDENTIALS' 'INVALID_CREDENTIALS' $rSenhaErrada.Corpo.error.code

$rInexistente = Chamar POST '/auth/login' '{"email":"ninguem@lugar-nenhum.com","password":"naoEhEssa123"}' -SemToken
Verificar 'e-mail inexistente devolve 401' 401 $rInexistente.Status
Verificar 'mesma mensagem para e-mail e senha errados' `
    $rSenhaErrada.Corpo.error.message $rInexistente.Corpo.error.message

Secao 'CRITERIO 4 - Protecao de rotas'

Verificar 'sem token devolve 401' 401 (Chamar GET '/budgets' -SemToken).Status
Verificar 'token invalido devolve 401' 401 (Chamar GET '/budgets' -Cabecalho 'Authorization: Bearer a.b.c').Status
Verificar 'sem o prefixo Bearer devolve 401' 401 (Chamar GET '/budgets' -Cabecalho "Authorization: $tokenViewer").Status
Verificar 'com token valido devolve 200' 200 (Chamar GET '/budgets' -Cabecalho $hAdmin).Status

Secao 'CRITERIO 4 - Hierarquia de papeis'

$orc = '{"name":"Orcamento de teste","scopeType":"PROVIDER","scopeValue":"AWS","period":"2026-12","amount":1000}'

$rViewerCria = Chamar POST '/budgets' $orc -Cabecalho $hViewer
Verificar 'VIEWER nao cria orcamento (403)' 403 $rViewerCria.Status
Verificar 'recusa por papel usa FORBIDDEN' 'FORBIDDEN' $rViewerCria.Corpo.error.code

$rViewerLe = Chamar GET '/budgets' -Cabecalho $hViewer
Verificar 'VIEWER consegue ler orcamentos' 200 $rViewerLe.Status

$pol = "{""key"":""Teste$(Get-Random)"",""purpose"":""Chave criada pela bateria de testes."",""allowedValues"":[""a""]}"
Verificar 'VIEWER nao cria politica de tag (403)' 403 (Chamar POST '/tag-policies' $pol -Cabecalho $hViewer).Status

Secao 'CRITERIO 3 - Persistencia e CRUD'

$rCria = Chamar POST '/budgets' $orc -Cabecalho $hAdmin
Verificar 'ADMIN cria orcamento (201)' 201 $rCria.Status
$idOrc = $rCria.Corpo.id
Verificar 'orcamento criado tem id' $true ($null -ne $idOrc)
Verificar 'consumido vem calculado, nao enviado' $true ($null -ne $rCria.Corpo.consumed) `
    "consumed = $($rCria.Corpo.consumed) (derivado das cobrancas)"
Verificar 'projecao vem calculada' $true ($null -ne $rCria.Corpo.forecast)

$rLista = Chamar GET '/budgets' -Cabecalho $hAdmin
Verificar 'listagem devolve meta de paginacao' $true ($null -ne $rLista.Corpo.meta.total)

Verificar 'GET por id devolve 200' 200 (Chamar GET "/budgets/$idOrc" -Cabecalho $hAdmin).Status

$rPut = Chamar PUT "/budgets/$idOrc" '{"name":"Orcamento revisado","scopeType":"PROVIDER","scopeValue":"AWS","period":"2026-12","amount":2500,"alertThresholdPct":90}' -Cabecalho $hAdmin
Verificar 'PUT substitui (200)' 200 $rPut.Status
Verificar 'PUT alterou o valor' 2500 $rPut.Corpo.amount

$rPatch = Chamar PATCH "/budgets/$idOrc" '{"amount":1500}' -Cabecalho $hAdmin
Verificar 'PATCH altera so um campo' 1500 $rPatch.Corpo.amount
Verificar 'PATCH preservou o nome' 'Orcamento revisado' $rPatch.Corpo.name

Verificar 'DELETE devolve 204' 204 (Chamar DELETE "/budgets/$idOrc" -Cabecalho $hAdmin).Status
Verificar 'GET do excluido devolve 404' 404 (Chamar GET "/budgets/$idOrc" -Cabecalho $hAdmin).Status

Secao 'CRITERIO 1 - Validacao e tratamento de erros'

$rNeg = Chamar POST '/budgets' '{"name":"Teste negativo","scopeType":"PROVIDER","scopeValue":"AWS","period":"2026-12","amount":-500}' -Cabecalho $hAdmin
Verificar 'valor negativo recusado (400)' 400 $rNeg.Status

$rVazio = Chamar POST '/budgets' '{"name":"So o nome"}' -Cabecalho $hAdmin
Verificar 'campos obrigatorios ausentes (400)' 400 $rVazio.Status
Verificar 'mensagem em portugues' $true ($rVazio.Corpo.error.details[0].message -notmatch '[Rr]equired|Expected|Invalid') `
    "mensagem: $($rVazio.Corpo.error.details[0].message)"

$rUuid = Chamar GET '/budgets/abc' -Cabecalho $hAdmin
Verificar 'id que nao e UUID devolve 400' 400 $rUuid.Status `
    'sem isso o Postgres devolveria erro de conversao'
Verificar 'id invalido nao vira 500' $true ($rUuid.Status -ne 500)

$rSort = Chamar GET '/charges?sort=passwordHash' -Cabecalho $hAdmin
Verificar 'ordenar por campo proibido devolve 400' 400 $rSort.Status
Verificar 'erro de ordenacao lista os campos aceitos' $true `
    ($rSort.Corpo.error.details[0].message -match 'billedCost')

Verificar 'mes em formato errado devolve 400' 400 (Chamar GET '/charges?month=novembro' -Cabecalho $hAdmin).Status
Verificar 'pageSize acima do teto devolve 400' 400 (Chamar GET '/charges?pageSize=5000' -Cabecalho $hAdmin).Status
Verificar 'provedor inexistente devolve 400' 400 (Chamar GET '/charges?provider=ORACLE' -Cabecalho $hAdmin).Status

Secao 'CRITERIO 4 - Rotacao do refresh token'

$rRef1 = Chamar POST '/auth/refresh' "{""refreshToken"":""$refreshViewer""}" -SemToken
Verificar 'refresh valido devolve novo par' 200 $rRef1.Status
Verificar 'veio um accessToken novo' $true ($null -ne $rRef1.Corpo.accessToken)
# Nao se compara o accessToken antigo com o novo: dois JWT emitidos para
# o mesmo usuario dentro do mesmo segundo tem payload identico (o campo
# `iat` tem precisao de segundos), entao sao a mesma string. Quem precisa
# mudar a cada renovacao e o refresh, porque ele fica guardado no banco.
Verificar 'novo refreshToken e diferente do antigo' $true ($rRef1.Corpo.refreshToken -ne $refreshViewer)

$rRef2 = Chamar POST '/auth/refresh' "{""refreshToken"":""$refreshViewer""}" -SemToken
Verificar 'refresh antigo deixa de funcionar (401)' 401 $rRef2.Status `
    'rotacao: cada refresh so pode ser usado uma vez'

Secao 'CRITERIO 5 - Configuracao e segredos'

$envNoGit = (git check-ignore .env 2>$null)
Verificar '.env esta no .gitignore' $true ([bool]$envNoGit)

$temEnvExample = Test-Path '.env.example'
Verificar '.env.example existe para o time' $true $temEnvExample

if (Test-Path '.env') {
    $conteudoEnv = Get-Content '.env' -Raw
    $jwt = [regex]::Match($conteudoEnv, 'JWT_SECRET="([^"]*)"').Groups[1].Value
    $ref = [regex]::Match($conteudoEnv, 'REFRESH_SECRET="([^"]*)"').Groups[1].Value
    Verificar 'JWT_SECRET tem 32+ caracteres' $true ($jwt.Length -ge 32)
    Verificar 'os dois segredos sao diferentes' $true ($jwt -ne $ref -and $jwt -ne '')
}

$rastreados = git ls-files 2>$null
Verificar '.env nao esta versionado' $false ([bool]($rastreados -contains '.env'))

# ---------- resumo ----------

$total = $script:ok + $script:falhou

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
if ($script:falhou -eq 0) {
    Write-Host " $($script:ok)/$total testes passaram" -ForegroundColor Green
} else {
    Write-Host " $($script:ok)/$total passaram - $($script:falhou) falharam" -ForegroundColor Yellow
}
Write-Host "============================================================"
Write-Host ""

if ($script:falhou -gt 0) { exit 1 }
