import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, MapPin, MessageSquare, ArrowLeft, Loader2, Sparkles, Plus, Tag } from 'lucide-react';
import { cn } from '../lib/utils';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import { locate } from '../lib/amap';
import { preloadNsfwModel, checkImageSafe, checkTextSafe } from '../lib/moderation';

const CATEGORIES = [
  { id: 'cat',       label: '猫咪' },
  { id: 'dog',       label: '狗狗' },
  { id: 'hamster',   label: '仓鼠' },
  { id: 'rabbit',    label: '兔子' },
  { id: 'bird',      label: '鸟类' },
  { id: 'fish',      label: '鱼类' },
  { id: 'reptile',   label: '爬宠' },
  { id: 'insect',    label: '昆虫' },
  { id: 'amphibian', label: '两栖' },
  { id: 'exotic',    label: '异宠' },
  { id: 'other',     label: '其他' },
];

const CATEGORY_EN: Record<string, string> = {
  cat: 'cat', dog: 'dog', hamster: 'hamster', rabbit: 'rabbit',
  bird: 'parrot bird', fish: 'pet fish', reptile: 'reptile lizard',
  insect: 'insect beetle', amphibian: 'frog amphibian',
  exotic: 'exotic pet hedgehog', other: 'cute pet',
};

const BREEDS: Record<string, string[]> = {
  cat:       ['英国短毛猫','布偶猫','银渐层','美国短毛猫','暹罗猫','缅因猫','波斯猫','折耳猫','孟加拉猫','俄罗斯蓝猫','田园猫'],
  dog:       ['金毛寻回犬','拉布拉多','泰迪/贵宾犬','柯基','哈士奇','萨摩耶','博美','柴犬','比熊','边牧','阿拉斯加','马尔济斯','雪纳瑞','法国斗牛犬','中华田园犬'],
  hamster:   ['加卡利亚','坎贝尔','黄金仓鼠','罗伯罗夫斯基','三线仓鼠'],
  rabbit:    ['荷兰矮兔','狮子兔','安哥拉兔','道奇兔','垂耳兔'],
  bird:      ['虎皮鹦鹉','玄凤鹦鹉','和尚鹦鹉','文鸟','金丝雀','八哥'],
  fish:      ['金鱼','锦鲤','热带鱼','孔雀鱼','斗鱼','龙鱼'],
  reptile:   ['蜥蜴','球蟒','玉米蛇','陆龟','水龟','变色龙'],
  insect:    ['独角仙','锹甲','蝴蝶','蟋蟀','螳螂','竹节虫'],
  amphibian: ['树蛙','角蛙','蝾螈','守宫','钟角蛙'],
  exotic:    ['刺猬','蜜袋鼯','花栗鼠','龙猫','雪貂'],
  other:     [],
};

const BREED_EN: Record<string, string> = {
  '英国短毛猫':'British Shorthair','布偶猫':'Ragdoll cat','银渐层':'chinchilla silver cat',
  '美国短毛猫':'American Shorthair','暹罗猫':'Siamese cat','缅因猫':'Maine Coon',
  '波斯猫':'Persian cat','折耳猫':'Scottish Fold','孟加拉猫':'Bengal cat',
  '俄罗斯蓝猫':'Russian Blue','田园猫':'tabby cat',
  '金毛寻回犬':'Golden Retriever','拉布拉多':'Labrador','泰迪/贵宾犬':'Poodle',
  '柯基':'Corgi','哈士奇':'Husky','萨摩耶':'Samoyed','博美':'Pomeranian',
  '柴犬':'Shiba Inu','比熊':'Bichon Frise','边牧':'Border Collie',
  '阿拉斯加':'Alaskan Malamute','马尔济斯':'Maltese','雪纳瑞':'Schnauzer',
  '法国斗牛犬':'French Bulldog','中华田园犬':'mixed breed dog',
  '加卡利亚':'djungarian hamster','坎贝尔':'Campbell hamster','黄金仓鼠':'golden hamster',
  '罗伯罗夫斯基':'roborovski hamster','三线仓鼠':'striped hamster',
  '荷兰矮兔':'Netherland Dwarf rabbit','狮子兔':'Lionhead rabbit',
  '安哥拉兔':'Angora rabbit','道奇兔':'Dutch rabbit','垂耳兔':'lop rabbit',
  '虎皮鹦鹉':'budgerigar parakeet','玄凤鹦鹉':'cockatiel','和尚鹦鹉':'monk parakeet',
  '文鸟':'java sparrow','金丝雀':'canary bird','八哥':'myna bird',
  '金鱼':'goldfish','锦鲤':'koi fish','热带鱼':'tropical fish',
  '孔雀鱼':'guppy fish','斗鱼':'betta fish','龙鱼':'arowana fish',
  '蜥蜴':'lizard pet','球蟒':'ball python','玉米蛇':'corn snake',
  '陆龟':'tortoise pet','水龟':'turtle pet','变色龙':'chameleon',
  '独角仙':'rhinoceros beetle','锹甲':'stag beetle','蝴蝶':'butterfly',
  '蟋蟀':'cricket insect','螳螂':'praying mantis','竹节虫':'stick insect',
  '树蛙':'tree frog','角蛙':'pacman frog','蝾螈':'salamander',
  '守宫':'gecko','钟角蛙':'horned frog',
  '刺猬':'hedgehog pet','蜜袋鼯':'sugar glider','花栗鼠':'chipmunk',
  '龙猫':'chinchilla','雪貂':'ferret',
};

