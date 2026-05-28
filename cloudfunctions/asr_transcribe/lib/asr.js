const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const https = require('https');

function isConfigured() {
  return !!(process.env.TENCENT_SECRET_ID && process.env.TENCENT_SECRET_KEY);
}

function sign(secretKey, signStr) {
  return crypto.createHmac('sha1', secretKey).update(signStr).digest('base64');
}

async function downloadFile(fileID) {
  const res = await cloud.downloadFile({ fileID });
  return res.fileContent;
}

async function sentenceRecognition(audioBase64) {
  const secretId = process.env.TENCENT_SECRET_ID;
  const secretKey = process.env.TENCENT_SECRET_KEY;
  const region = process.env.TENCENT_ASR_REGION || 'ap-shanghai';
  const host = 'asr.tencentcloudapi.com';
  const service = 'asr';
  const action = 'SentenceRecognition';
  const version = '2019-06-14';
  const timestamp = Math.floor(Date.now() / 1000);

  const payload = JSON.stringify({
    ProjectId: 0,
    SubServiceType: 2,
    EngSerViceType: '16k_zh',
    SourceType: 1,
    VoiceFormat: 'mp3',
    UsrAudioKey: String(timestamp),
    Data: audioBase64,
    DataLen: Buffer.from(audioBase64, 'base64').length,
  });

  const hashedPayload = crypto.createHash('sha256').update(payload).digest('hex');
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const credentialScope = `${date}/${service}/tc3_request`;
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\n`;
  const signedHeaders = 'content-type;host';
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedPayload}`;
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${crypto.createHash('sha256').update(canonicalRequest).digest('hex')}`;
  const kDate = crypto.createHmac('sha256', 'TC3' + secretKey).update(date).digest();
  const kService = crypto.createHmac('sha256', kDate).update(service).digest();
  const kSigning = crypto.createHmac('sha256', kService).update('tc3_request').digest();
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  const authorization = `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Host: host,
        'X-TC-Action': action,
        'X-TC-Version': version,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Region': region,
        Authorization: authorization,
      },
      timeout: 18000,
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        try {
          const j = JSON.parse(raw);
          const result = j.Response && j.Response.Result;
          resolve(result || '');
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('ASR timeout')); });
    req.write(payload);
    req.end();
  });
}

async function speechToText(fileID) {
  if (!isConfigured()) {
    return { text: '', error: 'NOT_CONFIGURED', message: '未配置腾讯云 ASR 密钥' };
  }
  try {
    const buf = await downloadFile(fileID);
    const b64 = buf.toString('base64');
    const text = await sentenceRecognition(b64);
    return { text: (text || '').trim() };
  } catch (err) {
    console.error('ASR fail', err);
    return { text: '', error: 'ASR_FAIL', message: err.message || String(err) };
  }
}

module.exports = { isConfigured, speechToText };
