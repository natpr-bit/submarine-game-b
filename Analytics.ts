// =========================================================
// analytics.ts — Unified Version A & B Consent & Telemetry
// Tracks all 10 A/B evaluation metrics + cumulative A vs B averages
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts, sound.ts
// =========================================================

namespace BathysphereAnalytics {
    // UI States: "CONSENT" -> "VARIANT" -> "NONE"
    export let uiState = "CONSENT"
    export let consentGiven = false
    export let variant = "B"        // "A" = Control, "B" = Tactical
    export let autoAlternate = false

    let cursorAllow = true
    let variantCursor = 1           // 0 = Version A, 1 = Version B, 2 = Auto A/B
    let sessionActive = false

    // --- Single-Run Tracked Metrics (All 10 Evaluation Fields) ---
    export let runCount = 0
    export let sessionStartMs = 0
    export let survivalSeconds = 0
    export let maxDepthReached = 0
    export let maxPressureMPa = 0
    export let ballastAdjustments = 0
    export let neutralTrimSeconds = 0
    export let lowO2CloseCalls = 0
    export let sonarPingsUsed = 0
    export let sonarO2Spent = 0
    export let relicsScanned = 0
    export let beaconFound = false
    export let avgPingToScanSec = 0
    export let outcome = "IN PROGRESS"

    // --- Cumulative Multi-Run Totals for Version A vs. Version B ---
    interface VariantStats {
        runs: number
        victories: number
        totalDurationSec: number
        peakDepthM: number
        peakPressureMPa: number
        totalBallastMoves: number
        totalHoverTrimSec: number
        totalLowO2Calls: number
        totalSonarPings: number
        totalSonarO2Spent: number
        totalRelicsScanned: number
        beaconFinds: number
        pingLatencySum: number
        pingLatencySamples: number
    }

    let statsA: VariantStats = {
        runs: 0, victories: 0, totalDurationSec: 0, peakDepthM: 0, peakPressureMPa: 0,
        totalBallastMoves: 0, totalHoverTrimSec: 0, totalLowO2Calls: 0, totalSonarPings: 0,
        totalSonarO2Spent: 0, totalRelicsScanned: 0, beaconFinds: 0, pingLatencySum: 0, pingLatencySamples: 0
    }

    let statsB: VariantStats = {
        runs: 0, victories: 0, totalDurationSec: 0, peakDepthM: 0, peakPressureMPa: 0,
        totalBallastMoves: 0, totalHoverTrimSec: 0, totalLowO2Calls: 0, totalSonarPings: 0,
        totalSonarO2Spent: 0, totalRelicsScanned: 0, beaconFinds: 0, pingLatencySum: 0, pingLatencySamples: 0
    }

    // Input edge detection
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

    function round1(val: number): number {
        return Math.round(val * 10) / 10
    }

    export function confirmConsent() {
        if (uiState == "CONSENT") {
            consentGiven = cursorAllow
            uiState = "VARIANT"
            BathysphereSound.playClick(consentGiven)
            console.log("[CONSENT] Player selected: " + (consentGiven ? "ALLOW" : "DECLINE"))
        } else if (uiState == "VARIANT") {
            if (variantCursor == 0) {
                variant = "A"
                autoAlternate = false
            } else if (variantCursor == 1) {
                variant = "B"
                autoAlternate = false
            } else {
                variant = "A"
                autoAlternate = true
            }
            uiState = "NONE"
            BathysphereSound.playClick(true)
            console.log("[CONFIG] Active Build: " + (autoAlternate ? "AUTO A/B" : "VERSION " + variant))
        }
    }