const PRESET_TAGS = ['暖心瞬间', '狗狗日记', '猫咪日记', '救助故事', '领养经验', '萌宠日常', '治愈系'];

const DRAFT_KEY = 'pet_post_draft';

export default function PublishPost() {
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const [title, setTitle]           = useState('');
  const [content, setContent]       = useState('');
  const [images, setImages]         = useState<string[]>([]);
  const [category, setCategory]     = useState('');
  const [tags, setTags]             = useState<string[]>([]);
  const [showTagInput, setShowTagInput] = useState(false);
  const [tagInput, setTagInput]     = useState('');
  const [showLocation, setShowLocation] = useState(true);
  const [allowComment, setAllowComment] = useState(true);
  const [locationName, setLocationName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState('');
  const [showDraftDialog, setShowDraftDialog] = useState(false);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [originalDraft, setOriginalDraft] = useState<any>(null);
  const [checkingImg, setCheckingImg] = useState(false);
  const [violation, setViolation]   = useState<{ type: 'image' | 'text'; reason: string } | null>(null);

  // Unsplash
  const [showUnsplash, setShowUnsplash]   = useState(false);
  const [uqCategory, setUqCategory]       = useState('');
  const [uqBreed, setUqBreed]             = useState('');
  const [uqCount, setUqCount]             = useState(1);
  const [uqResults, setUqResults]         = useState<{ id: string; thumb: string; url: string }[]>([]);
  const [uqSelected, setUqSelected]       = useState<Set<string>>(new Set());
  const [uqLoading, setUqLoading]         = useState(false);
  const [uqError, setUqError]             = useState('');
  const [uqRefreshLeft, setUqRefreshLeft] = useState(3);

  const fileInputRef   = useRef<HTMLInputElement>(null);
  const tagInputRef    = useRef<HTMLInputElement>(null);
  const isDirtyRef     = useRef(false);
  const forwardingRef  = useRef(false);

  // ── 草稿 isDirty ──────────────────────────────────────────────────────────────
  const isEqualDraft = (d: any) =>
    title === (d.title ?? '') &&
    content === (d.content ?? '') &&
    JSON.stringify(images) === JSON.stringify(d.images ?? []) &&
    JSON.stringify(tags) === JSON.stringify(d.tags ?? []) &&
    allowComment === (d.allowComment ?? true);

  const isDirty = hasRestoredDraft && originalDraft
    ? !isEqualDraft(originalDraft)
    : title !== '' || content !== '' || images.length > 0 || tags.length > 0;

  isDirtyRef.current = isDirty;

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, content, images, tags, allowComment, savedAt: Date.now() }));
    } catch {}
  };
  const loadDraft = () => {
    try { const r = localStorage.getItem(DRAFT_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  };
  const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch {} };

  const leavePage = () => {
    isDirtyRef.current = false;
    forwardingRef.current = false;
    window.history.back();
  };

  // popstate 拦截返回
  useEffect(() => {
    const onPop = () => {
      if (forwardingRef.current) { forwardingRef.current = false; return; }
      if (isDirtyRef.current) {
        forwardingRef.current = true;
        window.history.forward();
        setShowDraftDialog(true);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 初始化：加载草稿 + 定位
  useEffect(() => {
    preloadNsfwModel();
    locate().then(r => {
      if (!r) return;
      const city = r.city || r.province || '';
      const district = r.district || '';
      setLocationName(district ? `${city}-${district}` : city);
    }).catch(() => {});

    const draft = loadDraft();
    if (draft) {
      setTitle(draft.title ?? '');
      setContent(draft.content ?? '');
      setImages(draft.images ?? []);
      setTags(draft.tags ?? []);
      setAllowComment(draft.allowComment ?? true);
      setOriginalDraft(draft);
      setHasRestoredDraft(true);
    }
  }, []);
  useEffect(() => { if (showTagInput) tagInputRef.current?.focus(); }, [showTagInput]);

  // ── 标签 ──────────────────────────────────────────────────────────────────────
  const addTag = () => {
    const t = tagInput.trim().replace(/^#/, '');
    if (t && !tags.includes(t) && tags.length < 5) setTags(prev => [...prev, t]);
    setTagInput('');
    setShowTagInput(false);
  };
  const removeTag = (t: string) => setTags(prev => prev.filter(x => x !== t));
  const togglePreset = (t: string) => {
    if (tags.includes(t)) removeTag(t);
    else if (tags.length < 5) setTags(prev => [...prev, t]);
  };

  // ── 本地图片上传（含 NSFW 检测）──────────────────────────────────────────────
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 5 - images.length;
    files.slice(0, remaining).forEach(file => {
      const reader = new FileReader();
      reader.onload = async () => {
        const src = reader.result as string;
        setCheckingImg(true);
        const result = await checkImageSafe(src);
        setCheckingImg(false);
        if (!result.safe) { setViolation({ type: 'image', reason: result.reason! }); return; }
        setImages(prev => [...prev, src]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeImage = (idx: number) => setImages(prev => prev.filter((_, i) => i !== idx));

  // ── Unsplash ──────────────────────────────────────────────────────────────────
  const openUnsplash = () => {
    setUqCategory(category || 'cat');
    setUqBreed('');
    setUqCount(1);
    setUqResults([]);
    setUqSelected(new Set());
    setUqError('');
    setUqRefreshLeft(3);
    setShowUnsplash(true);
  };

  const fetchUnsplash = async (cat = uqCategory, breed = uqBreed) => {
    const b = breed.trim();
    let breedEn: string | null = null;
    if (b) {
      // 精确匹配
      breedEn = BREED_EN[b] ?? null;
      // 模糊匹配（如"金毛"匹配"金毛寻回犬"）
      if (!breedEn) {
        const key = Object.keys(BREED_EN).find(k => k.includes(b) || b.includes(k));
        breedEn = key ? BREED_EN[key] : null;
      }
      // 仍未匹配且是纯 ASCII（用户直接输英文），直接用
      if (!breedEn && /^[\x00-\x7F]+$/.test(b)) breedEn = b;
    }
    const query = breedEn ?? (CATEGORY_EN[cat] ?? 'cute pet');
    setUqLoading(true);
    setUqError('');
    setUqResults([]);
    setUqSelected(new Set());
    try {
      const res = await fetch(
        `https://api.unsplash.com/photos/random?query=${encodeURIComponent(query)}&count=12&orientation=squarish&client_id=${import.meta.env.VITE_UNSPLASH_KEY}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error((data.errors?.[0] ?? data.error) ?? '请求失败');
      const list = (Array.isArray(data) ? data : []).map((p: any) => ({
        id: p.id, thumb: p.urls.small, url: p.urls.regular,
      }));
      if (list.length === 0) setUqError('没有找到相关图片，换个分类试试');
      setUqResults(list);
    } catch (e: any) {
      setUqError(e.message ?? '加载失败');
    } finally {
      setUqLoading(false);
    }
  };

  const toggleUqSelect = (id: string) => {
    setUqSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); return next; }
      if (next.size >= uqCount) return prev;
      next.add(id);
      return next;
    });
  };

  const confirmUnsplash = async () => {
    const picked = uqResults.filter(r => uqSelected.has(r.id));
    setCheckingImg(true);
    for (const p of picked) {
      const result = await checkImageSafe(p.url);
      if (!result.safe) {
        setCheckingImg(false);
        setShowUnsplash(false);
        setViolation({ type: 'image', reason: result.reason! });
        return;
      }
    }
    setCheckingImg(false);
    setImages(prev => [...prev, ...picked.map(p => p.url)].slice(0, 5));
    setShowUnsplash(false);
  };

  // ── 发布 ──────────────────────────────────────────────────────────────────────
  const canPublish = title.trim() && content.trim();

  const handlePublish = async () => {
    if (!canPublish || submitting) return;
    setError('');
    for (const { label, value } of [
      { label: '标题', value: title },
      { label: '故事内容', value: content },
    ]) {
      const result = checkTextSafe(value);
      if (!result.safe) {
        setViolation({ type: 'text', reason: `「${label}」包含违禁词：${result.word}，请修改后重新提交` });
        return;
      }
    }
    setSubmitting(true);
    try {
      await api.posts.create({
        title: title.trim(),
        content: content.trim(),
        images: images.length ? images : undefined,
        category: category || undefined,
        tags: tags.length ? tags : undefined,
        locationName: showLocation && locationName ? locationName : undefined,
        allowComment,
      });
      clearDraft();
      isDirtyRef.current = false;
      showToast('发布成功', 'success');
      // 保持 loading 动画，稍等片刻让用户看到成功提示再跳转
      setTimeout(() => navigate('/forum', { replace: true }), 800);
    } catch (err: any) {
      setSubmitting(false);
      setError(err?.message ?? '发布失败，请重试');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9]">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 z-20">
        <button onClick={() => { if (isDirtyRef.current) { setShowDraftDialog(true); } else { navigate(-1); } }} className="flex size-8 items-center justify-center -ml-2 text-slate-900">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-base font-bold text-slate-900">发布帖子</h2>
        <button
          disabled={!canPublish || submitting}
          onClick={handlePublish}
          className={cn(
            'h-8 px-4 rounded-full text-sm font-bold transition-all flex items-center justify-center min-w-[60px]',
            canPublish ? 'bg-[#fbbe30] text-slate-900' : 'bg-slate-200 text-slate-400',
            submitting && 'opacity-80'
          )}
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : '发布'}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        {error && (
          <div className="mx-4 mt-3 bg-red-50 text-red-500 text-sm px-4 py-2.5 rounded-xl">{error}</div>
        )}

        {/* 图片上传区 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold text-slate-700">图片（选填，最多5张）</p>
            {images.length < 5 && (
              <button onClick={openUnsplash} className="flex items-center gap-1 text-[11px] text-[#c9960b] font-medium active:scale-95">
                <Sparkles className="w-3.5 h-3.5" />从 Unsplash 选图
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {images.map((url, idx) => (
              <div key={idx} className="relative w-[30%] aspect-square">
                <img src={url} className="w-full h-full object-cover rounded-2xl" />
                <button onClick={() => removeImage(idx)} className="absolute -top-1.5 -right-1.5 size-5 bg-slate-800/70 text-white rounded-full flex items-center justify-center">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            {images.length < 5 && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-[30%] aspect-square rounded-2xl flex flex-col items-center justify-center bg-[#fbbe30]/5 active:bg-[#fbbe30]/10"
                style={{ backgroundImage: "url(\"data:image/svg+xml,%3csvg width='100%25' height='100%25' xmlns='http://www.w3.org/2000/svg'%3e%3crect width='100%25' height='100%25' fill='none' rx='16' ry='16' stroke='%23fbbe30' stroke-width='2' stroke-dasharray='8%2c8' stroke-dashoffset='0' stroke-linecap='square'/%3e%3c/svg%3e\")" }}
              >
                <svg className="w-7 h-7 text-[#fbbe30] mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="text-[#fbbe30] text-[10px] font-medium">{images.length}/5</span>
              </button>
            )}
          </div>
          <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileSelect} />
        </div>

        {/* 标题 + 内容 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            maxLength={100}
            className="w-full bg-transparent text-lg font-bold placeholder:text-slate-300 outline-none border-b border-slate-100 pb-3 mb-4"
            placeholder="填写标题（必填）"
          />
          <div className="relative">
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              className="w-full bg-transparent text-sm leading-relaxed placeholder:text-slate-300 resize-none outline-none"
              placeholder="分享你的故事…（必填）"
              rows={8}
              maxLength={1000}
            />
            <div className="text-right text-xs text-slate-300">{content.length}/1000</div>
          </div>
        </div>

        {/* 标签 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <div className="flex items-center gap-2 mb-3">
            <Tag className="w-4 h-4 text-slate-400" />
            <p className="text-xs font-bold text-slate-700">添加标签（可选，最多5个）</p>
          </div>
          {/* 已选标签 */}
          <div className="flex flex-wrap gap-2 mb-3">
            {tags.map(t => (
              <span key={t} className="bg-[#fbbe30]/10 text-[#c9960b] px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1">
                #{t}
                <button onClick={() => removeTag(t)} className="ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            ))}
            {!showTagInput && tags.length < 5 && (
              <button
                onClick={() => setShowTagInput(true)}
                className="border border-dashed border-[#fbbe30] text-[#c9960b] px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />自定义
              </button>
            )}
            {showTagInput && (
              <div className="flex items-center border border-[#fbbe30] rounded-full px-3 py-1">
                <span className="text-[#c9960b] text-xs">#</span>
                <input
                  ref={tagInputRef}
                  value={tagInput}
                  onChange={e => setTagInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addTag()}
                  onBlur={addTag}
                  className="text-xs w-20 px-1 py-0 bg-transparent outline-none"
                  placeholder="输入标签"
                  maxLength={10}
                />
              </div>
            )}
          </div>
          {/* 预设标签快选 */}
          <div className="flex flex-wrap gap-1.5">
            {PRESET_TAGS.map(t => (
              <button
                key={t}
                onClick={() => togglePreset(t)}
                className={cn(
                  'text-[11px] px-2.5 py-1 rounded-full border transition-all active:scale-95',
                  tags.includes(t)
                    ? 'bg-[#fbbe30]/10 text-[#c9960b] border-[#fbbe30]/40 font-medium'
                    : 'text-slate-400 border-slate-200'
                )}
              >#{t}</button>
            ))}
          </div>
        </div>

        {/* 其他设置 */}
        <div className="bg-white px-4 pt-2 pb-5 mb-6">
          {[
            { icon: MapPin, label: locationName && showLocation ? `展示所在地 · ${locationName}` : '展示所在地', value: showLocation, toggle: () => setShowLocation(v => !v) },
            { icon: MessageSquare, label: '允许评论', value: allowComment, toggle: () => setAllowComment(v => !v) },
          ].map((item, i) => (
            <div key={item.label} className={cn('flex items-center justify-between py-3', i > 0 && 'border-t border-slate-50')}>
              <div className="flex items-center gap-2.5 text-sm text-slate-500">
                <item.icon className="w-4 h-4 text-slate-400" />
                {item.label}
              </div>
              <button
                onClick={item.toggle}
                className={cn('relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200', item.value ? 'bg-[#fbbe30]' : 'bg-slate-200')}
              >
                <span className={cn('absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-200', item.value ? 'left-[22px]' : 'left-0.5')} />
              </button>
            </div>
          ))}
        </div>
      </main>

      {/* Unsplash 选图弹窗 */}
      {showUnsplash && (
        <div className="fixed inset-0 z-[100] flex items-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowUnsplash(false)} />
          <div className="relative w-full bg-white rounded-t-3xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">从 Unsplash 选图</h3>
              <button onClick={() => setShowUnsplash(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="px-4 py-3 space-y-3 border-b border-slate-100">
              <div className="flex items-start gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0 pt-1">类型</span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map(c => (
                    <button
                      key={c.id}
                      onClick={() => { setUqCategory(c.id); setUqBreed(''); }}
                      className={cn(
                        'px-3 py-1 rounded-full text-xs border transition-all',
                        uqCategory === c.id ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30] font-bold' : 'bg-white text-slate-500 border-slate-200'
                      )}
                    >{c.label}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0">品种</span>
                <input
                  value={uqBreed}
                  onChange={e => setUqBreed(e.target.value)}
                  placeholder="可选，如：金毛、布偶猫…"
                  className="flex-1 text-xs border border-slate-200 rounded-full px-3 py-1.5 outline-none focus:border-[#fbbe30] bg-white placeholder:text-slate-300"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0">数量</span>
                <div className="flex gap-1.5">
                  {Array.from({ length: Math.max(1, 5 - images.length) }, (_, i) => i + 1).map(n => (
                    <button
                      key={n}
                      onClick={() => setUqCount(n)}
                      className={cn(
                        'w-8 h-8 rounded-full text-xs font-bold border transition-all',
                        uqCount === n ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30]' : 'bg-white text-slate-500 border-slate-200'
                      )}
                    >{n}</button>
                  ))}
                </div>
                <button
                  onClick={() => { setUqRefreshLeft(3); fetchUnsplash(uqCategory, uqBreed); }}
                  disabled={uqLoading}
                  className="ml-auto px-4 py-1.5 bg-slate-900 text-white rounded-full text-xs font-bold active:scale-95 disabled:opacity-50"
                >
                  {uqLoading ? '搜索中…' : '搜索'}
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {uqLoading && <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 text-slate-300 animate-spin" /></div>}
              {uqError && !uqLoading && <p className="text-center text-sm text-slate-400 py-10">{uqError}</p>}
              {!uqLoading && uqResults.length === 0 && !uqError && (
                <p className="text-center text-xs text-slate-400 py-10">选择类型后点击「搜索」</p>
              )}
              {uqResults.length > 0 && (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] text-slate-400">最多选 {uqCount} 张（已选 {uqSelected.size}）</p>
                    {uqRefreshLeft > 0 && (
                      <button
                        onClick={() => { setUqRefreshLeft(p => p - 1); fetchUnsplash(uqCategory, uqBreed); }}
                        disabled={uqLoading}
                        className="text-[11px] text-[#c9960b] font-medium active:scale-95 disabled:opacity-40"
                      >换一批（剩{uqRefreshLeft}次）</button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {uqResults.map(r => {
                      const sel = uqSelected.has(r.id);
                      return (
                        <button
                          key={r.id}
                          onClick={() => toggleUqSelect(r.id)}
                          className={cn('relative aspect-square rounded-xl overflow-hidden border-2 transition-all', sel ? 'border-[#fbbe30]' : 'border-transparent')}
                        >
                          <img src={r.thumb} className="w-full h-full object-cover" />
                          {sel && (
                            <div className="absolute inset-0 bg-[#fbbe30]/20 flex items-center justify-center">
                              <div className="w-6 h-6 rounded-full bg-[#fbbe30] flex items-center justify-center">
                                <span className="text-[10px] font-bold text-slate-900">{[...uqSelected].indexOf(r.id) + 1}</span>
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            {uqSelected.size > 0 && (
              <div className="px-4 pb-6 pt-2 border-t border-slate-100">
                <button onClick={confirmUnsplash} className="w-full h-11 bg-[#fbbe30] rounded-2xl text-slate-900 font-bold text-sm active:scale-[0.98]">
                  添加 {uqSelected.size} 张图片
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 图片检测 loading */}
      {checkingImg && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-2xl px-8 py-6 flex flex-col items-center gap-3 shadow-xl">
            <Loader2 className="w-8 h-8 text-[#fbbe30] animate-spin" />
            <p className="text-sm font-medium text-slate-700">图片安全检测中…</p>
          </div>
        </div>
      )}

      {/* 违规弹窗 */}
      {violation && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setViolation(null)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-3">
                <span className="text-2xl">🚫</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">内容违规</h3>
              <p className="text-sm text-slate-500 leading-relaxed">{violation.reason}</p>
              <p className="text-xs text-slate-400 mt-2">
                {violation.type === 'image' ? '请重新上传合规图片' : '请修改后重新提交'}
              </p>
            </div>
            <div className="border-t border-slate-100">
              <button onClick={() => setViolation(null)} className="w-full py-3.5 text-sm text-[#fbbe30] font-bold active:bg-[#fbbe30]/5">
                我知道了，去修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 草稿保存弹窗 */}
      {showDraftDialog && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowDraftDialog(false)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-[#fbbe30]/10 flex items-center justify-center mx-auto mb-3">
                <span className="text-2xl">📝</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1">保存草稿？</h3>
              <p className="text-sm text-slate-500 leading-relaxed">已填写的内容尚未发布，是否保存草稿以便稍后继续？</p>
            </div>
            <div className="flex border-t border-slate-100">
              <button
                onClick={() => { clearDraft(); setShowDraftDialog(false); leavePage(); }}
                className="flex-1 py-3.5 text-sm text-slate-500 active:bg-slate-50 border-r border-slate-100"
              >不保存</button>
              <button
                onClick={() => { saveDraft(); setShowDraftDialog(false); leavePage(); }}
                className="flex-1 py-3.5 text-sm text-[#fbbe30] font-bold active:bg-[#fbbe30]/5"
              >保存草稿</button>
            </div>
          </div>
        </div>
      )}

      {toastNode}
    </div>
  );
}
