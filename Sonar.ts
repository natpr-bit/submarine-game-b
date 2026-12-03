// =========================================================
// sonar.ts — Directional Forward-Cone Active Sonar (Game B)
// Requires: movement.ts, hud.ts, map.ts, analytics.ts, sound.ts
// =========================================================

namespace BathysphereSonar {
    export interface AbyssalObject {
        worldX: number
        depth: number
        name: string
        points: number
        color: number
        revealed: boolean
        scanned: boolean
        revealTimer: number
        detectedDist: number    // Exact distance (m) recorded when pinged
        isBeacon: boolean
    }

    export let targets: AbyssalObject[] = []
    export let active = false
    let pulseOriginX = 0
    let pulseOriginDepth = 0
    let pulseDir = 1            // +1 = Facing Right (East), -1 = Facing Left (West)
    let radiusMeters = 0

    // Real-World Directional Cone Parameters
    const MAX_SONAR_RANGE = 450
    const PULSE_SPEED = 12
    // Cone half-angle (~38 deg): |dy| <= |dx| * 0.78 (fast ratio check, no atan2 needed)
    const CONE_SLOPE = 0.78
    const CONE_HALF_RAD = 0.66  // ~38 degrees in radians for arc rendering

    // Game B Tactical Sonar Energy & Cooldown
    const SONAR_O2_COST = 3
    const SONAR_COOLDOWN_FRAMES = 105 // 3.5 seconds at 30fps
    let cooldown = 0

    // Contact Alarm & Distance Readouts
    let bannerText = ""
    let bannerColor = 7
    let bannerTimer = 0
    let contactReadout = ""
    let contactTimer = 0
    let alarmFlashTimer = 0

    export let scannedCount = 0
    export let beaconScanned = false
    let prevSpacePressed = false

    // Fast two-tone acoustic contact alarm (non-blocking)
    function triggerContactAlarm(distMeters: number, isBeacon: boolean) {
        alarmFlashTimer = 18
        if (!BathysphereSound.muted) {
            // High-pitched sonar target-lock ping
            music.playTone(isBeacon ? 1568 : 1318, 65)
        }
    }

    export function reset() {
        targets = []
        active = false
        radiusMeters = 0
        cooldown = 0
        bannerTimer = 0
        contactTimer = 0
        alarmFlashTimer = 0
        scannedCount = 0
        beaconScanned = false

        const catalog = [
            { name: "ANCIENT AMPHORA", pts: 150, col: 4 },
            { name: "THERMAL VENT", pts: 200, col: 2 },
            { name: "SUNKEN DRONE", pts: 250, col: 9 },
            { name: "GIANT ISOPOD", pts: 300, col: 10 },
            { name: "METEORITE CORE", pts: 400, col: 5 },
            { name: "ABYSSAL RELIC", pts: 500, col: 7 }
        ]

        for (let i = 0; i < 10; i++) {
            let item = catalog[randint(0, catalog.length - 1)]
            let minD = 250 + i * 310
            let maxD = Math.min(3450, minD + 260)
            targets.push({
                worldX: randint(-420, 420),
                depth: randint(minD, maxD),
                name: item.name,
                points: item.pts,
                color: item.col,
                revealed: false,
                scanned: false,
                revealTimer: 0,
                detectedDist: 0,
                isBeacon: false
            })
        }

        // Final Mission Objective on the 3,600m Seafloor
        targets.push({
            worldX: randint(-240, 240),
            depth: 3585,
            name: "RESEARCH BEACON",
            points: 1000,
            color: 7,
            revealed: false,
            scanned: false,
            revealTimer: 0,
            detectedDist: 0,
            isBeacon: true
        })
    }

    reset()

