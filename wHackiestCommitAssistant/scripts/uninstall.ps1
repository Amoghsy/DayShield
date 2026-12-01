param([string]$Repo = ".")
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$env:PYTHONPATH = $RootDir
python -m src.cli uninstall-hook --repo $Repo
