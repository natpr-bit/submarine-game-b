// =========================================================
// sound.ts — Zero-Lag Event Sound Effects
// =========================================================

namespace BathysphereSound {
    export let muted = false
    let lastToneTime = 0

    function playSafe(freq: number, ms: number) {
        if (muted) return
        let now = game.runtime()
        if (now - lastToneTime < 45) return
        lastToneTime = now
        music.playTone(freq, ms)
    }

    export function playClick(high: boolean = true) {
        playSafe(high ? 784 : 523, 35)
    }

    export function playSonarPing() {
        playSafe(1245, 75)
    }

    export function playSonarEcho() {
        playSafe(880, 55)
    }

    export function playScanComplete(isBeacon: boolean) {
        if (muted) return
        music.playTone(isBeacon ? 1046 : 988, isBeacon ? 180 : 100)
    }

    export function playO2Refill() {
        playSafe(880, 80)
    }

    export function playSurfaceSplash() {
        playSafe(494, 55)
    }

    export function playVictoryFanfare() {
        if (muted) return
        music.playTone(1046, 220)
    }
}