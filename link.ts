/**
 * 酷丁狐連線 第 2 版（接收端，主題2「聲音與感應」）
 * 沒有積木，學生看不到。專案用了這個擴展，接收端就一起下載進 micro:bit。
 * 第五課下載一次之後，第六～八課和之後所有網頁功能都靠它，所以感應器一次全部帶齊。
 *
 * 兩種模式（和主題1 深海探險相同）：
 *  遊戲模式（平常開機）：學生自己寫的程式照常執行；藍牙開著，等網頁來問。
 *  接收端模式：網頁送 KDWEB# → 記下記號 → 自動重新開機 → 開機看到記號就擦掉，改當接收端。
 *    學生的程式不啟動；拔電、按背面重設鈕、網頁送 BYE#，或斷線超過 1 分鐘，就回到遊戲模式。
 *  接收端不播任何聲音（藍牙連著時播聲音會當機 070），聲音都由平板網頁發出。
 *
 * 網頁 → micro:bit（# 結尾）
 *  V?            問版本：VG2（遊戲模式）／VW2（接收端模式）
 *  F?            問功能清單：F2:X,K,U,N,E,M,R,W,Z,D,H,Q,Y,?
 *  KDWEB  BYE    切到接收端／回到遊戲模式（都會重新開機）
 *  L+25 碼       整個畫面，每碼 0～9 是亮度，由左上往右、一列一列
 *  C             清空畫面
 *  S+文字        捲動顯示文字
 *  T1 / T0       每 0.1 秒回報傾斜 Tx,y（和主題1 相同）
 *  O<頻道><毫秒> 開始定時回報，0 是停止，最快 20 毫秒：
 *                X 加速度 x,y,z　K 旋鈕 P1　U 超音波 P15（公分）　N 光線　E 溫度　M 音量
 *                0／1／2 腳位 P0／P1／P2 類比讀取
 *  E<事件><1/0>  打開／關掉事件回報：
 *                W 揮動（揮完一下送最大力道）　Z 揮一拍（送和上一拍的間隔毫秒）
 *                D 五鍵按鍵 P2（按下送 1～5，放開送 0）　H 按住狀態（A、B、標誌，有變化才送）
 *                Q 手勢（向上、向下、翻面…）
 *  YD<腳>,<0/1>  數位輸出　YA<腳>,<0～1023> 類比輸出　YS<腳>,<角度> 伺服馬達
 *  ?X ?K ?U ?N ?E ?M ?A<腳> ?D<腳>  只讀一次，回 =X,… =K,… =A1,…
 *
 * micro:bit → 網頁（# 結尾）
 *  A、B、AB、G（搖晃）、P（碰觸標誌）　Tx,y
 *  Xx,y,z　Kv　Ucm　Nv　Ev　Mv　R<腳>,v　W力道　Z間隔　D鍵　H<A><B><標誌>　Q手勢　=…
 */
namespace kdlink {
    const FLAG = "kdweb"
    export const VERSION = 2
    const FEATURES = "X,K,U,N,E,M,R,W,Z,D,H,Q,Y,?"
    let uartOn = false
    let forward: (msg: string) => void = null
    let webMode = false
    let connected = false
    let lastSeen = 0

    // 定時頻道：每個頻道的週期（0＝關）和上次送出的時間
    const CH = "XKUNEM012"
    let period: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    let lastAt: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    let tiltOld = false
    let evSwing = false, evBeat = false, evKeys = false, evHold = false, evGest = false

    function send(s: string): void {
        if (connected) bluetooth.uartWriteString(s + "#")
    }

    /** 藍牙只開一次；擴展的積木也透過這裡收訊息 */
    export function ensureUart(): void {
        if (uartOn) return
        uartOn = true
        bluetooth.startUartService()
        bluetooth.onUartDataReceived(serial.delimiters(Delimiters.Hash), function () {
            const msg = bluetooth.uartReadUntil(serial.delimiters(Delimiters.Hash))
            lastSeen = control.millis()
            if (msg == "V?") {
                bluetooth.uartWriteString((webMode ? "VW" : "VG") + VERSION + "#")
            } else if (msg == "F?") {
                bluetooth.uartWriteString("F" + VERSION + ":" + FEATURES + "#")
            } else if (msg == "KDWEB") {
                if (webMode) bluetooth.uartWriteString("VW" + VERSION + "#")
                else {
                    settings.writeNumber(FLAG, 1)
                    basic.pause(100)
                    control.reset()
                }
            } else if (webMode) {
                handleWeb(msg)
            } else if (forward) {
                forward(msg)
            }
        })
    }