    export function startRun() {
        if (autoAlternate && runCount > 0) {
            variant = variant == "A" ? "B" : "A"
        }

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
        sonarO2Spent = 0
        relicsScanned = 0
        beaconFound = false
        avgPingToScanSec = 0
        outcome = "ACTIVE"

        lastPingTimeMs = -1
        pingToScanSamples = []
        wasInLowO2 = false

        if (consentGiven) {
            let label = variant == "A"
                ? "VERSION A (CONTROL: FREE SONAR, 1.0s CD)"
                : "VERSION B (TACTICAL: -3% O2, 3.5s CD, SE/S/SW CONE)"
            console.log("=== BATHYSPHERE RUN #" + runCount + " [" + label + "] STARTED ===")
        }
    }

    export function recordSonarPing() {
        if (!sessionActive) return
        sonarPingsUsed++
        if (variant == "B" && BathysphereMovement.subDepth > 2) {
            sonarO2Spent += 3
        }
        lastPingTimeMs = game.runtime()
    }

    export function recordTargetScan(isBeacon: boolean) {
        if (!sessionActive) return
        relicsScanned = BathysphereSonar.scannedCount
        beaconFound = BathysphereSonar.beaconScanned

        let latencyStr = ""
        if (lastPingTimeMs > 0) {
            let latency = (game.runtime() - lastPingTimeMs) / 1000
            if (latency <= 15) {
                pingToScanSamples.push(latency)
                let sum = 0
                for (let i = 0; i < pingToScanSamples.length; i++) sum += pingToScanSamples[i]
                avgPingToScanSec = round1(sum / pingToScanSamples.length)
                latencyStr = " (" + round1(latency) + "s after ping)"
            }
        }

        if (consentGiven) {
            console.log("[EVENT][V-" + variant + "] Scanned at " + Math.round(BathysphereMovement.subDepth) + "m" + latencyStr + " | Beacon: " + (isBeacon ? "YES" : "NO"))
        }
    }

    function commitRunToAggregate() {
        let s = variant == "A" ? statsA : statsB
        s.runs++
        if (outcome == "VICTORY") s.victories++
        s.totalDurationSec += survivalSeconds
        if (maxDepthReached > s.peakDepthM) {
            s.peakDepthM = maxDepthReached
            s.peakPressureMPa = maxPressureMPa
        }
        s.totalBallastMoves += ballastAdjustments
        s.totalHoverTrimSec += neutralTrimSeconds
        s.totalLowO2Calls += lowO2CloseCalls
        s.totalSonarPings += sonarPingsUsed
        s.totalSonarO2Spent += sonarO2Spent
        s.totalRelicsScanned += relicsScanned
        if (beaconFound) s.beaconFinds++
        for (let i = 0; i < pingToScanSamples.length; i++) {
            s.pingLatencySum += pingToScanSamples[i]
            s.pingLatencySamples++
        }
    }

    function formatVariantSummary(tag: string, s: VariantStats): string {
        if (s.runs == 0) return tag + ": No runs recorded yet"
        let winPct = Math.round((s.victories / s.runs) * 100)
        let avgDur = Math.round(s.totalDurationSec / s.runs)
        let avgBal = round1(s.totalBallastMoves / s.runs)
        let avgTrim = round1(s.totalHoverTrimSec / s.runs)
        let avgO2Calls = round1(s.totalLowO2Calls / s.runs)
        let avgPings = round1(s.totalSonarPings / s.runs)
        let avgO2Spent = Math.round(s.totalSonarO2Spent / s.runs)
        let avgRelics = round1(s.totalRelicsScanned / s.runs)
        let beaconPct = Math.round((s.beaconFinds / s.runs) * 100)
        let avgLat = s.pingLatencySamples > 0 ? round1(s.pingLatencySum / s.pingLatencySamples) : 0

        return tag + " (N=" + s.runs + ") | Win:" + winPct + "% | Dur:" + avgDur + "s | Peak:" +
            Math.round(s.peakDepthM) + "m(" + s.peakPressureMPa + "MPa) | Bal:" + avgBal +
            " | Trim:" + avgTrim + "s | CloseO2:" + avgO2Calls + " | Pings:" + avgPings +
            "(" + avgO2Spent + "%O2) | Relics:" + avgRelics + "/10 | Beacon:" + beaconPct + "% | Lat:" + avgLat + "s"
    }

