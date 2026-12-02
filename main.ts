// =========================================================
// main.ts — Unified Master Game Loop (Game B)
// =========================================================

let prevFrameMs = game.runtime()

game.onUpdate(function () {
    let now = game.runtime()
    let dt = Math.min(0.05, (now - prevFrameMs) / 1000)
    if (dt <= 0) dt = 0.033
    prevFrameMs = now

    // 1. Consent & Game B Console Telemetry
    BathysphereAnalytics.update(now)

    // 2. Screen State & Pause Lock
    BathysphereIntro.update()

    // 3. Active Gameplay Physics, HUD, Map & Tactical Sonar
    if (BathysphereAnalytics.uiState == "NONE" && BathysphereIntro.screenState == "PLAY") {
        BathysphereMovement.update(dt)
        BathysphereHUD.update(now)
        BathysphereMap.updatePickups()
        BathysphereSonar.update()
    }
})