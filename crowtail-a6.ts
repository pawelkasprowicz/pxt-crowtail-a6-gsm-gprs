enum A6Dtmf {
    //% block="0"
    D0 = 0,
    //% block="1"
    D1 = 1,
    //% block="2"
    D2 = 2,
    //% block="3"
    D3 = 3,
    //% block="4"
    D4 = 4,
    //% block="5"
    D5 = 5,
    //% block="6"
    D6 = 6,
    //% block="7"
    D7 = 7,
    //% block="8"
    D8 = 8,
    //% block="9"
    D9 = 9,
    //% block="*"
    Star = 10,
    //% block="#"
    Hash = 11
}

//% color=#168BA0 icon="\uf095" weight=90
//% block="Crowtail A6 GSM/GPRS"
//% groups=['Modem', 'Calls', 'SMS', 'Events', 'DTMF']
namespace crowtail_a6 {

    const EVENT_ID = 5860

    let initialized = false
    let receiverStarted = false
    let receiverEnabled = false

    let busy = false
    let waiting = false
    let response = ""
    let result: number = 0
    let rxLine = ""

    let ringing = false
    let activeCall = false
    let dialing = false

    let callStart = 0
    let lastCallDuration = 0
    let caller = ""

    let headphoneVolume = 2
    let headphonesMuted = false
    let microphoneMuted = false

    let smsSender = ""
    let smsText = ""
    let smsDate = ""
    let smsTime = ""
    let smsSent = false

    let waitingSmsText = false
    let smsPrompt = false


    // ==============================
    // INTERNAL FUNCTIONS
    // ==============================

    function getResult(): number {
        return result
    }

    function emit(event: number): void {
        control.raiseEvent(EVENT_ID, event)
    }

    function startCall(): void {

        ringing = false
        dialing = false

        if (!activeCall) {

            activeCall = true
            callStart = input.runningTime()
            lastCallDuration = 0

            control.inBackground(function () {

                if (activeCall) {
                    command("AT+SNFS=0")
                }

                if (activeCall) {
                    command("AT+CAUDIO=1")
                }

                if (activeCall) {
                    command(
                        "AT+CLVL=" +
                        (headphonesMuted ? 8 : headphoneVolume + 4)
                    )
                }

                if (activeCall) {
                    command(
                        "AT+CMUT=" +
                        (microphoneMuted ? "1" : "0")
                    )
                }

                if (activeCall) {
                    emit(2)
                }
            })
        }
    }

    function stopCall(): void {

        let wasCall = activeCall || ringing || dialing

        if (activeCall) {

            lastCallDuration = Math.idiv(
                input.runningTime() - callStart,
                1000
            )
        }

        ringing = false
        activeCall = false
        dialing = false
        callStart = 0

        if (wasCall) {
            emit(3)
        }
    }

    function quotedFields(text: string): string[] {

        let fields: string[] = []
        let field = ""
        let inside = false

        for (let i = 0; i < text.length; i++) {

            let c = text.charAt(i)

            if (c == "\"") {

                if (inside) {
                    fields.push(field)
                    field = ""
                }

                inside = !inside

            } else if (inside) {

                field += c
            }
        }

        return fields
    }