    // Trigger Forward-Facing Directional Sonar Cone (-3% O2, 3.5s Cooldown)
    export function ping() {
        if (cooldown > 0) {
            let secsLeft = Math.ceil(cooldown / 30)
            bannerText = "SONAR RECHARGING (" + secsLeft + "s)"
            bannerColor = 4
            bannerTimer = 25
            return
        }

        if (BathysphereMovement.subDepth > 2 && BathysphereHUD.o2 <= SONAR_O2_COST + 1) {
            bannerText = "LOW O2: SONAR LOCKED!"
            bannerColor = 2
            bannerTimer = 45
            return
        }

        if (BathysphereMovement.subDepth > 2) {
            BathysphereHUD.consumeO2(SONAR_O2_COST)
        }

        active = true
        pulseOriginX = BathysphereMovement.subX
        pulseOriginDepth = BathysphereMovement.subDepth
        pulseDir = BathysphereMovement.facingRight ? 1 : -1
        radiusMeters = 10
        cooldown = SONAR_COOLDOWN_FRAMES

        // Clear previous contact readout until the new beam hits something
        contactReadout = "SWEEPING " + (pulseDir > 0 ? "EAST >" : "< WEST")
        contactTimer = 45

        BathysphereSound.playSonarPing()
        BathysphereAnalytics.recordSonarPing()
    }