    export function printReportToConsole() {
        if (!consentGiven) return
        let totalRelics = Math.max(0, BathysphereSonar.targets.length - 1)
        console.log("==================================================")
        console.log("RUN #" + runCount + " REPORT [VERSION " + variant + "]")
        console.log("1. Outcome                 : " + outcome)
        console.log("2. Dive Duration           : " + Math.round(survivalSeconds) + "s")
        console.log("3. Max Depth / Pressure    : " + Math.round(maxDepthReached) + "m (" + maxPressureMPa + " MPa)")
        console.log("4. Ballast Adjustments     : " + ballastAdjustments + " moves")
        console.log("5. Neutral Hover Trim      : " + round1(neutralTrimSeconds) + "s")
        console.log("6. Low-O2 Close Calls      : " + lowO2CloseCalls)
        console.log("7. Sonar Pings Fired       : " + sonarPingsUsed + " (O2 spent: " + sonarO2Spent + "%)")
        console.log("8. Relics Scanned          : " + relicsScanned + "/" + totalRelics)
        console.log("9. 3,600m Beacon Found     : " + (beaconFound ? "YES" : "NO"))
        console.log("10. Avg Ping->Scan Latency : " + avgPingToScanSec + "s")
        console.log("--------------------------------------------------")
        console.log("CUMULATIVE A/B COMPARISON:")
        console.log(formatVariantSummary("VER A", statsA))
        console.log(formatVariantSummary("VER B", statsB))
        console.log("==================================================")
    }

    export function update(now: number, dt: number = 0.033) {
        let leftNow = controller.left.isPressed()
        let rightNow = controller.right.isPressed()
        let upNow = controller.up.isPressed()
        let downNow = controller.down.isPressed()
        let aNow = controller.A.isPressed()
        let bNow = controller.B.isPressed()

        // 1. Startup Consent Screen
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

        // 2. Startup Variant Selector (Version A vs Version B vs Auto A/B)
        if (uiState == "VARIANT") {
            BathysphereIntro.screenState = "TITLE"
            if ((leftNow && !prevLeft) || (upNow && !prevUp)) {
                variantCursor = (variantCursor + 2) % 3
                BathysphereSound.playClick(true)
            }
            if ((rightNow && !prevRight) || (downNow && !prevDown)) {
                variantCursor = (variantCursor + 1) % 3
                BathysphereSound.playClick(false)
            }
            if ((bNow && !prevB) || (aNow && !prevA)) {
                confirmConsent()
            }
            prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
            return
        }

        // Guide Page Arrow Support
        if (BathysphereIntro.screenState == "HELP_1" && rightNow && !prevRight) {
            BathysphereIntro.screenState = "HELP_2"
        } else if (BathysphereIntro.screenState == "HELP_2" && leftNow && !prevLeft) {
            BathysphereIntro.screenState = "HELP_1"
        }

        // Start New Session on Entry to PLAY
        if (BathysphereIntro.screenState == "PLAY" && prevScreenState != "PLAY") {
            if (!sessionActive) startRun()
        }
        prevScreenState = BathysphereIntro.screenState

        // 3. Active Dive Telemetry Sampling (All 10 Metrics)
        if (BathysphereIntro.screenState == "PLAY" && sessionActive) {
            survivalSeconds = (now - sessionStartMs) / 1000

            let depth = BathysphereMovement.subDepth
            if (depth > maxDepthReached) {
                maxDepthReached = depth
                maxPressureMPa = round1(depth / 100)
            }

            if ((upNow && !prevUp) || (downNow && !prevDown)) {
                ballastAdjustments++
            }

            if (Math.abs(BathysphereMovement.ballastWater - 50) <= 3 && depth > 10) {
                neutralTrimSeconds += dt
            }

            let currentO2 = BathysphereHUD.o2
            if (currentO2 < 25 && !wasInLowO2) {
                wasInLowO2 = true
                if (consentGiven) {
                    console.log("[EVENT][V-" + variant + "] Low-O2 Warning (<25%) at " + Math.round(depth) + "m")
                }
            } else if (currentO2 > 30 && wasInLowO2) {
                lowO2CloseCalls++
                wasInLowO2 = false
                if (consentGiven) {
                    console.log("[EVENT][V-" + variant + "] Low-O2 Recovered! Total: " + lowO2CloseCalls)
                }
            }

            // End-of-Run Detection (Victory or O2 Depletion)
            if (currentO2 <= 0 && depth > 2) {
                outcome = "O2 DEPLETED"
                sessionActive = false
                commitRunToAggregate()
                printReportToConsole()
            } else if (BathysphereSonar.beaconScanned && depth <= 3) {
                outcome = "VICTORY"
                sessionActive = false
                commitRunToAggregate()
                printReportToConsole()
            }
        }

        prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
    }

