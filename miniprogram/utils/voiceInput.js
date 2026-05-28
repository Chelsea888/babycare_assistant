const MIN_RECORD_MS = 500;

function createRecorderController(callbacks) {
  const recorder = wx.getRecorderManager();
  let state = 'idle';
  let pressStartAt = 0;
  let stopHandled = false;
  const cbs = callbacks || {};

  function setIdle() {
    state = 'idle';
    stopHandled = false;
  }

  recorder.onStart(() => {
    if (state === 'starting') state = 'recording';
  });

  recorder.onStop((res) => {
    const wasActive = state === 'stopping' || state === 'recording' || state === 'starting';
    setIdle();
    if (!wasActive) return;
    const duration = (res && res.duration) ? res.duration : (Date.now() - pressStartAt);
    if (duration < MIN_RECORD_MS) {
      if (cbs.onTooShort) cbs.onTooShort();
      return;
    }
    if (cbs.onStop) cbs.onStop(res);
  });

  recorder.onError((err) => {
    const errMsg = (err && err.errMsg) || '';
    const wasActive = state !== 'idle';
    setIdle();
    if (!wasActive) return;
    if (/not start|not recording|is recording|interrupted/i.test(errMsg)) return;
    if (cbs.onError) cbs.onError(err);
  });

  function safeStop() {
    if (stopHandled) return;
    stopHandled = true;
    state = 'stopping';
    recorder.stop();
  }

  return {
    pressStart() {
      if (state !== 'idle') return false;
      state = 'starting';
      pressStartAt = Date.now();
      stopHandled = false;
      try {
        recorder.start({
          duration: 60000,
          sampleRate: 16000,
          numberOfChannels: 1,
          encodeBitRate: 48000,
          format: 'mp3',
        });
        state = 'recording';
        return true;
      } catch (e) {
        setIdle();
        return false;
      }
    },
    pressEnd() {
      if (state === 'idle' || state === 'stopping') return false;
      const elapsed = Date.now() - pressStartAt;
      if (state === 'starting' && elapsed < 200) {
        setIdle();
        if (cbs.onTooShort) cbs.onTooShort();
        try { recorder.stop(); } catch (e) { /* ignore */ }
        return false;
      }
      if (state === 'recording' || state === 'starting') {
        safeStop();
        return true;
      }
      return false;
    },
    cancel() {
      if (state === 'idle') return;
      if (state === 'recording' || state === 'starting') {
        try { safeStop(); } catch (e) { setIdle(); }
      } else {
        setIdle();
      }
    },
    isActive() {
      return state !== 'idle';
    },
  };
}

module.exports = { createRecorderController, MIN_RECORD_MS };
