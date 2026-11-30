kdsense.startFlight()
kdsense.sendTilt()
kdsense.abThrottle()
kdsense.sonarThrottle()
kdsense.onFlight(FlightEvent.Star, function () {
    basic.showIcon(IconNames.Diamond)
})
kdsense.onFlight(FlightEvent.Crash, function () {
    basic.showIcon(IconNames.Skull)
})
kdsense.onCommand(function (指令) {
    if (指令 == "end") basic.showIcon(IconNames.Happy)
})
basic.showNumber(kdsense.distance())
