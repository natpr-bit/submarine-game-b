// =========================================================
// map.ts — Optimized 960px x 3,600m Deep-Ocean World & Camera
// =========================================================

namespace BathysphereMap {
    const WATER_LINE_ROW = 24
    const PIXELS_PER_METER = 0.35

    interface MapObject {
        x: number
        depth: number
        kind: string
        collected: boolean
    }

    let worldObjects: MapObject[] = [
        { x: -340, depth: 65, kind: "treasure", collected: false },
        { x: -120, depth: 110, kind: "o2pod", collected: false },
        { x: 140, depth: 160, kind: "wreck", collected: false },
        { x: 380, depth: 240, kind: "treasure", collected: false },

        { x: -410, depth: 420, kind: "jelly", collected: false },
        { x: -180, depth: 580, kind: "o2pod", collected: false },
        { x: 90, depth: 740, kind: "treasure", collected: false },
        { x: 320, depth: 910, kind: "jelly", collected: false },
        { x: -60, depth: 1100, kind: "o2pod", collected: false },

        { x: 260, depth: 1350, kind: "wreck", collected: false },
        { x: -320, depth: 1580, kind: "treasure", collected: false },
        { x: 40, depth: 1820, kind: "o2pod", collected: false },
        { x: 420, depth: 2050, kind: "jelly", collected: false },
        { x: -210, depth: 2280, kind: "treasure", collected: false },

        { x: -390, depth: 2550, kind: "vent", collected: false },
        { x: 180, depth: 2780, kind: "o2pod", collected: false },
        { x: -95, depth: 3020, kind: "treasure", collected: false },
        { x: 350, depth: 3260, kind: "vent", collected: false },
        { x: -260, depth: 3420, kind: "o2pod", collected: false },
        { x: 0, depth: 3580, kind: "treasure", collected: false }
    ]

    export function reset() {
        for (let i = 0; i < worldObjects.length; i++) {
            worldObjects[i].collected = false
        }
    }

    export function worldToScreenX(wx: number): number {
        let cameraX = BathysphereMovement.subX - (BathysphereMovement.subSprite.x - 80)
        return Math.round(80 + (wx - cameraX))
    }

    export function worldToScreenY(wDepth: number): number {
        return Math.round(BathysphereMovement.subSprite.y + (wDepth - BathysphereMovement.subDepth) * PIXELS_PER_METER)
    }

    export function updatePickups() {
        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        for (let i = 0; i < worldObjects.length; i++) {
            let obj = worldObjects[i]
            if (obj.collected) continue
            if (Math.abs(subX - obj.x) < 20 && Math.abs(subDepth - obj.depth) < 18) {
                if (obj.kind == "treasure") {
                    obj.collected = true
                    info.changeScoreBy(100)
                    BathysphereSound.playClick(true)
                } else if (obj.kind == "o2pod") {
                    obj.collected = true
                    info.changeScoreBy(50)
                    BathysphereHUD.reset()
                    BathysphereSound.playO2Refill()
                } else if (obj.kind == "wreck") {
                    obj.collected = true
                    info.changeScoreBy(250)
                    BathysphereSound.playClick(true)
                }
            }
        }
    }

