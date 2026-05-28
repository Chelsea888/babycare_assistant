const cloud = require('wx-server-sdk');
const asr = require('./lib/asr');

const CLOUD_ENV_ID = process.env.TCB_ENV || 'cloud1-d7gmlhipx4c26e559';
cloud.init({ env: CLOUD_ENV_ID });

exports.main = async (event) => {
  try {
    if (event.action === 'asrStatus') {
      const configured = asr.isConfigured();
      return {
        success: true,
        configured,
        message: configured ? 'ASR 已配置' : '请配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY',
      };
    }

    if (!event.fileID) {
      return { success: false, error: '缺少 fileID' };
    }

    const meta = await asr.speechToText(event.fileID);
    const text = (meta.text || '').trim();
    if (!text) {
      return {
        success: false,
        asrError: meta.error,
        asrMessage: meta.message || '未识别到内容',
        asrNotConfigured: meta.error === 'NOT_CONFIGURED',
      };
    }
    return { success: true, recognizedText: text };
  } catch (err) {
    console.error('asr_transcribe', err);
    return { success: false, error: err.message || String(err) };
  }
};