    function processLine(line: string): void {

        if (waitingSmsText) {

            smsText = line
            waitingSmsText = false

            emit(4)

            return
        }

        line = line.trim()

        if (line.length == 0) {
            return
        }

        if (line == "RING") {

            if (!ringing && !activeCall) {

                caller = ""
                ringing = true

                emit(1)
            }

            return
        }

        if (line.indexOf("+CLIP:") == 0) {

            let fields = quotedFields(line)

            if (fields.length > 0) {
                caller = fields[0]
            }

            return
        }

        if (line.indexOf("+CMT:") == 0) {

            let fields = quotedFields(line)

            smsSender = ""
            smsText = ""
            smsDate = ""
            smsTime = ""

            if (fields.length > 0) {
                smsSender = fields[0]
            }

            for (let i = 1; i < fields.length; i++) {

                let comma = fields[i].indexOf(",")

                if (comma >= 0) {

                    smsDate = fields[i].substr(0, comma)

                    smsTime = fields[i].substr(
                        comma + 1,
                        8
                    )
                }
            }

            waitingSmsText = true

            return
        }

        if (line.indexOf("+CIEV:") == 0) {

            if (line.indexOf("\"CALL\"") >= 0) {

                if (line.charAt(line.length - 1) == "1") {

                    startCall()

                } else if (
                    line.charAt(line.length - 1) == "0"
                ) {

                    stopCall()
                }
            }

            return
        }

        if (line.indexOf("CONNECT") == 0) {

            startCall()

            if (waiting) {

                response += line + "\n"
                result = 1
            }

            return
        }

        if (
            line == "NO CARRIER" ||
            line == "BUSY" ||
            line == "NO ANSWER"
        ) {

            stopCall()

            if (waiting) {
                result = -1
            }

            return
        }

        if (waiting) {

            if (response.length < 2048) {
                response += line + "\n"
            }

            if (line == "OK") {

                result = 1

            } else if (
                line == "ERROR" ||
                line.indexOf("+CME ERROR") == 0 ||
                line.indexOf("+CMS ERROR") == 0
            ) {

                result = -1
            }
        }
    }

    function receiveData(): void {

        let data = serial.readString()

        for (let i = 0; i < data.length; i++) {

            let c = data.charAt(i)

            if (
                c == ">" &&
                smsPrompt &&
                rxLine.trim() == ""
            ) {

                rxLine = ""
                smsPrompt = false

            } else if (c == "\n") {

                processLine(rxLine)
                rxLine = ""

            } else if (c != "\r") {

                rxLine += c

                if (rxLine.length > 2048) {
                    rxLine = ""
                }
            }
        }
    }

    function lock(): void {

        while (busy) {
            basic.pause(10)
        }

        busy = true
    }

    function unlock(): void {
        busy = false
    }

    function commandLocked(
        cmd: string,
        timeout: number
    ): string {

        response = ""
        result = 0
        waiting = true

        serial.writeString(cmd + "\r")

        let start = input.runningTime()

        while (
            getResult() == 0 &&
            input.runningTime() - start < timeout
        ) {

            basic.pause(10)
        }

        waiting = false

        if (getResult() == 1) {
            return response
        }

        return ""
    }

    function command(
        cmd: string,
        timeout: number = 2000
    ): string {

        if (!initialized) {
            return ""
        }

        lock()

        let answer = commandLocked(cmd, timeout)

        unlock()

        return answer
    }

    function success(
        cmd: string,
        timeout: number = 2000
    ): boolean {

        return command(cmd, timeout).length > 0
    }

    function getValue(
        text: string,
        prefix: string
    ): string {

        let position = text.indexOf(prefix)

        if (position < 0) {
            return ""
        }

        let value = text.substr(
            position + prefix.length
        )

        let end = value.indexOf("\n")

        if (end >= 0) {
            value = value.substr(0, end)
        }

        return value.trim()
    }

    function validNumber(number: string): boolean {

        if (number.length == 0) {
            return false
        }

        for (let i = 0; i < number.length; i++) {

            let c = number.charAt(i)

            if (c == "+" && i == 0) {
                continue
            }

            if ("0123456789".indexOf(c) < 0) {
                return false
            }
        }

        return number != "+"
    }


    // ==============================
    // MODEM
    // ==============================

