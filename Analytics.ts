// =========================================================
// analytics.ts — Player Consent Screen & Game B Console Telemetry
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts
// =========================================================

namespace BathysphereAnalytics {
    export let uiState = "CONSENT"
    export let consentGiven = false
    export const VERSION_LABEL = "GAME B (TACTICAL SONAR: -3% O2, 3.5s CD)"

    let cursorAllow = true
    let sessionActive = false

    export let runCount = 0
    export let sessionStartMs = 0
    export let survivalSeconds = 0

    export let maxDepthReached = 0
    export let maxPressureMPa = 0
    export let ballastAdjustments = 0
    export let neutralTrimSeconds = 0
    export let lowO2CloseCalls = 0

    export let sonarPingsUsed = 0
    export let relicsScanned = 0
    export let beaconFound = false
    export let avgPingToScanSec = 0
    export let outcome = "IN PROGRESS"

    let prevLeft = false
    let prevRight = false
    let prevUp = false
    let prevDown = false
    let prevA = false
    let prevB = false

    let lastPingTimeMs = -1
    let pingToScanSamples: number[] = []
    let wasInLowO2 = false
    let prevScreenState = "TITLE"

    export function confirmConsent() {
        if (uiState == "CONSENT") {
            consentGiven = cursorAllow
            uiState = "NONE"
            BathysphereSound.playClick(consentGiven)
            console.log("[CONSENT] Player selected: " + (consentGiven ? "ALLOW" : "DECLINE"))
        }
    }

    export function startRun() {
        if (!consentGiven) return

        runCount++
        sessionActive = true
        sessionStartMs = game.runtime()
        survivalSeconds = 0

        maxDepthReached = 0
        maxPressureMPa = 0
        ballastAdjustments = 0
        neutralTrimSeconds = 0
        lowO2CloseCalls = 0

        sonarPingsUsed = 0
        relicsScanned = 0
        beaconFound = false
        avgPingToScanSec = 0
        outcome = "ACTIVE"

        lastPingTimeMs = -1
        pingToScanSamples = []
        wasInLowO2 = false

        console.log("=== BATHYSPHERE RUN #" + runCount + " [" + VERSION_LABEL + "] STARTED ===")
    }

    export function recordSonarPing() {
        if (!consentGiven || !sessionActive) return
        sonarPingsUsed++
        lastPingTimeMs = game.runtime()
    }

    export function recordTargetScan(isBeacon: boolean) {
        if (!consentGiven || !sessionActive) return
        relicsScanned = BathysphereSonar.scannedCount
        beaconFound = BathysphereSonar.beaconScanned

        let latencyStr = ""
        if (lastPingTimeMs > 0) {
            let latency = (game.runtime() - lastPingTimeMs) / 1000
            if (latency <= 15) {
                pingToScanSamples.push(latency)
                let sum = 0
                for (let i = 0; i < pingToScanSamples.length; i++) sum += pingToScanSamples[i]
                avgPingToScanSec = Math.round((sum / pingToScanSamples.length) * 10) / 10
                latencyStr = " (" + Math.round(latency * 10) / 10 + "s after ping)"
            }
        }
        console.log("[EVENT][GAME B] Target Scanned at " + Math.round(BathysphereMovement.subDepth) + "m" + latencyStr + " | Beacon: " + (isBeacon ? "YES" : "NO"))
    }

    export function printReportToConsole() {
        if (!consentGiven) return
        let totalRelics = Math.max(0, BathysphereSonar.targets.length - 1)
        console.log("==========================================")
        console.log("BATHYSPHERE TELEMETRY (RUN #" + runCount + " | GAME B)")
        console.log("Outcome             : " + outcome)
        console.log("Dive Duration       : " + Math.round(survivalSeconds) + "s")
        console.log("Max Depth / Pressure: " + Math.round(maxDepthReached) + "m (" + maxPressureMPa + " MPa)")
        console.log("Ballast Adjustments : " + ballastAdjustments + " moves")
        console.log("Neutral Hover Trim  : " + Math.round(neutralTrimSeconds) + "s")
        console.log("Low-O2 Close Calls  : " + lowO2CloseCalls)
        console.log("Sonar Pings Fired   : " + sonarPingsUsed + " (O2 spent: " + (sonarPingsUsed * 3) + "%)")
        console.log("Relics Scanned      : " + relicsScanned + "/" + totalRelics)
        console.log("3600m Beacon Found  : " + (beaconFound ? "YES" : "NO"))
        console.log("Avg Ping->Scan Time : " + avgPingToScanSec + "s")
        console.log("==========================================")
    }

