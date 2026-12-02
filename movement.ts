// =========================================================
// movement.ts — Fast, Calm Hydrostatic Dive & Camera
// =========================================================

namespace BathysphereMovement {
    export let subX = 0             // World X (-480 to +480 -> 960px wide ocean)
    export let subDepth = 15        // Spawn slightly below surface (15m)
    export let vx = 0               // Horizontal velocity (px/s)
    export let vy = 0               // Vertical velocity (m/s, + = diving deeper)
    export let ballastWater = 50    // 0% (full air) to 100% (full H2O); 50% = neutral
    export let facingRight = true

    const subImgRight = img`
        . . . . . . . . . . 5 5 5 . . . . . . . . . . .
        . . . . . . . . . . 5 1 5 . . . . . . . . . . .
        . . . . . . . . . . 5 5 . . . . . . . . . . . .
        . . . . . . . . 5 5 5 5 5 . . . . . . . . . . .
        . . . . . . . 5 5 5 5 5 5 5 . . . . . . . . . .
        . . . 4 . . 5 5 5 5 5 5 5 5 5 5 5 . . . . . . .
        . . 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 . . . . .
        4 4 4 5 5 5 9 9 5 5 9 9 5 5 9 9 5 5 5 5 5 . . .
        . 4 5 5 5 5 9 1 5 5 9 1 5 5 9 1 5 5 5 5 5 5 . .
        4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 . .
        . . 4 5 5 4 4 4 4 4 4 4 4 4 4 4 4 4 5 5 5 . . .
        . . . 4 . . 5 5 5 5 5 5 5 5 5 5 5 5 5 . . . . .
        . . . . . . . . 4 4 4 4 4 4 4 4 . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `

    const subImgLeft = img`
        . . . . . . . . . . . 5 5 5 . . . . . . . . . .
        . . . . . . . . . . . 5 1 5 . . . . . . . . . .
        . . . . . . . . . . . . 5 5 . . . . . . . . . .
        . . . . . . . . . . 5 5 5 5 5 . . . . . . . . .
        . . . . . . . . 5 5 5 5 5 5 5 . . . . . . . . .
        . . . . . . . 5 5 5 5 5 5 5 5 5 5 5 . . 4 . . .
        . . . . . 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 4 . .
        . . . 5 5 5 5 5 9 9 5 5 9 9 5 5 9 9 5 5 5 4 4 4
        . . 5 5 5 5 5 5 9 1 5 5 9 1 5 5 9 1 5 5 5 5 4 .
        . . 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 4 4 4
        . . . 5 5 5 4 4 4 4 4 4 4 4 4 4 4 4 4 5 5 4 . .
        . . . . . 5 5 5 5 5 5 5 5 5 5 5 5 5 . . 4 . . .
        . . . . . . . . 4 4 4 4 4 4 4 4 . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `

    export const WORLD_HALF_WIDTH = 480
    export const MAX_DEPTH = 3600
    const WATER_LINE_ROW = 24
    const SPAWN_DEPTH = 15
    const SPAWN_SCREEN_Y = 56

    const PUMP_RATE = 25
    const MOVE_ACCEL = 42
    const MAX_SPEED_X = 25
    const WATER_FRICTION = 0.90

    const BUOYANCY_FACTOR = 1.4
    const MAX_DIVE_SPEED = 72
    const QUADRATIC_DRAG_Y = 0.008
    const LINEAR_DRAG_Y = 0.45

    export let subSprite: Sprite = sprites.create(subImgRight, SpriteKind.Player)
    subSprite.setPosition(80, SPAWN_SCREEN_Y)
    subSprite.z = 10

    export function reset() {
        subX = 0
        subDepth = SPAWN_DEPTH
        vx = 0
        vy = 0
        ballastWater = 50
        facingRight = true
        subSprite.setImage(subImgRight)
        subSprite.setPosition(80, SPAWN_SCREEN_Y)
    }

    export function update(dt: number = 0.033) {
        if (controller.left.isPressed()) {
            vx = Math.max(-MAX_SPEED_X, vx - MOVE_ACCEL * dt)
            if (facingRight) {
                facingRight = false
                subSprite.setImage(subImgLeft)
            }
        } else if (controller.right.isPressed()) {
            vx = Math.min(MAX_SPEED_X, vx + MOVE_ACCEL * dt)
            if (!facingRight) {
                facingRight = true
                subSprite.setImage(subImgRight)
            }
        } else {
            vx *= WATER_FRICTION
            if (Math.abs(vx) < 0.3) vx = 0
        }

        subX = Math.clamp(-WORLD_HALF_WIDTH, WORLD_HALF_WIDTH, subX + vx * dt)
        subSprite.x += vx * dt
        if (subSprite.x < 44) subSprite.x = 44
        else if (subSprite.x > 116) subSprite.x = 116

        if (controller.up.isPressed()) {
            ballastWater = Math.max(0, ballastWater - PUMP_RATE * dt)
        }
        if (controller.down.isPressed()) {
            ballastWater = Math.min(100, ballastWater + PUMP_RATE * dt)
        }
        if (!controller.up.isPressed() && !controller.down.isPressed() && Math.abs(ballastWater - 50) < 2.5) {
            ballastWater = 50
        }

        let deltaBallast = (ballastWater - 50) * 0.02
        let absDelta = Math.abs(deltaBallast)
        let curvedForce = deltaBallast * (0.7 + 0.3 * absDelta) * 50 * BUOYANCY_FACTOR
        let dragY = -QUADRATIC_DRAG_Y * vy * Math.abs(vy) - LINEAR_DRAG_Y * vy
        vy = Math.clamp(-MAX_DIVE_SPEED, MAX_DIVE_SPEED, vy + (curvedForce + dragY) * dt)

        if (ballastWater == 50) {
            vy *= 0.92
            if (Math.abs(vy) < 0.5) vy = 0
        }

        subDepth += vy * dt

        if (subDepth <= 0) {
            subDepth = 0
            if (vy < 0) vy = 0
        } else if (subDepth > MAX_DEPTH) {
            subDepth = MAX_DEPTH
            if (vy > 0) vy = 0
        }

        let targetScreenY = SPAWN_SCREEN_Y + (vy / MAX_DIVE_SPEED) * 14
        subSprite.y += (targetScreenY - subSprite.y) * 0.08

        if (subSprite.top < WATER_LINE_ROW) subSprite.top = WATER_LINE_ROW
        if (subSprite.bottom > 106) subSprite.bottom = 106
    }

    export function drawEffects(img: Image) {
        let cx = Math.round(subSprite.x)
        let cy = Math.round(subSprite.y)
        let dir = facingRight ? 1 : -1

        img.drawLine(cx + dir * 10, cy, cx + dir * 28, Math.max(WATER_LINE_ROW, cy - 5), 5)
        img.drawLine(cx + dir * 10, cy, cx + dir * 28, cy + 5, 5)

        if (Math.abs(vx) > 1.5 || Math.abs(vy) > 2) {
            let bubbleY = Math.max(WATER_LINE_ROW + 1, cy + randint(-2, 2))
            img.setPixel(cx - dir * 13, bubbleY, 1)
            img.setPixel(cx - dir * 16, bubbleY, 6)
        }
    }
}