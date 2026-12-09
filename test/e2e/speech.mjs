// This function is serialized by Playwright and runs before the app loads.
export function installSpeechStubs({ recognition, synthesis }) {
  const speech = window.testSpeech = {
    utterances: [],
    rates: [],
    recognizers: [],
    holdPlayback: false,
    pending: null,
    finishPlayback() {
      const utterance = this.pending
      this.pending = null
      utterance?.onend?.()
    },
  }

  Object.defineProperty(window, 'speechSynthesis', {
    value: synthesis ? {
      getVoices: () => [],
      speak(utterance) {
        speech.utterances.push({ text: utterance.text, lang: utterance.lang })
        speech.rates.push(utterance.rate)
        speech.pending = utterance
        if (!speech.holdPlayback) queueMicrotask(() => {
          if (speech.pending === utterance) speech.finishPlayback()
        })
      },
      cancel() { speech.pending = null },
    } : undefined,
  })
  window.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }

  class FakeRecognition {
    start() {
      speech.recognizers.push(this)
      queueMicrotask(() => {
        if (this.aborted) return
        if (recognition === 'denied') this.onerror?.({ error: 'not-allowed' })
        else this.onstart?.()
      })
    }

    abort() { this.aborted = true }

    // Deliberately allow delivery after abort to model a queued browser callback.
    result(transcript, confidence) {
      const final = [{ transcript, confidence }]
      final.isFinal = true
      this.onresult?.({ resultIndex: 0, results: [final] })
    }
  }

  for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) {
    Object.defineProperty(window, name, {
      value: recognition === 'absent' ? undefined : FakeRecognition,
    })
  }
}
