// Paste into the JavaScript editor at makecode.microbit.org after adding Bluetooth.
const pressurePins = [AnalogPin.P0, AnalogPin.P1, AnalogPin.P2, AnalogPin.P4]
const readingDigits = "0123456789ABCDEFGHIJKLMNOPQRSTUV"
const pressed = [false, false, false, false]
// Tune these per sensor after measuring the rest and pressed ADC values.
const pressAt = [200, 200, 200, 200]
const releaseAt = [150, 150, 150, 150]
let connected = false
let lastFrame = ""
let lastSent = 0

// P4 is shared with the LED matrix.
led.enable(false)
bluetooth.onBluetoothConnected(function () {
    connected = true
    lastFrame = ""
})
bluetooth.onBluetoothDisconnected(function () {
    connected = false
})
bluetooth.startUartService()

basic.forever(function () {
    let frame = ""
    let readings = ""
    for (let pad = 0; pad < pressurePins.length; pad++) {
        const reading = Math.max(0, Math.min(1023, pins.analogReadPin(pressurePins[pad])))
        if (pressed[pad] && reading <= releaseAt[pad]) {
            pressed[pad] = false
        } else if (!pressed[pad] && reading >= pressAt[pad]) {
            pressed[pad] = true
        }
        frame += pressed[pad] ? "1" : "0"
        readings += readingDigits.charAt(reading >> 5) + readingDigits.charAt(reading & 31)
    }
    const now = input.runningTime()
    if (connected && (frame !== lastFrame || now - lastSent >= 100)) {
        bluetooth.uartWriteString(frame + ":" + readings + "\n")
        lastFrame = frame
        lastSent = now
    }
    basic.pause(20)
})
