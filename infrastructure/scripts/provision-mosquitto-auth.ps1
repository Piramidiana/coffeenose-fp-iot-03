$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root ".env"
$aclPath = Join-Path $root "mosquitto\config\acl.conf"
$volume = "infrastructure_mosquitto_auth"
$image = "eclipse-mosquitto:2.0.22"

if (-not (Test-Path $envPath)) {
    throw "Create infrastructure/.env from .env.example first."
}

$values = @{}
foreach ($line in Get-Content -LiteralPath $envPath) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
        $values[$Matches[1]] = $Matches[2]
    }
}

$accounts = @(
    @{ User = "simulated-phase2-device"; Key = "MQTT_TEST_DEVICE_PASSWORD" },
    @{ User = "simulated-phase2-other-device"; Key = "MQTT_TEST_OTHER_DEVICE_PASSWORD" },
    @{ User = "nodered.ingest"; Key = "MQTT_NODERED_PASSWORD" }
)
foreach ($account in $accounts) {
    $password = $values[$account.Key]
    if (-not $password -or $password -eq "CHANGE_ME") {
        throw "Set $($account.Key) to a unique local secret before provisioning."
    }
}

if (-not (Test-Path $aclPath)) {
    throw "Missing ACL policy: mosquitto/config/acl.conf"
}
if (@(docker volume ls -q) -contains $volume) {
    throw "Volume $volume already exists; refusing to overwrite existing auth state."
}

docker volume create $volume | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Could not create $volume." }

for ($index = 0; $index -lt $accounts.Count; $index++) {
    $account = $accounts[$index]
    $password = $values[$account.Key]
    $promptInput = (($password, $password) -join "`n") + "`n"
    if ($index -eq 0) {
        $promptInput | docker run --rm -i --user 0 `
            --mount "source=$volume,target=/auth" `
            --entrypoint mosquitto_passwd $image `
            -c /auth/password_file $account.User
    } else {
        $promptInput | docker run --rm -i --user 0 `
            --mount "source=$volume,target=/auth" `
            --entrypoint mosquitto_passwd $image `
            /auth/password_file $account.User
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Could not provision hashed account $($account.User). No volume was removed."
    }
}

$aclFullPath = (Resolve-Path -LiteralPath $aclPath).Path
docker run --rm --user 0 `
    --mount "source=$volume,target=/auth" `
    --mount "type=bind,source=$aclFullPath,target=/source-acl.conf,readonly" `
    alpine:3.21 sh -c `
    'cp /source-acl.conf /auth/acl.conf && chown 1883:1883 /auth/password_file /auth/acl.conf && chmod 600 /auth/password_file /auth/acl.conf'
if ($LASTEXITCODE -ne 0) {
    throw "Could not finalize owner/mode and ACL in $volume."
}

$verified = docker run --rm --mount "source=$volume,target=/auth,readonly" `
    --entrypoint sh $image -c `
    'test -s /auth/password_file && test -s /auth/acl.conf && test "$(stat -c %a /auth/password_file)" = 600 && test "$(stat -c %a /auth/acl.conf)" = 600'
if ($LASTEXITCODE -ne 0) {
    throw "Mosquitto auth volume verification failed."
}

Write-Output "Mosquitto auth volume provisioned and permission-checked. Secret values were not displayed."
$values.Clear()
$promptInput = $null
$password = $null