    export function update(now: number) {
        let leftNow = controller.left.isPressed()
        let rightNow = controller.right.isPressed()
        let upNow = controller.up.isPressed()
        let downNow = controller.down.isPressed()
        let aNow = controller.A.isPressed()
        let bNow = controller.B.isPressed()

        if (uiState == "CONSENT") {
            BathysphereIntro.screenState = "TITLE"
            if ((leftNow && !prevLeft) || (upNow && !prevUp)) {
                cursorAllow = true
                BathysphereSound.playClick(true)
            }
            if ((rightNow && !prevRight) || (downNow && !prevDown)) {
                cursorAllow = false
                BathysphereSound.playClick(false)
            }
            if ((bNow && !prevB) || (aNow && !prevA)) {
                confirmConsent()
            }
            prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
            return
        }

        if (BathysphereIntro.screenState == "HELP_1" && rightNow && !prevRight) {
            BathysphereIntro.screenState = "HELP_2"
        } else if (BathysphereIntro.screenState == "HELP_2" && leftNow && !prevLeft) {
            BathysphereIntro.screenState = "HELP_1"
        }

        if (BathysphereIntro.screenState == "PLAY" && prevScreenState != "PLAY") {
            if (!sessionActive) startRun()
        }
        prevScreenState = BathysphereIntro.screenState

        if (consentGiven && BathysphereIntro.screenState == "PLAY") {
            survivalSeconds = (now - sessionStartMs) / 1000

            let depth = BathysphereMovement.subDepth
            if (depth > maxDepthReached) {
                maxDepthReached = depth
                maxPressureMPa = Math.round((depth / 100) * 10) / 10
            }

            if ((upNow && !prevUp) || (downNow && !prevDown)) {
                ballastAdjustments++
            }

            if (Math.abs(BathysphereMovement.ballastWater - 50) <= 3 && depth > 10) {
                neutralTrimSeconds += 0.033
            }

            let currentO2 = BathysphereHUD.o2
            if (currentO2 < 25 && !wasInLowO2) {
                wasInLowO2 = true
                console.log("[EVENT][GAME B] Low-O2 Warning (<25%) at " + Math.round(depth) + "m")
            } else if (currentO2 > 30 && wasInLowO2) {
                lowO2CloseCalls++
                wasInLowO2 = false
                console.log("[EVENT][GAME B] Low-O2 Recovered! Total: " + lowO2CloseCalls)
            }

            if (currentO2 <= 0 && depth > 2 && sessionActive) {
                outcome = "O2 DEPLETED"
                sessionActive = false
                printReportToConsole()
            } else if (BathysphereSonar.beaconScanned && depth <= 3 && sessionActive) {
                outcome = "VICTORY"
                sessionActive = false
                printReportToConsole()
            }
        }

        prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
    }

    scene.createRenderable(30, function (target: Image, camera: scene.Camera) {
        if (uiState != "CONSENT") return

        target.fillRect(0, 0, 160, 120, 15)
        target.drawRect(3, 3, 154, 114, 6)

        target.fillRect(3, 3, 154, 14, 8)
        target.print("DATA & RESEARCH CONSENT", 11, 7, 5, image.font5)

        target.print("MAY WE COLLECT ANONYMOUS", 8, 23, 1, image.font5)
        target.print("GAMEPLAY DATA TO IMPROVE", 8, 31, 1, image.font5)
        target.print("THIS SIMULATOR?", 8, 39, 1, image.font5)

        target.print("WE TRACK ONLY:", 8, 51, 6, image.font5)
        target.print("- DIVE DEPTH & BALLAST", 8, 60, 9, image.font5)
        target.print("- SONAR PINGS & SCANS", 8, 68, 7, image.font5)
        target.print("- O2 SURVIVAL TIME", 8, 76, 4, image.font5)

        let allowFill = cursorAllow ? 7 : 12
        let allowBorder = cursorAllow ? 1 : 7
        target.fillRect(14, 89, 58, 14, allowFill)
        target.drawRect(14, 89, 58, 14, allowBorder)
        target.print("ALLOW", 28, 93, cursorAllow ? 15 : 7, image.font5)

        let declineFill = !cursorAllow ? 2 : 12
        let declineBorder = !cursorAllow ? 1 : 2
        target.fillRect(88, 89, 58, 14, declineFill)
        target.drawRect(88, 89, 58, 14, declineBorder)
        target.print("DECLINE", 96, 93, !cursorAllow ? 1 : 2, image.font5)

        target.print("[</>] SELECT   [B] CONFIRM", 4, 109, 5, image.font5)
    })
}