    export function update() {
        let spaceNow = controller.A.isPressed()
        if (spaceNow && !prevSpacePressed && BathysphereIntro.screenState == "PLAY") {
            ping()
        }
        prevSpacePressed = spaceNow

        if (cooldown > 0) cooldown--
        if (bannerTimer > 0) bannerTimer--
        if (contactTimer > 0) contactTimer--
        if (alarmFlashTimer > 0) alarmFlashTimer--

        // 1. Expand Directional Sonar Cone & Check Cone Intersection
        if (active) {
            radiusMeters += PULSE_SPEED
            let minR = Math.max(0, radiusMeters - (PULSE_SPEED + 14))
            let maxR = radiusMeters + (PULSE_SPEED + 14)
            let minRSq = minR * minR
            let maxRSq = maxR * maxR

            let closestHitDist = 999999
            let closestHitObj: AbyssalObject = null

            for (let i = 0; i < targets.length; i++) {
                let obj = targets[i]
                if (obj.scanned) continue

                let dx = obj.worldX - pulseOriginX
                let dy = obj.depth - pulseOriginDepth

                // Must be in front of the submarine's facing direction
                let forwardDist = dx * pulseDir
                if (forwardDist <= 0) continue

                // Must fall inside the forward sonar cone angle (|dy| <= forwardDist * CONE_SLOPE)
                if (Math.abs(dy) > forwardDist * CONE_SLOPE) continue

                // Must intersect the expanding wavefront ring
                let distSq = dx * dx + dy * dy
                if (distSq >= minRSq && distSq <= maxRSq) {
                    let exactDist = Math.round(Math.sqrt(distSq))
                    obj.revealed = true
                    obj.revealTimer = 210 // Stays visible for 7 seconds
                    obj.detectedDist = exactDist

                    if (exactDist < closestHitDist) {
                        closestHitDist = exactDist
                        closestHitObj = obj
                    }
                }
            }

            // Trigger Alarm & Distance Readout when the beam detects an object!
            if (closestHitObj != null) {
                triggerContactAlarm(closestHitDist, closestHitObj.isBeacon)
                let dirTag = pulseDir > 0 ? "E" : "W"
                let label = closestHitObj.isBeacon ? "BEACON" : "CONTACT"
                contactReadout = "ALARM! " + label + " " + closestHitDist + "m " + dirTag
                contactTimer = 150
            }

            if (radiusMeters >= MAX_SONAR_RANGE) {
                active = false
            }
        }

        // 2. Direct Hull Proximity & Scanning
        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (obj.revealTimer > 0) {
                obj.revealTimer--
                // Live-update distance to submarine while blip is active on screen
                let dxLive = obj.worldX - subX
                let dyLive = obj.depth - subDepth
                obj.detectedDist = Math.round(Math.sqrt(dxLive * dxLive + dyLive * dyLive))
            }
            if (obj.scanned) continue

            let dx = Math.abs(subX - obj.worldX)
            let dy = Math.abs(subDepth - obj.depth)

            if (dx < 26 && dy < 24 && !obj.revealed) {
                obj.revealed = true
                obj.revealTimer = 90
                obj.detectedDist = Math.round(Math.sqrt(dx * dx + dy * dy))
            }

            if (dx < 16 && dy < 16) {
                obj.scanned = true
                obj.revealed = true
                info.changeScoreBy(obj.points)
                BathysphereSound.playScanComplete(obj.isBeacon)
                if (obj.isBeacon) {
                    beaconScanned = true
                    bannerText = "BEACON SCANNED! SURFACE!"
                    bannerColor = 7
                } else {
                    scannedCount++
                    bannerText = obj.name + " +" + obj.points
                    bannerColor = obj.color
                }
                bannerTimer = 105
                BathysphereAnalytics.recordTargetScan(obj.isBeacon)
            }
        }
    }

    // --- Render Directional Sonar Cone, Target Blips & Distance Readouts ---
    scene.createRenderable(8, function (target: Image, camera: scene.Camera) {
        if (BathysphereIntro.screenState != "PLAY") return

        // 1. Render Forward-Facing Sonar Cone & Curved Wavefront Arc
        if (active) {
            let cx = BathysphereMap.worldToScreenX(pulseOriginX)
            let cy = BathysphereMap.worldToScreenY(pulseOriginDepth)
            let rPx = Math.max(4, Math.round(radiusMeters * 0.35))
            let ringCol = radiusMeters < 240 ? 7 : (radiusMeters < 360 ? 6 : 8)

            // Draw upper and lower cone boundary rays (approx +/-38 deg)
            let endX = cx + Math.round(pulseDir * rPx * 0.79)
            let endYTop = cy - Math.round(rPx * 0.61)
            let endYBot = cy + Math.round(rPx * 0.61)
            target.drawLine(cx, cy, endX, endYTop, 8)
            target.drawLine(cx, cy, endX, endYBot, 8)

            // Draw curved wavefront arc across the cone opening (9 segments)
            let prevAx = 0
            let prevAy = 0
            for (let s = 0; s <= 8; s++) {
                let a = -CONE_HALF_RAD + (s * (CONE_HALF_RAD * 2)) / 8
                let ax = cx + Math.round(pulseDir * Math.cos(a) * rPx)
                let ay = cy + Math.round(Math.sin(a) * rPx)
                if (s > 0) {
                    target.drawLine(prevAx, prevAy, ax, ay, ringCol)
                    if (rPx > 14) {
                        let innerR = rPx - 5
                        let ix = cx + Math.round(pulseDir * Math.cos(a) * innerR)
                        let iy = cy + Math.round(Math.sin(a) * innerR)
                        target.setPixel(ix, iy, 8)
                    }
                }
                prevAx = ax
                prevAy = ay
            }
        }

        // 2. Render Detected Object Blips + Live Distance Tag (e.g. "142m")
        let blink = Math.idiv(game.runtime(), 120) % 2 == 0
        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (!obj.revealed && !obj.scanned) continue
            let sx = BathysphereMap.worldToScreenX(obj.worldX)
            let sy = BathysphereMap.worldToScreenY(obj.depth)

            if (sx < -12 || sx > 172 || sy < 24 || sy > 110) continue

            if (obj.scanned) {
                target.drawCircle(sx, sy, 3, 7)
                target.setPixel(sx, sy, 1)
            } else if (obj.revealTimer > 0) {
                let col = blink ? obj.color : 1
                target.drawRect(sx - 4, sy - 4, 9, 9, col)
                target.drawLine(sx - 6, sy, sx + 6, sy, col)
                target.drawLine(sx, sy - 6, sx, sy + 6, col)

                // Show target label & exact distance in meters right on the sonar contact
                if (obj.isBeacon) {
                    target.print("BEACON", sx - 16, sy - 11, 7, image.font5)
                }
                let distLabel = obj.detectedDist + "m"
                target.print(distLabel, sx - Math.idiv(distLabel.length * 6, 2), sy + 6, 1, image.font5)
            }
        }

        // 3. Bottom-Right Sonar Contact Alarm & Distance Readout
        if (contactTimer > 0) {
            let alarmCol = (alarmFlashTimer > 0 && blink) ? 2 : 7
            target.print(contactReadout, 157 - contactReadout.length * 6, 102, alarmCol, image.font5)
        }

        // 4. Top Notification Banner
        if (bannerTimer > 0) {
            target.fillRect(10, 25, 140, 11, 15)
            target.drawRect(10, 25, 140, 11, bannerColor)
            target.print(bannerText, 14, 28, bannerColor, image.font5)
        }
    })
}