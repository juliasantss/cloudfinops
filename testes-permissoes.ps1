param([string]$Base='http://localhost:3000/api/v1',[string]$Email='admin@cloudfinops.local')
$ErrorActionPreference='Stop'
$script:ok=0; $script:fail=0
function Api($method,$route,$token,$body) {
  $p=@{Uri="$Base$route";Method=$method;UseBasicParsing=$true;ErrorAction='Stop';TimeoutSec=30}
  if($token){$p.Headers=@{Authorization="Bearer $token"}}
  if($null -ne $body){$p.ContentType='application/json; charset=utf-8';$p.Body=[Text.Encoding]::UTF8.GetBytes(($body|ConvertTo-Json -Depth 8 -Compress))}
  try {$r=Invoke-WebRequest @p; $data=$null; if($r.Content){$data=ConvertFrom-Json -InputObject $r.Content}; return [pscustomobject]@{Status=[int]$r.StatusCode;Data=$data}}
  catch {if($_.Exception.Response){return [pscustomobject]@{Status=[int]$_.Exception.Response.StatusCode;Data=$null}};throw}
}
function Check($name,$expected,$actual){
 if($expected -eq $actual){$script:ok++;Write-Host "[PASSOU] $name" -ForegroundColor Green}else{$script:fail++;Write-Host "[FALHOU] $name - esperado: $expected; obtido: $actual" -ForegroundColor Red}
}
function Profiles($r,$expected){return (($r.Status -eq 200) -and ((@($r.Data.allowedProfiles | Sort-Object) -join ',') -eq (@($expected | Sort-Object) -join ',')))}
$secure=Read-Host 'Senha do administrador' -AsSecureString
$cred=New-Object System.Management.Automation.PSCredential($Email,$secure)
$id=$null;$admin=$null;$cleanup=$true
try {
 Write-Host 'CloudFinOps - testes de usuarios e permissoes'
 $r=Api POST '/auth/login' $null @{email=$Email;password=$cred.GetNetworkCredential().Password}
 Check 'Login administrativo' 200 $r.Status
 if($r.Status -ne 200){throw 'Login falhou. Confira a senha ou o limite de tentativas.'}
 $admin=$r.Data.accessToken;$adminId=$r.Data.user.id
 if($r.Data.user.role -ne 'ADMIN'){throw 'A conta informada nao e ADMIN.'}
 $mail='teste-permissoes-'+[guid]::NewGuid().ToString('N')+'@example.com'
 $password='Teste9!'+[guid]::NewGuid().ToString('N')
 $r=Api POST '/auth/register' $null @{name='Teste automatico de permissoes';email=$mail;password=$password}
 Check 'Cadastro de usuario de teste' 201 $r.Status
 if($r.Status -ne 201){throw 'Cadastro falhou.'}
 $id=$r.Data.user.id;$viewer=$r.Data.accessToken;$route="/users/$id"
 Check 'Novo usuario VIEWER' 'VIEWER' $r.Data.user.role
 $r=Api GET '/users' $admin $null
 Check 'ADMIN lista usuarios' 200 $r.Status
 Check 'Usuario criado aparece na lista' $true ([bool](@($r.Data | Where-Object {$_.id -eq $id}).Count -gt 0))
 Check 'VIEWER nao lista usuarios' 403 (Api GET '/users' $viewer $null).Status
 Check 'Sem token nao lista usuarios' 401 (Api GET '/users' $null $null).Status
 Check 'VIEWER nao altera as proprias permissoes' 403 (Api PATCH $route $viewer @{role='ADMIN'}).Status
 Check 'ADMIN nao altera o proprio acesso' 403 (Api PATCH "/users/$adminId" $admin @{role='VIEWER'}).Status
 $r=Api PATCH $route $admin @{allowedProfiles=@('EXECUTIVE','FINOPS','ENGINEERING');active=$true}
 Check 'ADMIN atribui tres perfis' $true (Profiles $r @('EXECUTIVE','FINOPS','ENGINEERING'))
 $r=Api GET '/auth/me' $viewer $null
 Check 'Tres perfis aparecem na sessao do usuario' $true (Profiles $r @('EXECUTIVE','FINOPS','ENGINEERING'))
 foreach($profile in @('EXECUTIVE','FINOPS','ENGINEERING')){
  $r=Api PATCH '/auth/me/profile' $viewer @{profile=$profile}
  Check "Usuario seleciona $profile" $true ($r.Status -eq 200 -and $r.Data.profile -eq $profile)
 }
 $r=Api PATCH $route $admin @{allowedProfiles=@('EXECUTIVE','FINOPS')}
 Check 'ADMIN exclui Engenharia' $true (Profiles $r @('EXECUTIVE','FINOPS'))
 $r=Api GET '/auth/me' $viewer $null
 Check 'Engenharia desaparece da sessao' $true (Profiles $r @('EXECUTIVE','FINOPS'))
 Check 'Perfil ativo continua autorizado' $true ($r.Status -eq 200 -and $r.Data.profile -in @('EXECUTIVE','FINOPS'))
 Check 'API recusa perfil revogado' 403 (Api PATCH '/auth/me/profile' $viewer @{profile='ENGINEERING'}).Status
 Check 'API recusa perfil invalido' 400 (Api PATCH $route $admin @{allowedProfiles=@('INVALIDO')}).Status
 $r=Api POST '/auth/login' $null @{email=$mail;password=$password}
 Check 'Permissoes persistem em novo login' $true ($r.Status -eq 200 -and ((@($r.Data.user.allowedProfiles | Sort-Object) -join ',') -eq 'EXECUTIVE,FINOPS'))
 $r=Api PATCH $route $admin @{role='ANALYST'}
 Check 'ADMIN atribui papel ANALYST' $true ($r.Status -eq 200 -and $r.Data.role -eq 'ANALYST')
 $r=Api PATCH $route $admin @{role='VIEWER'}
 Check 'ADMIN revoga papel elevado' $true ($r.Status -eq 200 -and $r.Data.role -eq 'VIEWER')
 $r=Api PATCH $route $admin @{allowedProfiles=@()}
 Check 'Excluir todos os perfis bloqueia conta' $true ($r.Status -eq 200 -and @($r.Data.allowedProfiles).Count -eq 0 -and $r.Data.active -eq $false)
 Check 'Token anterior perde acesso' 401 (Api GET '/auth/me' $viewer $null).Status
 Check 'Conta bloqueada nao faz login' 401 (Api POST '/auth/login' $null @{email=$mail;password=$password}).Status
 $r=Api PATCH $route $admin @{allowedProfiles=@('FINOPS');active=$true}
 Check 'ADMIN reativa conta' $true ($r.Status -eq 200 -and $r.Data.active -eq $true)
 $r=Api POST '/auth/login' $null @{email=$mail;password=$password}
 Check 'Conta reativada consegue login' 200 $r.Status
} catch { $script:fail++;Write-Host "[FALHOU] Execucao interrompida: $($_.Exception.Message)" -ForegroundColor Red }
finally {
 if($id -and $admin){try{$r=Api PATCH "/users/$id" $admin @{role='VIEWER';allowedProfiles=@();active=$false};Check 'Conta de teste desativada ao finalizar' 200 $r.Status}catch{$script:fail++;Write-Warning 'Nao foi possivel desativar a conta de teste.'};Write-Host "Conta de teste mantida no banco: $mail"}
}
Write-Host "============================================================"
Write-Host "$script:ok/$($script:ok+$script:fail) passaram - $script:fail falharam"
if($script:fail -gt 0){exit 1};exit 0
