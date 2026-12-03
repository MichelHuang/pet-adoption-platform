import * as nsfwjs from 'nsfwjs';
import { SENSITIVE_WORDS } from './sensitiveWords';

// ── NSFW 图片检测（nsfwjs，浏览器本地推理）─────────────────────────────────────
let _model: nsfwjs.NSFWJS | null = null;
let _loading: Promise<nsfwjs.NSFWJS> | null = null;

async function getNsfwModel(): Promise<nsfwjs.NSFWJS> {
  if (_model) return _model;
  if (_loading) return _loading;
  _loading = nsfwjs.load().then(m => {
    _model = m;
    _loading = null;
    return m;
  });
  return _loading;
}

// 组件挂载时预热，避免第一次检测时卡顿
export function preloadNsfwModel() {
  getNsfwModel().catch(() => {});
}

export async function checkImageSafe(src: string): Promise<{ safe: boolean; reason?: string }> {
  try {
    const model = await getNsfwModel();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload  = () => resolve();
      img.onerror = () => reject();
      img.src = src;
    });
    const preds = await model.classify(img);
    const get = (name: string) => preds.find(p => p.className === name)?.probability ?? 0;
    if (get('Porn') > 0.65 || get('Hentai') > 0.65) {
      return { safe: false, reason: '检测到不适宜的图片内容（涉黄/成人图片）' };
    }
    return { safe: true };
  } catch {
    // 检测失败（网络/跨域等）时放行，不阻断用户
    return { safe: true };
  }
}

// ── 中文敏感词检测 ────────────────────────────────────────────────────────────
export function checkTextSafe(text: string): { safe: boolean; word?: string } {
  const normalized = text.toLowerCase().replace(/\s+/g, '');
  for (const word of SENSITIVE_WORDS) {
    if (normalized.includes(word.toLowerCase())) {
      return { safe: false, word };
    }
  }
  return { safe: true };
}
