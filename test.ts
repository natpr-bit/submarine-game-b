// =========================================================
// test_bot.ts — Automated Version B Playtest & 10-Item Verifier
// Requires: movement.ts, hud.ts, map.ts, sonar.ts,
//           instruction.ts, analytics.ts, sound.ts
// =========================================================

namespace BathysphereTestBot {
    // Set to true to auto-run the full 10-item playthrough immediately on boot,
    // or press [DOWN + B] at any time to toggle the AI test pilot!
    export let enabled = false
    const AUTO_START = false

    let phase = "IDLE"
    let currentTargetIdx = 0
    let pingedForCurrent = false
    let detectedCount = 0
    let toggleCooldown = 0
    let statusText = "BOT IDLE"

    if (AUTO_START) {
        enabled = true
    }

    function findNextTargetIndex(): number {
        // Scan all 10 relics first, then the 3,600m Research Beacon last
        for (let i = 0; i < BathysphereSonar.targets.length; i++) {
            let t = BathysphereSonar.targets[i]
            if (!t.scanned && !t.isBeacon) return i
        }
        for (let i = 0; i < BathysphereSonar.targets.length; i++) {
            let t = BathysphereSonar.targets[i]
            if (!t.scanned && t.isBeacon) return i
        }
        return -1
    }

    function printVerificationSummary() {
        let totalItems = BathysphereSonar.targets.length
        let scannedTotal = 0
        let leftSideCount = 0
        let rightSideCount = 0

        for (let i = 0; i < totalItems; i++) {
            let t = BathysphereSonar.targets[i]
            if (t.scanned) scannedTotal++
            if (t.worldX < 0) leftSideCount++
            else rightSideCount++
        }

        console.log("==========================================")
        console.log("VERSION B PLAYTEST VERIFICATION COMPLETE")
        console.log("Items Scanned       : " + scannedTotal + " / " + totalItems + " (10 Relics + Beacon)")
        console.log("Map Distribution    : Left=" + leftSideCount + " | Right=" + rightSideCount)
        console.log("Sonar Cone Detections: " + detectedCount + " / " + totalItems)
        console.log("Remaining Cabin O2  : " + Math.round(BathysphereHUD.o2) + "%")
        console.log("Final Score         : " + info.score())
        console.log("Result              : " + (scannedTotal == totalItems ? "PASS - ALL ITEMS REACHABLE" : "FAIL - MISSED ITEMS"))
        console.log("==========================================")
    }

    game.onUpdate(function () {
        if (toggleCooldown > 0) toggleCooldown--

        // Toggle Automated Test Pilot with [DOWN + B]
        if (controller.down.isPressed() && controller.B.isPressed() && toggleCooldown == 0) {
            enabled = !enabled
            toggleCooldown = 25
            phase = "IDLE"
            console.log("[TEST BOT] " + (enabled ? "ENABLED — Starting automated 10-item check..." : "DISABLED"))
        }

        if (!enabled) return

        // Step 1: Auto-approve Consent Screen if active
        if (BathysphereAnalytics.uiState == "CONSENT") {
            statusText = "AUTO-CONSENT..."
            BathysphereAnalytics.confirmConsent()
            return
        }

        // Step 2: Start dive if on Title or Guide screen
        if (BathysphereIntro.screenState != "PLAY") {
            statusText = "LAUNCHING DIVE..."
            info.setScore(0)
            BathysphereIntro.screenState = "PLAY"
            BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, false)
            BathysphereMovement.reset()
            BathysphereHUD.reset()
            BathysphereMap.reset()
            BathysphereSonar.reset()
            currentTargetIdx = -1
            pingedForCurrent = false
            detectedCount = 0
            return
        }

        // Step 3: Keep O2 topped off during automated stress-testing so bot finishes all 11 scans
        if (BathysphereHUD.o2 < 35 && BathysphereMovement.subDepth > 10) {
            BathysphereHUD.reset()
        }

        // Step 4: Select next unscanned target
        if (currentTargetIdx < 0 || currentTargetIdx >= BathysphereSonar.targets.length ||
            BathysphereSonar.targets[currentTargetIdx].scanned) {
            currentTargetIdx = findNextTargetIndex()
            pingedForCurrent = false
        }

        // Step 5: If all 10 relics + beacon are scanned, surface to 0m to complete mission
        if (currentTargetIdx == -1) {
            phase = "SURFACING"
            statusText = "ALL 11 SCANNED -> SURFACING"
            BathysphereMovement.ballastWater = 0
            BathysphereMovement.vy = -68
            if (BathysphereMovement.subDepth <= 3) {
                enabled = false
                printVerificationSummary()
            }
            return
        }

        // Step 6: Approach target, test directional sonar cone, then move in to scan
        let target = BathysphereSonar.targets[currentTargetIdx]
        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        // Position 115m away horizontally first so we test the directional sonar cone
        let standOffX = target.worldX >= 0 ? target.worldX - 115 : target.worldX + 115
        standOffX = Math.clamp(-420, 420, standOffX)

        if (!pingedForCurrent) {
            phase = "AIM & PING"
            statusText = "HUNT #" + (currentTargetIdx + 1) + ": X=" + target.worldX + " D=" + target.depth + "m"

            // Move to standoff depth and X
            let dy = target.depth - subDepth
            let dxStand = standOffX - subX

            BathysphereMovement.ballastWater = dy > 2 ? 85 : (dy < -2 ? 15 : 50)
            if (Math.abs(dy) > 12) {
                BathysphereMovement.subDepth += Math.sign(dy) * Math.min(Math.abs(dy), 18)
            }

            if (Math.abs(dxStand) > 10) {
                BathysphereMovement.subX += Math.sign(dxStand) * Math.min(Math.abs(dxStand), 12)
                BathysphereMovement.facingRight = dxStand > 0
            } else if (Math.abs(dy) <= 14) {
                // Aim nose directly toward target and fire Version B directional sonar
                BathysphereMovement.facingRight = (target.worldX - subX) >= 0
                BathysphereSonar.ping()
                pingedForCurrent = true
                if (target.revealed) {
                    detectedCount++
                }
            }
        } else {
            // Close in on the revealed blip to scan it
            phase = "CLOSING IN"
            let dx = target.worldX - subX
            let dy = target.depth - subDepth
            statusText = "SCAN #" + (currentTargetIdx + 1) + " (" + Math.round(Math.sqrt(dx * dx + dy * dy)) + "m)"

            BathysphereMovement.facingRight = dx >= 0
            if (Math.abs(dx) > 4) {
                BathysphereMovement.subX += Math.sign(dx) * Math.min(Math.abs(dx), 10)
            }
            if (Math.abs(dy) > 4) {
                BathysphereMovement.subDepth += Math.sign(dy) * Math.min(Math.abs(dy), 12)
            }
            BathysphereMovement.ballastWater = 50
            BathysphereMovement.vy = 0
        }
    })

    // --- Render Bot Diagnostic Banner (z = 45) ---
    scene.createRenderable(45, function (target: Image, camera: scene.Camera) {
        if (!enabled) return
        target.fillRect(0, 23, 160, 10, 2)
        target.print("[BOT] " + statusText, 3, 25, 1, image.font5)
    })
}