// Paste into the JavaScript editor at makecode.microbit.org after adding Bluetooth.
const pressurePins = [AnalogPin.P0, AnalogPin.P1, AnalogPin.P2, AnalogPin.P3]
const readings = [0, 0, 0, 0]
const pressed = [false, false, false, false]
// Tune these per sensor after measuring the rest and pressed ADC values.
const pressAt = [200, 200, 200, 200]
const releaseAt = [150, 150, 150, 150]
let connected = false
let lastFrame = ""
let lastSent = 0
let lastDiagnostic = 0

// P3 is shared with the LED matrix.
led.enable(false)
bluetooth.onBluetoothConnected(function () {
    connected = true
    lastFrame = ""
    lastDiagnostic = input.runningTime()
})
bluetooth.onBluetoothDisconnected(function () {
    connected = false
})
bluetooth.startUartService()

basic.forever(function () {
    let frame = ""
    for (let pad = 0; pad < pressurePins.length; pad++) {
        const reading = pins.analogReadPin(pressurePins[pad])
        readings[pad] = reading
        if (pressed[pad] && reading <= releaseAt[pad]) {
            pressed[pad] = false
        } else if (!pressed[pad] && reading >= pressAt[pad]) {
            pressed[pad] = true
        }
        frame += pressed[pad] ? "1" : "0"
    }
    const now = input.runningTime()
    if (connected && (frame !== lastFrame || now - lastSent >= 100)) {
        bluetooth.uartWriteString(frame + "\n")
        lastFrame = frame
        lastSent = now
    }
    if (connected && now - lastDiagnostic >= (frame === "0000" ? 250 : 55)) {
        // Transmit pressure levels separately so the original state packet always goes first.
        bluetooth.uartWriteString("R3:" + readings[0] + "," + readings[1] + "," + readings[2] + "," + readings[3] + "\n")
        lastDiagnostic = now
    }
    basic.pause(20)
})