    //% block="initialize modem TX %tx RX %rx"
    //% block.loc.pl="inicjalizuj modem TX %tx RX %rx"
    //% tx.defl=SerialPin.P14
    //% rx.defl=SerialPin.P13
    //% group="Modem"
    //% weight=100
    export function init(
        tx: SerialPin,
        rx: SerialPin
    ): void {

        if (tx == rx) {
            return
        }

        lock()

        initialized = false
        receiverEnabled = false

        basic.pause(20)

        serial.redirect(
            tx,
            rx,
            BaudRate.BaudRate115200
        )

        serial.setRxBufferSize(128)

        basic.pause(500)

        serial.readString()

        rxLine = ""
        response = ""
        result = 0
        waiting = false

        ringing = false
        activeCall = false
        dialing = false

        callStart = 0
        lastCallDuration = 0
        caller = ""

        headphoneVolume = 2
        headphonesMuted = false
        microphoneMuted = false

        smsSender = ""
        smsText = ""
        smsDate = ""
        smsTime = ""
        smsSent = false

        waitingSmsText = false
        smsPrompt = false

        receiverEnabled = true

        if (!receiverStarted) {

            receiverStarted = true

            control.inBackground(function () {

                while (true) {

                    if (receiverEnabled) {
                        receiveData()
                    }

                    basic.pause(5)
                }
            })
        }

        basic.pause(100)

        let ready = false

        for (let i = 0; i < 3; i++) {

            if (commandLocked("AT", 1500) != "") {

                ready = true
                break
            }

            basic.pause(300)
        }

        if (ready) {

            commandLocked("ATE0", 1000)
            commandLocked("ATQ0", 1000)
            commandLocked("AT+CMEE=2", 1000)

            commandLocked("AT+CMGF=1", 2000)
            commandLocked("AT+CLIP=1", 2000)
            commandLocked("AT+CNMI=2,2,0,0,0", 2000)

            commandLocked("AT+SNFS=0", 2000)
        }

        initialized = ready

        unlock()
    }


    //% block="is modem ready"
    //% block.loc.pl="czy modem jest gotowy"
    //% group="Modem"
    //% weight=90
    export function isReady(): boolean {

        return success("AT")
    }


    //% block="is SIM ready"
    //% block.loc.pl="czy karta SIM jest gotowa"
    //% group="Modem"
    //% weight=80
    export function isSimReady(): boolean {

        let answer = command("AT+CPIN?")

        let status = getValue(answer, "+CPIN:")

        return status == "READY"
    }


    //% block="is network connected"
    //% block.loc.pl="czy połączono z siecią"
    //% group="Modem"
    //% weight=70
    export function isNetworkConnected(): boolean {

        let value = getValue(
            command("AT+CREG?"),
            "+CREG:"
        )

        let fields = value.split(",")

        if (fields.length < 2) {
            return false
        }

        let status = parseInt(fields[1])

        return status == 1 || status == 5
    }


    //% block="signal strength (percent)"
    //% block.loc.pl="siła sygnału (%)"
    //% group="Modem"
    //% weight=60
    export function signalStrength(): number {

        let value = getValue(
            command("AT+CSQ"),
            "+CSQ:"
        )

        if (value == "") {
            return 0
        }

        let rssi = parseInt(value.split(",")[0])

        if (!(rssi >= 0 && rssi <= 31)) {
            return 0
        }

        return Math.round(rssi * 100 / 31)
    }


    //% block="network operator"
    //% block.loc.pl="operator sieci"
    //% group="Modem"
    //% weight=50
    export function networkOperator(): string {

        let answer = command("AT+COPS?", 3000)

        let fields = quotedFields(answer)

        if (fields.length > 0) {

            let name = fields[0]

            if (name == "26001") return "Plus"
            if (name == "26002") return "T-Mobile"
            if (name == "26003") return "Orange"
            if (name == "26006") return "Play"

            return name
        }

        return ""
    }


    // ==============================
    // CALLS
    // ==============================

    //% block="call phone number %number"
    //% block.loc.pl="zadzwoń pod numer %number"
    //% group="Calls"
    //% weight=100
    export function call(number: string): void {

        if (!initialized || !validNumber(number)) {
            return
        }

        caller = number
        dialing = true

        if (command("ATD" + number + ";", 5000) == "") {

            if (!activeCall) {
                dialing = false
            }
        }
    }


