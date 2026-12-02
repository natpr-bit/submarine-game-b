// =========================================================
// sonar.ts — Tactical Acoustic Sonar Pulse (Game B Only)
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
        isBeacon: boolean
    }

    export let targets: AbyssalObject[] = []
    export let active = false
    let pulseOriginX = 0
    let pulseOriginDepth = 0
    let radiusMeters = 0
    const MAX_SONAR_RANGE = 420
    const PULSE_SPEED = 11

    // Game B Tactical Sonar Parameters
    const SONAR_O2_COST = 3
    const SONAR_COOLDOWN_FRAMES = 105 // 3.5 seconds at 30fps
    let cooldown = 0

    let bannerText = ""
    let bannerColor = 7
    let bannerTimer = 0
    let compassDir = ""
    let compassTimer = 0
    export let scannedCount = 0
    export let beaconScanned = false

    let prevSpacePressed = false

    export function reset() {
        targets = []
        active = false
        radiusMeters = 0
        cooldown = 0
        bannerTimer = 0
        compassTimer = 0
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
                isBeacon: false
            })
        }

        targets.push({
            worldX: randint(-240, 240),
            depth: 3585,
            name: "RESEARCH BEACON",
            points: 1000,
            color: 7,
            revealed: false,
            scanned: false,
            revealTimer: 0,
            isBeacon: true
        })
    }

    reset()

    // Trigger Tactical Sonar Pulse (Consumes 3% O2 + 3.5s Thermal Recharge)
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
        radiusMeters = 8
        cooldown = SONAR_COOLDOWN_FRAMES
        BathysphereSound.playSonarPing()
        BathysphereAnalytics.recordSonarPing()

        let nearest: AbyssalObject = null
        let bestDistSq = 99999999
        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (obj.scanned) continue
            let dx = obj.worldX - pulseOriginX
            let dy = obj.depth - pulseOriginDepth
            let dSq = dx * dx + dy * dy
            if (dSq < bestDistSq) {
                bestDistSq = dSq
                nearest = obj
            }
        }

        if (nearest != null) {
            let dx = nearest.worldX - pulseOriginX
            let dy = nearest.depth - pulseOriginDepth
            let dirX = Math.abs(dx) > 35 ? (dx > 0 ? "E" : "W") : ""
            let dirY = Math.abs(dy) > 35 ? (dy > 0 ? "DOWN" : "UP") : ""
            let arrow = (dirY + " " + dirX).trim()
            if (arrow == "") arrow = "CLOSE!"
            let distMeters = Math.round(Math.sqrt(bestDistSq))
            compassDir = "PING:" + arrow + " " + distMeters + "m"
            compassTimer = 75
        }
    }

    export function update() {
        let spaceNow = controller.A.isPressed()
        if (spaceNow && !prevSpacePressed && BathysphereIntro.screenState == "PLAY") {
            ping()
        }
        prevSpacePressed = spaceNow

        if (cooldown > 0) cooldown--
        if (bannerTimer > 0) bannerTimer--
        if (compassTimer > 0) compassTimer--

        if (active) {
            radiusMeters += PULSE_SPEED
            let minR = Math.max(0, radiusMeters - (PULSE_SPEED + 14))
            let maxR = radiusMeters + (PULSE_SPEED + 14)
            let minRSq = minR * minR
            let maxRSq = maxR * maxR

            for (let i = 0; i < targets.length; i++) {
                let obj = targets[i]
                if (obj.scanned) continue
                let dx = obj.worldX - pulseOriginX
                let dy = obj.depth - pulseOriginDepth
                let distSq = dx * dx + dy * dy
                if (distSq >= minRSq && distSq <= maxRSq) {
                    if (!obj.revealed) {
                        obj.revealed = true
                        BathysphereSound.playSonarEcho()
                    }
                    obj.revealTimer = 180
                }
            }
            if (radiusMeters >= MAX_SONAR_RANGE) {
                active = false
            }
        }

        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        for (let i = 0; i < targets.length; i++) {
            let obj = targets[i]
            if (obj.revealTimer > 0) obj.revealTimer--
            if (obj.scanned) continue

            let dx = Math.abs(subX - obj.worldX)
            let dy = Math.abs(subDepth - obj.depth)

            if (dx < 26 && dy < 24 && !obj.revealed) {
                obj.revealed = true
                obj.revealTimer = 90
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

    scene.createRenderable(8, function (target: Image, camera: scene.Camera) {
        if (BathysphereIntro.screenState != "PLAY") return

        if (active) {
            let cx = BathysphereMap.worldToScreenX(pulseOriginX)
            let cy = BathysphereMap.worldToScreenY(pulseOriginDepth)
            let rPx = Math.max(2, Math.round(radiusMeters * 0.35))
            let ringCol = radiusMeters < 220 ? 7 : (radiusMeters < 340 ? 6 : 8)

            target.drawCircle(cx, cy, rPx, ringCol)
            if (rPx > 14) {
                target.drawCircle(cx, cy, rPx - 6, 8)
            }
        }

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
                if (obj.isBeacon) {
                    target.print("BEACON", sx - 16, sy - 11, 7)
                }
            }
        }

        if (compassTimer > 0) {
            target.print(compassDir, 62, 102, 7, image.font5)
        }

        if (bannerTimer > 0) {
            target.fillRect(10, 25, 140, 11, 15)
            target.drawRect(10, 25, 140, 11, bannerColor)
            target.print(bannerText, 14, 28, bannerColor, image.font5)
        }
    })
}