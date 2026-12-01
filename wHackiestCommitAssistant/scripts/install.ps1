param([string]$Repo = ".")
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$env:PYTHONPATH = $RootDir
python -m src.cli install-hook --repo $Repo
