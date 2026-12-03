// =========================================================
// sonar.ts — Downward SE/S/SW Directional Sonar Cone (Game B)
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
        detectedDist: number
        isBeacon: boolean
    }

    export let targets: AbyssalObject[] = []
    export let active = false
    let pulseOriginX = 0
    let pulseOriginDepth = 0
    let pulseAimX = 0           // -0.35 (SW bias), +0.35 (SE bias)
    let radiusMeters = 0

    // Downward Wide-Angle Bathymetric Cone (covers South, South-East, and South-West)
    const MAX_SONAR_RANGE = 420
    const PULSE_SPEED = 12
    const CONE_HALF_RAD = 0.88  // ~50 deg half-angle (~100 deg total downward sweep)
    const SAFE_WALL_MARGIN = 380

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

    function triggerContactAlarm(isBeacon: boolean) {
        alarmFlashTimer = 18
        if (!BathysphereSound.muted) {
            music.playTone(isBeacon ? 1568 : 1318, 65)
        }
    }

    // Returns compass bearing ("S", "SE", or "SW") from origin to target
    function getSouthBearing(dx: number, dy: number): string {
        if (dx > 28) return "SE"
        if (dx < -28) return "SW"
        return "S"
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
            let minD = 220 + i * 315
            let maxD = Math.min(3450, minD + 260)
            targets.push({
                worldX: randint(-SAFE_WALL_MARGIN, SAFE_WALL_MARGIN),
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

        targets.push({
            worldX: randint(-240, 240),
            depth: 3560,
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

    // Trigger Downward South-East / South-West Sonar Sweep (-3% O2, 3.5s Cooldown)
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
        // Steer downward cone slightly toward South-East (facing right) or South-West (facing left)
        pulseAimX = BathysphereMovement.facingRight ? 0.34 : -0.34
        radiusMeters = 12
        cooldown = SONAR_COOLDOWN_FRAMES

        let sweepSector = BathysphereMovement.facingRight ? "SOUTH-EAST" : "SOUTH-WEST"
        contactReadout = "PINGING " + sweepSector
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

        // 1. Expand Downward SE/S/SW Sonar Cone & Check Intersections
        if (active) {
            radiusMeters += PULSE_SPEED
            let minR = Math.max(0, radiusMeters - (PULSE_SPEED + 18))
            let maxR = radiusMeters + (PULSE_SPEED + 18)
            let minRSq = minR * minR
            let maxRSq = maxR * maxR

            // Unit vector for center of downward cone (tilted SE or SW)
            let aimLen = Math.sqrt(pulseAimX * pulseAimX + 1)
            let dirX = pulseAimX / aimLen
            let dirY = 1 / aimLen
            // cos(50 deg) ~= 0.64 -> dot product >= dist * 0.64 means inside the downward cone
            const CONE_COS = 0.64

            let closestHitDist = 999999
            let closestHitObj: AbyssalObject = null
            let closestBearing = "S"

            for (let i = 0; i < targets.length; i++) {
                let obj = targets[i]
                if (obj.scanned) continue

                if (Math.abs(obj.worldX) >= BathysphereMovement.WORLD_HALF_WIDTH ||
                    obj.depth <= 0 || obj.depth >= BathysphereMovement.MAX_DEPTH) {
                    continue
                }

                let dx = obj.worldX - pulseOriginX
                let dy = obj.depth - pulseOriginDepth

                // Must be below (South of) the submarine
                if (dy < -5) continue

                let distSq = dx * dx + dy * dy
                if (distSq >= minRSq && distSq <= maxRSq && distSq > 0) {
                    let dist = Math.sqrt(distSq)
                    // Check if target falls inside the downward SE/S/SW cone
                    let dot = dx * dirX + dy * dirY
                    if (dot >= dist * CONE_COS) {
                        let exactDist = Math.round(dist)
                        obj.revealed = true
                        obj.revealTimer = 240 // Stays marked for 8s so player can plan route
                        obj.detectedDist = exactDist

                        if (exactDist < closestHitDist) {
                            closestHitDist = exactDist
                            closestHitObj = obj
                            closestBearing = getSouthBearing(dx, dy)
                        }
                    }
                }
            }

            if (closestHitObj != null) {
                triggerContactAlarm(closestHitObj.isBeacon)
                let label = closestHitObj.isBeacon ? "BEACON" : "CONTACT"
                contactReadout = "ALARM! " + label + " " + closestHitDist + "m " + closestBearing
                contactTimer = 165
            }

            if (radiusMeters >= MAX_SONAR_RANGE) {
                active = false
            }
        }

        // 2. Live Distance Updates & Hull Proximity Scanning
        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (obj.revealTimer > 0) {
                obj.revealTimer--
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

    // --- Render Downward SE/S/SW Sonar Cone, Blips & Distance Readouts ---
    scene.createRenderable(8, function (target: Image, camera: scene.Camera) {
        if (BathysphereIntro.screenState != "PLAY") return

        // 1. Render Downward-Sweeping Cone (SE or SW)
        if (active) {
            let cx = BathysphereMap.worldToScreenX(pulseOriginX)
            let cy = BathysphereMap.worldToScreenY(pulseOriginDepth)
            let rPx = Math.max(4, Math.round(radiusMeters * 0.35))
            let ringCol = radiusMeters < 240 ? 7 : (radiusMeters < 340 ? 6 : 8)

            // Center angle points straight down (PI/2 = 1.5708 rad), tilted SE (-0.33) or SW (+0.33)
            let centerAngle = 1.5708 - pulseAimX
            let leftAngle = centerAngle - CONE_HALF_RAD
            let rightAngle = centerAngle + CONE_HALF_RAD

            // Draw left and right downward cone boundary rays
            target.drawLine(
                cx, cy,
                cx + Math.round(Math.cos(leftAngle) * rPx),
                cy + Math.round(Math.sin(leftAngle) * rPx),
                8
            )
            target.drawLine(
                cx, cy,
                cx + Math.round(Math.cos(rightAngle) * rPx),
                cy + Math.round(Math.sin(rightAngle) * rPx),
                8
            )

            // Draw curved wavefront arc across the downward cone
            let prevAx = 0
            let prevAy = 0
            for (let s = 0; s <= 10; s++) {
                let a = leftAngle + (s * (CONE_HALF_RAD * 2)) / 10
                let ax = cx + Math.round(Math.cos(a) * rPx)
                let ay = cy + Math.round(Math.sin(a) * rPx)
                if (s > 0) {
                    target.drawLine(prevAx, prevAy, ax, ay, ringCol)
                    if (rPx > 14) {
                        let innerR = rPx - 5
                        let ix = cx + Math.round(Math.cos(a) * innerR)
                        let iy = cy + Math.round(Math.sin(a) * innerR)
                        target.setPixel(ix, iy, 8)
                    }
                }
                prevAx = ax
                prevAy = ay
            }
        }

        // 2. Render Detected Object Blips + Edge Guidance (Left/Right/Bottom) + Distance
        let blink = Math.idiv(game.runtime(), 120) % 2 == 0
        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (!obj.revealed && !obj.scanned) continue
            let sx = BathysphereMap.worldToScreenX(obj.worldX)
            let sy = BathysphereMap.worldToScreenY(obj.depth)

            if (sy < 24) continue

            let clampedX = Math.clamp(8, 152, sx)
            let clampedY = Math.clamp(28, 96, sy)
            let isOffScreen = sx < 8 || sx > 152 || sy > 106

            if (obj.scanned && !isOffScreen) {
                target.drawCircle(sx, sy, 3, 7)
                target.setPixel(sx, sy, 1)
            } else if (!obj.scanned && obj.revealTimer > 0) {
                let col = blink ? obj.color : 1
                if (isOffScreen) {
                    // Show directional arrow along left, right, or bottom edge so player can plan route
                    let edgeArrow = "v"
                    if (sx < 8) edgeArrow = "<"
                    else if (sx > 152) edgeArrow = ">"
                    target.print(edgeArrow, clampedX - 3, clampedY - 3, col, image.font5)
                } else {
                    target.drawRect(sx - 4, sy - 4, 9, 9, col)
                    target.drawLine(sx - 6, sy, sx + 6, sy, col)
                    target.drawLine(sx, sy - 6, sx, sy + 6, col)
                    if (obj.isBeacon) {
                        target.print("BEACON", sx - 16, sy - 11, 7, image.font5)
                    }
                }
                let distLabel = obj.detectedDist + "m"
                let labelX = Math.clamp(4, 156 - distLabel.length * 6, clampedX - Math.idiv(distLabel.length * 6, 2))
                target.print(distLabel, labelX, clampedY + 6, 1, image.font5)
            }
        }

        // 3. Bottom-Right Sonar Contact Alarm & Bearing/Distance Readout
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