    /** 擴展的積木用：遊戲模式時，把其他訊息轉給它 */
    export function onMessage(handler: (msg: string) => void): void {
        forward = handler
        ensureUart()
    }

    /** 現在是不是接收端模式 */
    export function isWebMode(): boolean {
        return webMode
    }

    // ---------- 感應器 ----------
    /** 超音波 P15（trig、echo 同一腳），回傳公分，量不到回 0 */
    export function sonarCm(): number {
        const p = DigitalPin.P15
        pins.setPull(p, PinPullMode.PullNone)
        pins.digitalWritePin(p, 0)
        control.waitMicros(2)
        pins.digitalWritePin(p, 1)
        control.waitMicros(10)
        pins.digitalWritePin(p, 0)
        const d = pins.pulseIn(p, PulseValue.High, 400 * 58)
        return Math.idiv(d, 58)
    }

    /** 五鍵按鍵 P2：按下的是第幾鍵（A＝1 … E＝5），沒按回 0（門檻和 Tinker Kit 相同） */
    export function keyNow(): number {
        const a = pins.analogReadPin(AnalogPin.P2)
        if (a < 10) return 1
        if (a >= 40 && a <= 60) return 2
        if (a >= 80 && a <= 110) return 3
        if (a >= 130 && a <= 150) return 4
        if (a >= 530 && a <= 560) return 5
        return 0
    }

    function analogPin(n: number): number {
        if (n == 0) return pins.analogReadPin(AnalogPin.P0)
        if (n == 1) return pins.analogReadPin(AnalogPin.P1)
        return pins.analogReadPin(AnalogPin.P2)
    }

    function readCh(i: number): string {
        if (i == 0) return "X" + input.acceleration(Dimension.X) + "," + input.acceleration(Dimension.Y) + "," + input.acceleration(Dimension.Z)
        if (i == 1) return "K" + pins.analogReadPin(AnalogPin.P1)
        if (i == 2) return "U" + sonarCm()
        if (i == 3) return "N" + input.lightLevel()
        if (i == 4) return "E" + input.temperature()
        if (i == 5) return "M" + input.soundLevel()
        return "R" + (i - 6) + "," + analogPin(i - 6)
    }

    function digitalPin(n: number): DigitalPin {
        if (n == 0) return DigitalPin.P0
        if (n == 1) return DigitalPin.P1
        return DigitalPin.P2
    }
    function analogOut(n: number): AnalogPin {
        if (n == 0) return AnalogPin.P0
        if (n == 1) return AnalogPin.P1
        return AnalogPin.P2
    }

    function resetStreams(): void {
        for (let i = 0; i < period.length; i++) period[i] = 0
        tiltOld = false
        evSwing = false; evBeat = false; evKeys = false; evHold = false; evGest = false
    }

    function handleWeb(msg: string): void {
        const c = msg.charAt(0)
        if (c == "L" && msg.length >= 26) {
            for (let i = 0; i < 25; i++) {
                const v = parseInt(msg.charAt(i + 1))
                const x = i % 5
                const y = Math.idiv(i, 5)
                if (v > 0) led.plotBrightness(x, y, Math.min(255, v * 28 + 3))
                else led.unplot(x, y)
            }
        } else if (msg == "C") {
            basic.clearScreen()
        } else if (msg == "T1") {
            tiltOld = true
        } else if (msg == "T0") {
            tiltOld = false
        } else if (c == "S") {
            const text = msg.substr(1)
            control.inBackground(function () {
                basic.showString(text)
            })
        } else if (c == "O" && msg.length >= 3) {
            const i = CH.indexOf(msg.charAt(1))
            if (i >= 0) {
                let ms = parseInt(msg.substr(2))
                if (!(ms > 0)) ms = 0
                else if (ms < 20) ms = 20
                period[i] = ms
                lastAt[i] = 0
            }
        } else if (c == "E" && msg.length == 3) {
            const on = msg.charAt(2) == "1"
            const e = msg.charAt(1)
            if (e == "W") evSwing = on
            else if (e == "Z") evBeat = on
            else if (e == "D") evKeys = on
            else if (e == "H") evHold = on
            else if (e == "Q") evGest = on
        } else if (c == "Y" && msg.length >= 5) {
            const kind = msg.charAt(1)
            const p = parseInt(msg.charAt(2))
            const v = parseInt(msg.substr(4))
            if (p >= 0 && p <= 2) {
                if (kind == "D") pins.digitalWritePin(digitalPin(p), v ? 1 : 0)
                else if (kind == "A") pins.analogWritePin(analogOut(p), Math.constrain(v, 0, 1023))
                else if (kind == "S") pins.servoWritePin(analogOut(p), Math.constrain(v, 0, 180))
            }
        } else if (c == "?") {
            const k = msg.charAt(1)
            const i = CH.indexOf(k)
            if (k == "A" || k == "D") {
                const p = parseInt(msg.charAt(2))
                if (p >= 0 && p <= 2) send("=" + k + p + "," + (k == "A" ? analogPin(p) : pins.digitalReadPin(digitalPin(p))))
            } else if (i >= 0) {
                const r = readCh(i)
                send("=" + r.charAt(0) + "," + r.substr(1))
            }
        } else if (msg == "BYE") {
            basic.pause(100)
            control.reset()
        }
    }

