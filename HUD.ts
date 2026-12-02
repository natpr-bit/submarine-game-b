// =========================================================
// hud.ts — Deep-Dive HUD & Submarine O2 Physics (Game B)
// =========================================================

namespace BathysphereHUD {
    export let o2 = 100
    let breathConsumption = 0
    let lastO2Tick = 0

    export function reset() {
        breathConsumption = 0
        o2 = 100
    }

    // Consumes cabin O2 when firing an active sonar pulse in Game B
    export function consumeO2(amount: number) {
        breathConsumption = Math.min(100, breathConsumption + amount)
        o2 = Math.max(0, o2 - amount)
    }

    export function update(now: number) {
        if (now - lastO2Tick < 100) return
        lastO2Tick = now

        let depth = BathysphereMovement.subDepth
        let water = BathysphereMovement.ballastWater

        if (depth > 2) {
            let depthFactor = 1 + (depth / BathysphereMovement.MAX_DEPTH) * 0.75
            breathConsumption = Math.min(100, breathConsumption + 0.068 * depthFactor)
        } else {
            breathConsumption = Math.max(0, breathConsumption - 1.5)
        }

        let ballastAirShift = (water - 50) * 0.25
        o2 = Math.clamp(0, 100, 100 - breathConsumption - ballastAirShift)

        if (o2 <= 0 && depth > 2) {
            game.over(false, effects.bubbles)
        }
    }

    game.onPaint(function () {
        let depth = Math.round(BathysphereMovement.subDepth)
        let water = Math.round(BathysphereMovement.ballastWater)
        let currentO2 = Math.round(o2)

        screen.fillRect(0, 0, 160, 22, 15)
        screen.drawLine(0, 22, 160, 22, 8)

        let depthColor = depth > 3100 ? 2 : (depth > 2000 ? 4 : 9)
        screen.print("DPT:" + depth + "m", 4, 3, depthColor)

        let scoreText = "SCR:" + info.score()
        screen.print(scoreText, 156 - (scoreText.length * 6), 3, 5)

        let o2LabelColor = (currentO2 <= 25 && Math.idiv(game.runtime(), 250) % 2 == 0) ? 2 : 1
        screen.print("O2", 4, 12, o2LabelColor)
        screen.drawRect(18, 12, 42, 7, 1)
        let o2Width = Math.map(currentO2, 0, 100, 0, 40)
        let o2Color = currentO2 > 25 ? 7 : 2
        screen.fillRect(19, 13, o2Width, 5, o2Color)

        screen.print("H2O", 76, 12, 1)
        screen.drawRect(96, 12, 42, 7, 1)
        let waterWidth = Math.map(water, 0, 100, 0, 40)
        let waterColor = water < 80 ? 6 : 4
        screen.fillRect(97, 13, waterWidth, 5, waterColor)

        screen.print(water + "%", 140, 12, waterColor)
    })
}