    //% block="answer call"
    //% block.loc.pl="odbierz rozmowę"
    //% group="Calls"
    //% weight=90
    export function answer(): void {

        command("ATA", 5000)
    }


    //% block="end call"
    //% block.loc.pl="zakończ rozmowę"
    //% group="Calls"
    //% weight=80
    export function hangUp(): void {

        if (success("ATH", 3000)) {
            stopCall()
        }
    }


    //% block="is phone ringing"
    //% block.loc.pl="czy telefon dzwoni"
    //% group="Calls"
    //% weight=70
    export function isRinging(): boolean {

        return ringing
    }


    //% block="is call active"
    //% block.loc.pl="czy trwa rozmowa"
    //% group="Calls"
    //% weight=60
    export function isCallActive(): boolean {

        return activeCall
    }


    //% block="caller number"
    //% block.loc.pl="numer dzwoniącego"
    //% group="Calls"
    //% weight=50
    export function callerNumber(): string {

        return caller
    }


    //% block="call duration (seconds)"
    //% block.loc.pl="czas trwania rozmowy (s)"
    //% group="Calls"
    //% weight=40
    export function callDuration(): number {

        if (activeCall) {

            return Math.idiv(
                input.runningTime() - callStart,
                1000
            )
        }

        return lastCallDuration
    }


    //% block="set headphone volume %volume"
    //% block.loc.pl="ustaw głośność słuchawek %volume"
    //% volume.min=1
    //% volume.max=3
    //% volume.defl=2
    //% group="Calls"
    //% weight=30
    export function setVolume(volume: number): void {

        headphoneVolume = Math.round(
            Math.max(1, Math.min(3, volume))
        )

        if (!headphonesMuted && activeCall) {

            command(
                "AT+CLVL=" + (headphoneVolume + 4)
            )
        }
    }


    //% block="mute headphones %mute"
    //% block.loc.pl="wycisz słuchawki %mute"
    //% group="Calls"
    //% weight=25
    export function muteHeadphones(mute: boolean): void {

        headphonesMuted = mute

        if (activeCall) {

            if (mute) {

                command("AT+CLVL=8")

            } else {

                command(
                    "AT+CLVL=" + (headphoneVolume + 4)
                )
            }
        }
    }


    //% block="mute microphone %mute"
    //% block.loc.pl="wycisz mikrofon %mute"
    //% group="Calls"
    //% weight=20
    export function muteMicrophone(mute: boolean): void {

        microphoneMuted = mute

        if (activeCall) {

            command(
                "AT+CMUT=" + (mute ? "1" : "0")
            )
        }
    }


    // ==============================
    // SMS
    // ==============================

    //% block="send SMS to %number text %text"
    //% block.loc.pl="wyślij SMS na numer %number o treści %text"
    //% group="SMS"
    //% weight=100
    export function sendSMS(
        number: string,
        text: string
    ): void {

        if (
            !initialized ||
            !validNumber(number) ||
            text.indexOf(String.fromCharCode(26)) >= 0 ||
            text.indexOf(String.fromCharCode(27)) >= 0
        ) {

            smsSent = false

            emit(6)

            return
        }

        lock()

        smsSent = false

        if (commandLocked("AT+CMGF=1", 2000) == "") {

            unlock()

            emit(6)

            return
        }

        response = ""
        result = 0
        waiting = true
        smsPrompt = true

        serial.writeString(
            "AT+CMGS=\"" + number + "\"\r"
        )

        basic.pause(1000)

        if (getResult() == 0) {

            serial.writeString(text)

            basic.pause(200)

            let ctrlZ = pins.createBuffer(1)

            ctrlZ[0] = 26

            serial.writeBuffer(ctrlZ)

            let start = input.runningTime()

            while (
                getResult() == 0 &&
                input.runningTime() - start < 30000
            ) {

                basic.pause(20)
            }

            smsSent =
                getResult() == 1 &&
                response.indexOf("+CMGS:") >= 0

            if (getResult() == 0) {

                let escape = pins.createBuffer(1)

                escape[0] = 27

                serial.writeBuffer(escape)

                basic.pause(300)
            }
        }

        waiting = false
        smsPrompt = false

        unlock()

        if (smsSent) {

            emit(5)

        } else {

            emit(6)
        }
    }