    // --- Render Consent & Version A/B Selection Screens ---
    scene.createRenderable(30, function (target: Image, camera: scene.Camera) {
        if (uiState == "CONSENT") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(3, 3, 154, 114, 6)

            target.fillRect(3, 3, 154, 14, 8)
            target.print("DATA & RESEARCH CONSENT", 11, 7, 5, image.font5)

            target.print("MAY WE COLLECT ANONYMOUS", 8, 23, 1, image.font5)
            target.print("GAMEPLAY DATA TO IMPROVE", 8, 31, 1, image.font5)
            target.print("THIS SIMULATOR?", 8, 39, 1, image.font5)

            target.print("WE TRACK ALL 10 METRICS:", 8, 51, 6, image.font5)
            target.print("- DEPTH, TRIM & BALLAST", 8, 60, 9, image.font5)
            target.print("- SONAR PINGS & LATENCY", 8, 68, 7, image.font5)
            target.print("- O2 SURVIVAL & VICTORY", 8, 76, 4, image.font5)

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
            return
        }

        if (uiState == "VARIANT") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(3, 3, 154, 114, 8)

            target.fillRect(3, 3, 154, 14, 8)
            target.print("SELECT A/B TEST BUILD", 17, 7, 5, image.font5)

            // Option 0: Version A
            let colA = variantCursor == 0 ? 7 : 12
            target.fillRect(10, 24, 140, 22, colA)
            target.drawRect(10, 24, 140, 22, variantCursor == 0 ? 1 : 6)
            target.print("VERSION A (CONTROL)", 15, 27, variantCursor == 0 ? 15 : 6, image.font5)
            target.print("360 SONAR | 0% O2 | 1.0s CD", 15, 36, variantCursor == 0 ? 15 : 1, image.font5)

            // Option 1: Version B
            let colB = variantCursor == 1 ? 7 : 12
            target.fillRect(10, 51, 140, 22, colB)
            target.drawRect(10, 51, 140, 22, variantCursor == 1 ? 1 : 5)
            target.print("VERSION B (TACTICAL)", 15, 54, variantCursor == 1 ? 15 : 5, image.font5)
            target.print("SE/SW CONE | -3% O2 | 3.5s", 15, 63, variantCursor == 1 ? 15 : 1, image.font5)

            // Option 2: Auto Alternate A/B
            let colAuto = variantCursor == 2 ? 7 : 12
            target.fillRect(10, 78, 140, 22, colAuto)
            target.drawRect(10, 78, 140, 22, variantCursor == 2 ? 1 : 9)
            target.print("AUTO A/B ALTERNATING", 15, 81, variantCursor == 2 ? 15 : 9, image.font5)
            target.print("SWITCHES A <-> B EACH DIVE", 15, 90, variantCursor == 2 ? 15 : 1, image.font5)

            target.print("[^/v] CHOOSE   [B] LAUNCH", 8, 108, 5, image.font5)
        }
    })
}