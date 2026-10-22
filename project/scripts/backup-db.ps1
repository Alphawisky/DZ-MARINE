# Creates a compressed PostgreSQL backup of the linked Supabase database.
#
# Usage (from the project root):
#   $env:SUPABASE_DB_URL = "postgresql://postgres.<ref>:<password>@<host>:5432/postgres?sslmode=require"
#   powershell -ExecutionPolicy Bypass -File scripts/backup-db.ps1
#
# Get the connection string from Supabase Dashboard -> Project Settings -> Database
# -> Connection string (use the session pooler if direct connections are disabled).
# Never commit the connection string or the generated backup files.

param(
  [string]$OutDir = "backups"
)

$ErrorActionPreference = "Stop"

if (-not $env:SUPABASE_DB_URL) {
  Write-Error "SUPABASE_DB_URL is not set. See the header of this script."
  exit 1
}

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
  Write-Error "pg_dump was not found in PATH. Install PostgreSQL client tools first."
  exit 1
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$file = Join-Path $OutDir "dzmarine-$stamp.dump"

& $pgDump.Source `
  --dbname=$env:SUPABASE_DB_URL `
  --format=custom `
  --no-owner `
  --no-privileges `
  --file=$file

if ($LASTEXITCODE -ne 0) {
  throw "pg_dump failed with exit code $LASTEXITCODE"
}

$sizeMb = [math]::Round((Get-Item $file).Length / 1MB, 2)
Write-Host "Backup written: $file ($sizeMb MB)"
Write-Host "Restore with: pg_restore --dbname=<connection-string> --clean --if-exists `"$file`""
