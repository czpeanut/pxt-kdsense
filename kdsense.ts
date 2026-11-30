enum FlightEvent {
    //% block="星星"
    Star,
    //% block="圓環"
    Ring,
    //% block="撞到"
    Crash,
    //% block="結束"
    End
}

/**
 * 主題2「聲音與感應」第五課 酷丁狐飛行島
 * 低年級版：一塊積木做完一件事。一般版：只用「啟動酷丁狐連線」「當收到網頁指令」，其他自己拼藍牙積木。
 * 這個擴展裡藏著「酷丁狐連線」接收端（link.ts），第六～八課的網頁都靠它，請保留這個專案。
 * 藍牙連線時 micro:bit 不播聲音（會當機），聲音由平板網頁發出。
 */
//% color="#2F6FD6" weight=100 icon="" block="飛行島"
//% groups='["低年級：一塊做完", "一般版：自己拼"]'
namespace kdsense {
    let started = false
    let sendTiltOn = false
    let abOn = false
    let sonarOn = false
    let loopOn = false
    let flightHandlers: (() => void)[] = [null, null, null, null]
    let cmdHandler: () => void = null
    let lastCmd = ""
    const WORDS = ["star", "ring", "crash", "end"]

    function dispatch(msg: string): void {
        const i = WORDS.indexOf(msg)
        if (i >= 0 && flightHandlers[i]) flightHandlers[i]()
        lastCmd = msg
        if (cmdHandler) cmdHandler()
    }

    function ensure(): void {
        if (started) return
        started = true
        kdlink.onMessage(dispatch)
    }

    function ensureLoop(): void {
        ensure()
        if (loopOn) return
        loopOn = true
        control.inBackground(function () {
            while (true) {
                if (sendTiltOn) {
                    bluetooth.uartWriteValue("x", input.acceleration(Dimension.X))
                    bluetooth.uartWriteValue("y", input.acceleration(Dimension.Y))
                }
                if (abOn) {
                    let b = 0
                    if (input.buttonIsPressed(Button.A)) b = 1
                    else if (input.buttonIsPressed(Button.B)) b = 2
                    bluetooth.uartWriteValue("b", b)
                }
                if (sonarOn) bluetooth.uartWriteValue("d", kdlink.sonarCm())
                basic.pause(100)
            }
        })
    }

    // ================= 低年級：一塊做完 =================

    /**
     * 打開藍牙，等平板連線：連上顯示打勾，斷線顯示打叉
     */
    //% blockId=kdsense_start_flight block="啟動飛行遙控" group="低年級：一塊做完" weight=100
    export function startFlight(): void {
        ensure()
        bluetooth.onBluetoothConnected(function () { basic.showIcon(IconNames.Yes) })
        bluetooth.onBluetoothDisconnected(function () { basic.showIcon(IconNames.No) })
        basic.showIcon(IconNames.No)
    }

    /**
     * 每 0.1 秒把傾斜的 x（轉彎）、y（機頭上下）傳給網頁
     */
    //% blockId=kdsense_send_tilt block="把傾斜傳給網頁" group="低年級：一塊做完" weight=90
    export function sendTilt(): void {
        sendTiltOn = true
        ensureLoop()
    }

    /**
     * 按住 A 加油門、按住 B 減油門
     */
    //% blockId=kdsense_ab_throttle block="用 A／B 鍵當油門" group="低年級：一塊做完" weight=80
    export function abThrottle(): void {
        abOn = true
        ensureLoop()
    }

    /**
     * 超音波接 P15：手越高，飛得越快
     */
    //% blockId=kdsense_sonar_throttle block="用超音波當油門" group="低年級：一塊做完" weight=70
    export function sonarThrottle(): void {
        sonarOn = true
        ensureLoop()
    }

    /**
     * 飛行島網頁傳來訊息時要做的事（星星、圓環、撞到、結束）
     */
    //% blockId=kdsense_on_flight block="當飛行島傳來 %evt" group="低年級：一塊做完" weight=60
    export function onFlight(evt: FlightEvent, handler: () => void): void {
        ensure()
        flightHandlers[evt] = handler
    }

    // ================= 一般版：自己拼 =================

    /**
     * 打開藍牙串口和酷丁狐連線。用這塊代替「藍牙 啟動串口服務」
     */
    //% blockId=kdsense_start block="啟動酷丁狐連線" group="一般版：自己拼" weight=50
    export function start(): void {
        ensure()
    }

    /**
     * 收到網頁傳來的指令（# 前面的文字）。用這塊代替「當藍牙串口收到 #」，接收端才不會被擋住
     */
    //% blockId=kdsense_on_cmd block="當收到網頁指令" group="一般版：自己拼" weight=40
    export function onCommand(handler: () => void): void {
        ensure()
        cmdHandler = handler
    }

    /**
     * 剛剛收到的網頁指令（例如 star、ring、crash、end）
     */
    //% blockId=kdsense_last_cmd block="收到的指令" group="一般版：自己拼" weight=35
    export function command(): string {
        return lastCmd
    }

    /**
     * 超音波接 P15（trig、echo 同一腳），量到的距離（公分），量不到是 0
     */
    //% blockId=kdsense_distance block="超音波距離（公分）" group="一般版：自己拼" weight=30
    export function distance(): number {
        return kdlink.sonarCm()
    }
}