    //% block="received SMS text"
    //% block.loc.pl="treść odebranego SMS"
    //% group="SMS"
    //% weight=90
    export function receivedText(): string {

        return smsText
    }


    //% block="SMS sender number"
    //% block.loc.pl="numer nadawcy SMS"
    //% group="SMS"
    //% weight=80
    export function senderNumber(): string {

        return smsSender
    }


    //% block="SMS date"
    //% block.loc.pl="data odebranego SMS"
    //% group="SMS"
    //% weight=70
    export function receivedDate(): string {

        return smsDate
    }


    //% block="SMS time"
    //% block.loc.pl="godzina odebranego SMS"
    //% group="SMS"
    //% weight=60
    export function receivedTime(): string {

        return smsTime
    }


    //% block="was SMS sent"
    //% block.loc.pl="czy SMS został wysłany"
    //% group="SMS"
    //% weight=50
    export function wasSmsSent(): boolean {

        return smsSent
    }


    //% block="delete all SMS"
    //% block.loc.pl="usuń wszystkie SMS"
    //% group="SMS"
    //% weight=40
    export function deleteAllSMS(): void {

        if (success("AT+CMGD=1,4", 10000)) {

            smsText = ""
            smsSender = ""
            smsDate = ""
            smsTime = ""
        }
    }


    // ==============================
    // EVENTS
    // ==============================

    //% block="on incoming call"
    //% block.loc.pl="gdy telefon dzwoni"
    //% group="Events"
    //% weight=100
    export function onIncomingCall(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 1, handler)
    }


    //% block="on call connected"
    //% block.loc.pl="gdy rozpoczęto rozmowę"
    //% group="Events"
    //% weight=90
    export function onCallConnected(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 2, handler)
    }


    //% block="on call ended"
    //% block.loc.pl="gdy zakończono rozmowę"
    //% group="Events"
    //% weight=80
    export function onCallEnded(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 3, handler)
    }


    //% block="on SMS received"
    //% block.loc.pl="gdy odebrano SMS"
    //% group="Events"
    //% weight=70
    export function onSmsReceived(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 4, handler)
    }


    //% block="on SMS sent"
    //% block.loc.pl="gdy wysłano SMS"
    //% group="Events"
    //% weight=60
    export function onSmsSent(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 5, handler)
    }


    //% block="on SMS sending error"
    //% block.loc.pl="gdy wystąpił błąd wysyłania SMS"
    //% group="Events"
    //% weight=50
    export function onSmsError(
        handler: () => void
    ): void {

        control.onEvent(EVENT_ID, 6, handler)
    }


    // ==============================
    // DTMF
    // ==============================

    //% block="send DTMF %digit for %duration ms"
    //% block.loc.pl="wyślij ton DTMF %digit przez %duration ms"
    //% duration.min=100
    //% duration.max=1000
    //% duration.defl=200
    //% group="DTMF"
    //% weight=100
    export function sendDTMF(
        digit: A6Dtmf,
        duration: number
    ): void {

        if (!activeCall || !initialized) {
            return
        }

        let character =
            "0123456789*#".charAt(digit)

        let time = Math.max(
            1,
            Math.min(
                10,
                Math.round(duration / 100)
            )
        )

        lock()

        commandLocked(
            "AT+VTD=" + time,
            2000
        )

        commandLocked(
            "AT+VTS=" + character,
            3000
        )

        unlock()
    }
}