    function gestureWord(g: Gesture): string {
        if (g == Gesture.LogoUp) return "up"
        if (g == Gesture.LogoDown) return "down"
        if (g == Gesture.TiltLeft) return "left"
        if (g == Gesture.TiltRight) return "right"
        if (g == Gesture.ScreenUp) return "faceup"
        if (g == Gesture.ScreenDown) return "facedown"
        if (g == Gesture.FreeFall) return "fall"
        return "shake"
    }
    function onGest(g: Gesture): void {
        input.onGesture(g, function () { if (evGest) send("Q" + gestureWord(g)) })
    }

    // 接收端模式：永遠不結束，所以學生的程式（排在後面）不會啟動
    function runReceiver(): void {
        webMode = true
        lastSeen = control.millis()
        bluetooth.onBluetoothConnected(function () {
            connected = true
            lastSeen = control.millis()
        })
        bluetooth.onBluetoothDisconnected(function () {
            connected = false
            resetStreams()
            lastSeen = control.millis()
        })
        ensureUart()
        input.onButtonPressed(Button.A, function () { send("A") })
        input.onButtonPressed(Button.B, function () { send("B") })
        input.onButtonPressed(Button.AB, function () { send("AB") })
        input.onGesture(Gesture.Shake, function () { send("G"); if (evGest) send("Qshake") })
        input.onLogoEvent(TouchButtonEvent.Pressed, function () { send("P") })
        onGest(Gesture.LogoUp); onGest(Gesture.LogoDown); onGest(Gesture.TiltLeft); onGest(Gesture.TiltRight)
        onGest(Gesture.ScreenUp); onGest(Gesture.ScreenDown); onGest(Gesture.FreeFall)
        // 等網頁連回來的時候，中間亮一個點
        basic.clearScreen()
        led.plot(2, 2)
        let swingMax = 0, lastBeat = 0, lastKey = 0, keyAt = 0, lastHold = "", tiltAt = 0
        while (true) {
            const now = control.millis()
            if (connected) {
                if (tiltOld && now - tiltAt >= 100) {
                    tiltAt = now
                    send("T" + input.acceleration(Dimension.X) + "," + input.acceleration(Dimension.Y))
                }
                for (let i = 0; i < period.length; i++) {
                    if (period[i] > 0 && now - lastAt[i] >= period[i]) {
                        lastAt[i] = now
                        send(readCh(i))
                    }
                }
                if (evSwing || evBeat) {
                    const s = input.acceleration(Dimension.Strength)
                    if (evSwing) {
                        if (s > 1500) { if (s > swingMax) swingMax = s }
                        else if (swingMax > 0) { send("W" + swingMax); swingMax = 0 }
                    }
                    if (evBeat && s > 1800 && now - lastBeat > 300) {
                        const gap = now - lastBeat
                        lastBeat = now
                        send("Z" + (gap < 2000 ? gap : 0))
                    }
                }
                if (evKeys && now - keyAt >= 40) {
                    keyAt = now
                    const k = keyNow()
                    if (k != lastKey) { lastKey = k; send("D" + k) }
                }
                if (evHold) {
                    const h = (input.buttonIsPressed(Button.A) ? "1" : "0") + (input.buttonIsPressed(Button.B) ? "1" : "0") + (input.logoIsPressed() ? "1" : "0")
                    if (h != lastHold) { lastHold = h; send("H" + h) }
                }
            } else if (control.millis() - lastSeen > 60000) {
                // 斷線超過 1 分鐘沒連回來，就回到學生的遊戲
                control.reset()
            }
            basic.pause(20)
        }
    }

    // ---- 開機時決定模式 ----
    if (settings.exists(FLAG)) {
        settings.remove(FLAG)
        runReceiver()
    } else {
        ensureUart()
    }
}
