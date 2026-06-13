# Dev helper: post a single crafted GSI payload to the local server.
# Usage: .\scripts\post-state.ps1 -Clock 700 -Gold 600 -Items item_quelling_blade,item_phase_boots
param(
  [int]$Clock = 700,
  [int]$Gold = 600,
  [int]$Level = 13,
  [string[]]$Items = @()
)

$slots = @{}
for ($i = 0; $i -lt 9; $i++) {
  $name = if ($i -lt $Items.Count) { $Items[$i] } else { 'empty' }
  $slots["slot$i"] = @{ name = $name }
}
$slots['teleport0'] = @{ name = 'item_tpscroll' }

$body = @{
  auth = @{ token = 'dota2helper-local' }
  provider = @{ name = 'Dota 2'; appid = 570 }
  map = @{
    matchid = 'manual-test'
    game_state = 'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS'
    clock_time = $Clock
    game_time = $Clock + 90
    paused = $false
    win_team = 'none'
    daytime = $true
  }
  hero = @{ id = 8; name = 'npc_dota_hero_juggernaut'; level = $Level; alive = $true }
  player = @{
    name = 'ManualTest'; activity = 'playing'; team_name = 'radiant'
    kills = 4; deaths = 1; assists = 5; last_hits = 120; denies = 10
    gold = $Gold; gold_reliable = 300; gold_unreliable = ($Gold - 300)
    gpm = 480; xpm = 560
  }
  items = $slots
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri 'http://127.0.0.1:53300/gsi' -Method Post -ContentType 'application/json' -Body $body | Out-Null
Write-Host "posted: clock=$Clock gold=$Gold items=$($Items -join ',')"