    scene.createRenderable(1, function (target: Image, camera: scene.Camera) {
        if (BathysphereIntro.screenState != "PLAY") return

        let depth = BathysphereMovement.subDepth
        let zoneName = "SUNLIGHT"
        let waterCol = 9
        let wallCol = 13
        let accentCol = 6

        if (depth >= 3200) {
            zoneName = "TRENCH"; waterCol = 15; wallCol = 2; accentCol = 4
        } else if (depth >= 2400) {
            zoneName = "ABYSSAL"; waterCol = 15; wallCol = 11; accentCol = 10
        } else if (depth >= 1200) {
            zoneName = "MIDNIGHT"; waterCol = 12; wallCol = 15; accentCol = 8
        } else if (depth >= 300) {
            zoneName = "TWILIGHT"; waterCol = 8; wallCol = 12; accentCol = 9
        }

        let surfaceScreenY = worldToScreenY(0)

        if (surfaceScreenY > WATER_LINE_ROW) {
            target.fillRect(0, 22, 160, surfaceScreenY - 22, 1)
            target.fillRect(0, surfaceScreenY, 160, 120 - surfaceScreenY, waterCol)
            let waveShift = Math.idiv(game.runtime(), 200) % 8
            for (let wx = -8; wx < 168; wx += 8) {
                target.drawLine(wx + waveShift, surfaceScreenY, wx + 4 + waveShift, surfaceScreenY - 1, 6)
            }
        } else {
            target.fillRect(0, 22, 160, 98, waterCol)
        }

        let firstMarker = Math.idiv(Math.max(0, Math.round(depth) - 160), 100) * 100
        for (let m = firstMarker; m <= depth + 220; m += 100) {
            if (m <= 0 || m > BathysphereMovement.MAX_DEPTH) continue
            let sy = worldToScreenY(m)
            if (sy > 23 && sy < 110) {
                target.drawLine(152, sy, 159, sy, accentCol)
                if (m % 200 == 0) {
                    target.print(m + "m", 124, sy - 3, accentCol)
                }
            }
        }

        let scrollX = Math.round(BathysphereMovement.subX * 0.85)
        let scrollY = Math.round(depth * PIXELS_PER_METER)
        for (let i = 0; i < 16; i++) {
            let px = ((i * 73 - scrollX) % 160 + 160) % 160
            let py = 24 + (((i * 41 - scrollY) % 86 + 86) % 86)
            target.setPixel(px, py, accentCol)
        }

        let leftWallX = worldToScreenX(-BathysphereMovement.WORLD_HALF_WIDTH)
        let rightWallX = worldToScreenX(BathysphereMovement.WORLD_HALF_WIDTH)
        let wallTop = Math.max(23, surfaceScreenY)

        if (leftWallX > 0) {
            target.fillRect(0, wallTop, Math.min(160, leftWallX), 120 - wallTop, wallCol)
            target.drawLine(leftWallX, wallTop, leftWallX, 120, accentCol)
        }
        if (rightWallX < 160) {
            target.fillRect(Math.max(0, rightWallX), wallTop, 160 - Math.max(0, rightWallX), 120 - wallTop, wallCol)
            target.drawLine(rightWallX, wallTop, rightWallX, 120, accentCol)
        }

        let floorY = worldToScreenY(BathysphereMovement.MAX_DEPTH)
        if (floorY < 120) {
            target.fillRect(0, Math.max(23, floorY), 160, 120 - Math.max(23, floorY), 11)
            target.drawLine(0, floorY, 160, floorY, 4)
            target.print("TRENCH FLOOR 3600m", 26, Math.min(100, floorY + 4), 5)
        }

        let bob = (Math.idiv(game.runtime(), 250) % 4) - 2
        for (let i = 0; i < worldObjects.length; i++) {
            let obj = worldObjects[i]
            if (obj.collected) continue
            let sx = worldToScreenX(obj.x)
            let sy = worldToScreenY(obj.depth)

            if (sx < -16 || sx > 176 || sy < 24 || sy > 112) continue

            if (obj.kind == "treasure") {
                target.fillRect(sx - 4, sy - 3, 8, 6, 5)
                target.drawRect(sx - 4, sy - 3, 8, 6, 4)
                target.setPixel(sx, sy, 1)
            } else if (obj.kind == "o2pod") {
                target.fillRect(sx - 3, sy - 4, 6, 8, 7)
                target.drawRect(sx - 3, sy - 4, 6, 8, 1)
                target.print("O2", sx - 5, sy - 11, 7)
            } else if (obj.kind == "wreck") {
                target.fillRect(sx - 10, sy - 4, 20, 8, 14)
                target.drawLine(sx - 12, sy + 4, sx + 12, sy + 4, 4)
                target.setPixel(sx - 4, sy - 1, 9)
                target.setPixel(sx + 4, sy - 1, 9)
            } else if (obj.kind == "jelly") {
                target.fillRect(sx - 3, sy - 3 + bob, 6, 4, 10)
                target.drawLine(sx - 2, sy + 1 + bob, sx - 2, sy + 5 + bob, 3)
                target.drawLine(sx + 2, sy + 1 + bob, sx + 2, sy + 5 + bob, 3)
            } else if (obj.kind == "vent") {
                target.fillRect(sx - 5, sy - 4, 10, 8, 11)
                target.fillRect(sx - 2, sy - 6, 4, 3, 2)
                let sparkY = sy - 8 - (Math.idiv(game.runtime(), 120) % 6)
                target.setPixel(sx, sparkY, 4)
            }
        }

        BathysphereMovement.drawEffects(target)
        target.print(zoneName, 3, 102, accentCol, image.font5)
    })
}