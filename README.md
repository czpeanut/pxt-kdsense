# 酷丁狐飛行島（pxt-kdsense）

魔法科學班「酷丁狐的科技實驗室」主題2「聲音與感應」第五課的積木，內含「酷丁狐連線」接收端第 2 版。
第五課下載一次之後，第六～八課（運動會、旋鈕賽車、體感指揮家）都在網頁上寫程式，不用再開 MakeCode、不用再下載。

搭配網頁：https://czpeanut.github.io/micro-remote/

## 加入擴展

MakeCode → 擴展 → 在搜尋框貼上 `https://github.com/czpeanut/pxt-kdsense`。
加入時如果問要不要移除「廣播」，選移除。擴展已經設定好「不需配對」。

## 積木

| 版本 | 積木 |
|---|---|
| 低年級：一塊做完 | 啟動飛行遙控、把傾斜傳給網頁、用 A／B 鍵當油門、用超音波當油門、當飛行島傳來［星星／圓環／撞到／結束］ |
| 一般版：自己拼 | 啟動酷丁狐連線、當收到網頁指令、收到的指令、超音波距離（公分） |

一般版其他部分用 MakeCode 內建的藍牙積木自己拼（`藍牙串口 寫入數值`），但有兩個地方一定要用這個擴展的積木：

- 用「啟動酷丁狐連線」，不要用「藍牙 啟動串口服務」以外的方式開藍牙。
- 用「當收到網頁指令」，**不要用「當藍牙串口收到 #」**：那塊會把接收端的訊息搶走，第六課就切不到接收端。

## 第五課範例（低年級）

```blocks
kdsense.startFlight()
kdsense.sendTilt()
kdsense.abThrottle()
kdsense.sonarThrottle()
kdsense.onFlight(FlightEvent.Star, function () {
    basic.showIcon(IconNames.Diamond)
})
kdsense.onFlight(FlightEvent.Ring, function () {
    basic.showIcon(IconNames.Target)
})
kdsense.onFlight(FlightEvent.Crash, function () {
    basic.showIcon(IconNames.Skull)
})
kdsense.onFlight(FlightEvent.End, function () {
    basic.showIcon(IconNames.Happy)
})
```

## 第五課範例（一般版）

```blocks
let 油門 = 0
kdsense.start()
bluetooth.onBluetoothConnected(function () {
    basic.showIcon(IconNames.Yes)
})
bluetooth.onBluetoothDisconnected(function () {
    basic.showIcon(IconNames.No)
})
kdsense.onCommand(function () {
    if (kdsense.command() == "star") {
        basic.showIcon(IconNames.Diamond)
    } else if (kdsense.command() == "crash") {
        basic.showIcon(IconNames.Skull)
    }
})
basic.forever(function () {
    bluetooth.uartWriteValue("x", input.acceleration(Dimension.X))
    bluetooth.uartWriteValue("y", input.acceleration(Dimension.Y))
    if (input.buttonIsPressed(Button.A)) {
        油門 = 1
    } else if (input.buttonIsPressed(Button.B)) {
        油門 = 2
    } else {
        油門 = 0
    }
    bluetooth.uartWriteValue("b", 油門)
    bluetooth.uartWriteValue("d", kdsense.distance())
    basic.pause(100)
})
```

## 接線

超音波 P15（trig、echo 同一腳）。第七課再接旋鈕 P1、五鍵按鍵 P2。接收端不管學生的程式有沒有用到，全部感應器都會帶著。

## 注意：藍牙連線時不要播聲音

micro:bit V2 連著藍牙時播放聲音，可能會當機（哭臉＋070）。這個擴展和接收端裡沒有任何聲音，聲音都由平板網頁發出。

## 酷丁狐連線（接收端）第 2 版

- **遊戲模式**（平常開機）：學生自己寫的程式照常執行，藍牙開著等網頁來問。
- **接收端模式**：網頁送 `KDWEB#`，micro:bit 記下記號後自動重新開機，開機時看到記號就擦掉、改當接收端，學生的程式不啟動。
- 拔電、按背面重設鈕、網頁送 `BYE#`，或斷線超過 1 分鐘，就回到學生的遊戲。

和主題1 深海探險擴展的第 1 版完全相容（`V?`、`KDWEB`、`L`、`C`、`S`、`T1`／`T0`、`BYE`、按鈕 `A` `B` `AB` `G` `P`、傾斜 `T`x,y），再加上這些（都用 `#` 結尾）：

| 網頁 → micro:bit | micro:bit 回 | 說明 |
|---|---|---|
| `V?` | `VG2`／`VW2` | 版本（遊戲模式／接收端模式） |
| `F?` | `F2:X,K,U,N,E,M,R,W,Z,D,H,Q,Y,?` | 功能清單 |
| `O`頻道毫秒（如 `OX50`、`OK0`） | 見下 | 開始／停止定時回報，最快 20 毫秒 |
| 頻道 `X` | `X`x,y,z | 加速度 |
| 頻道 `K` | `K`0～1023 | 旋鈕 P1 |
| 頻道 `U` | `U`公分 | 超音波 P15 |
| 頻道 `N`／`E`／`M` | `N`光線／`E`溫度／`M`音量 | 板子內建感應器 |
| 頻道 `0`／`1`／`2` | `R`腳,值 | P0／P1／P2 類比讀取 |
| `EW1`／`EW0` | `W`最大力道 | 揮動：揮完一下送一次（1500 以上算揮動） |
| `EZ1`／`EZ0` | `Z`間隔毫秒 | 揮一拍（1800 以上、間隔 0.3 秒以上）；第一拍或停太久送 `Z0` |
| `ED1`／`ED0` | `D`1～5，放開 `D0` | 五鍵按鍵 P2 |
| `EH1`／`EH0` | `H`ABP（如 `H100`） | A、B、標誌的按住狀態，有變化才送 |
| `EQ1`／`EQ0` | `Q`up／down／left／right／faceup／facedown／fall／shake | 手勢 |
| `YD`腳`,`0或1 | — | 數位輸出 |
| `YA`腳`,`0～1023 | — | 類比輸出 |
| `YS`腳`,`角度 | — | 伺服馬達 |
| `?X` `?K` `?U` `?N` `?E` `?M` `?A`腳 `?D`腳 | `=X,`… `=A1,`… | 只讀一次 |

斷線時所有頻道和事件自動關掉，重新連上要再開一次。

#### Metadata (used for search, rendering)

* for PXT/microbit
