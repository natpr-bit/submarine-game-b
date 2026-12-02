// =========================================================
// instruction.ts — Start Screen, 2-Page Guide & Mission Bar (Game B)
// Requires: movement.ts, hud.ts, map.ts, sonar.ts, analytics.ts, sound.ts
// =========================================================

namespace BathysphereIntro {
    export let screenState = "TITLE"
    let wasInGame = false
    let missionComplete = false

    export function update() {
        if (screenState != "PLAY") {
            BathysphereMovement.subDepth = 15
            BathysphereMovement.vx = 0
            BathysphereMovement.vy = 0
            BathysphereMovement.ballastWater = 50
            BathysphereMovement.subSprite.setPosition(80, 56)
            BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, true)
            BathysphereHUD.reset()
        } else {
            BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, false)

            if (!missionComplete && BathysphereSonar.beaconScanned && BathysphereMovement.subDepth <= 3) {
                missionComplete = true
                info.changeScoreBy(1000)
                BathysphereSound.playVictoryFanfare()
                game.over(true, effects.confetti)
            }
        }
    }

    function startNewDive() {
        wasInGame = true
        missionComplete = false
        screenState = "PLAY"
        info.setScore(0)
        BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, false)
        BathysphereMovement.reset()
        BathysphereHUD.reset()
        BathysphereMap.reset()
        BathysphereSonar.reset()
        BathysphereSound.playSurfaceSplash()
    }

    controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
        if (BathysphereAnalytics.uiState != "NONE") return

        if (screenState == "TITLE") {
            screenState = "HELP_1"
            BathysphereSound.playClick(true)
        } else if (screenState == "HELP_1") {
            screenState = "HELP_2"
            BathysphereSound.playClick(true)
        } else if (screenState == "HELP_2") {
            screenState = wasInGame ? "PLAY" : "TITLE"
            if (screenState == "PLAY") {
                BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, false)
            }
            BathysphereSound.playClick(false)
        }
    })

    controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
        if (BathysphereAnalytics.uiState != "NONE") {
            BathysphereAnalytics.confirmConsent()
        } else if (screenState == "TITLE") {
            startNewDive()
        } else if (screenState == "HELP_1" || screenState == "HELP_2") {
            if (wasInGame) {
                screenState = "PLAY"
                BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, false)
            } else {
                startNewDive()
            }
        } else if (screenState == "PLAY") {
            screenState = "HELP_1"
            BathysphereSound.playClick(true)
        }
    })

    function getBeaconTarget(): BathysphereSonar.AbyssalObject {
        for (let i = 0; i < BathysphereSonar.targets.length; i++) {
            if (BathysphereSonar.targets[i].isBeacon) return BathysphereSonar.targets[i]
        }
        return null
    }

    function drawControlRow(target: Image, y: number, keyLabel: string, keyCol: number, desc: string, descCol: number) {
        let badgeW = keyLabel.length * 6 + 4
        target.fillRect(8, y - 1, badgeW, 9, 12)
        target.drawRect(8, y - 1, badgeW, 9, keyCol)
        target.print(keyLabel, 10, y + 1, keyCol, image.font5)
        target.print(desc, 12 + badgeW, y + 1, descCol, image.font5)
    }

    scene.createRenderable(20, function (target: Image, camera: scene.Camera) {
        // 1. ALWAYS-ON MISSION BAR
        if (screenState == "PLAY") {
            target.fillRect(0, 110, 160, 10, 15)
            target.drawLine(0, 110, 160, 110, 8)

            if (!BathysphereSonar.beaconScanned) {
                let beacon = getBeaconTarget()
                let dir = ""
                if (beacon != null) {
                    let dx = beacon.worldX - BathysphereMovement.subX
                    if (dx < -35) dir = " <"
                    else if (dx > 35) dir = " >"
                    else dir = " v"
                }
                target.print("MSN:3600m BEACON" + dir, 4, 112, 5, image.font5)
            } else {
                let blinkCol = Math.idiv(game.runtime(), 250) % 2 == 0 ? 7 : 1
                target.print("MSN:SURFACE TO 0m ^", 4, 112, blinkCol, image.font5)
            }

            let totalRelics = Math.max(0, BathysphereSonar.targets.length - 1)
            let countTxt = BathysphereSonar.scannedCount + "/" + totalRelics
            target.print(countTxt, 156 - countTxt.length * 6, 112, 6, image.font5)
            return
        }

        // 2. TITLE / START SCREEN
        if (screenState == "TITLE") {
            target.fillRect(0, 0, 160, 26, 9)
            target.fillRect(0, 26, 160, 34, 8)
            target.fillRect(0, 60, 160, 35, 12)
            target.fillRect(0, 95, 160, 25, 15)

            let waveShift = Math.idiv(game.runtime(), 180) % 8
            for (let wx = -8; wx < 168; wx += 8) {
                target.drawLine(wx + waveShift, 26, wx + 4 + waveShift, 25, 1)
            }

            let pingR = (Math.idiv(game.runtime(), 45) % 34) + 6
            target.drawCircle(80, 66, pingR, 7)
            if (pingR > 12) {
                target.drawCircle(80, 66, pingR - 8, 6)
            }

            for (let i = 0; i < 8; i++) {
                let bx = 18 + i * 18
                let by = 114 - ((Math.idiv(game.runtime(), 40) + i * 19) % 86)
                target.setPixel(bx, by, 6)
            }

            target.fillRect(12, 8, 136, 22, 15)
            target.drawRect(12, 8, 136, 22, 5)
            target.print("BATHYSPHERE", 34, 12, 5)
            target.print("DEEP ABYSS SIMULATOR", 20, 21, 6, image.font5)

            target.fillRect(68, 61, 24, 10, 5)
            target.fillRect(74, 57, 10, 4, 5)
            target.fillRect(78, 54, 3, 3, 1)
            target.fillRect(72, 64, 3, 3, 9)
            target.fillRect(78, 64, 3, 3, 9)
            target.fillRect(84, 64, 3, 3, 9)
            target.fillRect(65, 63, 3, 6, 4)

            if (Math.idiv(game.runtime(), 350) % 2 == 0) {
                target.print("PRESS [B] TO DIVE", 29, 88, 1)
            }
            target.fillRect(16, 101, 128, 12, 12)
            target.drawRect(16, 101, 128, 12, 6)
            target.print("SPACE: CONTROLS & GUIDE", 11, 104, 7, image.font5)
            return
        }

        // 3. GUIDE PAGE 1 OF 2 — PILOT CONTROLS
        if (screenState == "HELP_1") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(2, 2, 156, 116, 8)

            target.fillRect(2, 2, 156, 14, 8)
            target.print("PILOT CONTROLS", 10, 6, 5, image.font5)
            target.print("1/2", 136, 6, 1, image.font5)

            drawControlRow(target, 22, "LEFT/RIGHT", 1, "THRUSTERS", 6)
            drawControlRow(target, 36, "DOWN", 9, "FLOOD H2O (DIVE)", 1)
            drawControlRow(target, 50, "UP", 7, "VENT H2O (RISE)", 1)
            drawControlRow(target, 64, "SPACEBAR", 5, "SONAR (-3% O2)", 5)
            drawControlRow(target, 78, "[B]", 13, "PAUSE / GUIDE", 1)

            target.drawLine(6, 95, 154, 95, 8)
            target.print("[>] OR SPACE : PAGE 2", 18, 100, 6, image.font5)
            let startTxt = wasInGame ? "[B] RESUME DIVE" : "[B] START DIVE"
            target.print(startTxt, 34, 109, 7, image.font5)
            return
        }

        // 4. GUIDE PAGE 2 OF 2 — SUBMARINE SYSTEMS
        if (screenState == "HELP_2") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(2, 2, 156, 116, 8)

            target.fillRect(2, 2, 156, 14, 8)
            target.print("SUBMARINE GUIDE", 10, 6, 4, image.font5)
            target.print("2/2", 136, 6, 1, image.font5)

            target.print("* 50% H2O = HOVER TRIM", 8, 22, 6, image.font5)
            target.print("  SUB HOLDS ITS DEPTH.", 8, 30, 1, image.font5)

            target.print("* FLOODING H2O USES O2", 8, 43, 9, image.font5)
            target.print("  VENT H2O TO SAVE AIR.", 8, 51, 1, image.font5)

            target.print("* GREEN PODS = +100% O2", 8, 64, 7, image.font5)
            target.print("  SURFACE (0m) REFILLS.", 8, 72, 1, image.font5)

            target.print("* SONAR USES 3% O2/PING", 8, 85, 5, image.font5)

            target.drawLine(6, 95, 154, 95, 8)
            target.print("[<] PAGE 1  SPACE:EXIT", 14, 100, 6, image.font5)
            let startTxt = wasInGame ? "[B] RESUME DIVE" : "[B] START DIVE"
            target.print(startTxt, 34, 109, 7, image.font5)
        }
    })
}
