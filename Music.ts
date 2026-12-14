// Underwater Submarine Theme (120 BPM, D Minor)
// Plays in the background while your game runs

forever(function () {
    // 1. Deep-sea mysterious intro & sonar pulse
    music.playMelody("D3 - D3 F3 A3 - G3 F3 ", 120)
    music.playMelody("D3 - D3 F3 E3 - C3 - ", 120)

    // 2. Bubbling arpeggio descent
    music.playMelody("D4 F4 A4 D5 C5 A4 F4 D4 ", 120)
    music.playMelody("E4 G4 Bb4 D5 C5 Bb4 G4 E4 ", 120)

    // 3. Heroic trench-diver main hook
    music.playMelody("A4 - D5 - C5 A4 G4 F4 ", 120)
    music.playMelody("G4 - Bb4 - A4 G4 F4 E4 ", 120)
    music.playMelody("F4 - A4 - G4 F4 E4 C4 ", 120)
    music.playMelody("D4 - - - D4 - - - ", 120)
})