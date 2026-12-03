import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Plus, X, ChevronRight, MapPin, Tag, Sparkles, Loader2 } from 'lucide-react';
import { PhotoProvider, PhotoView } from 'react-photo-view';
import 'react-photo-view/dist/react-photo-view.css';
import { cn } from '../lib/utils';
import { getLocation, locate } from '../lib/amap';
import { preloadNsfwModel, checkImageSafe, checkTextSafe } from '../lib/moderation';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';

// ─── 宠物类型（与首页保持一致）────────────────────────────────────────────────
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

// ─── 品种列表（按类型）────────────────────────────────────────────────────────
const BREEDS: Record<string, string[]> = {
  cat:     ['英国短毛猫','布偶猫','银渐层','美国短毛猫','暹罗猫','缅因猫','波斯猫','折耳猫','孟加拉猫','俄罗斯蓝猫','田园猫','其他'],
  dog:     ['金毛寻回犬','拉布拉多','泰迪/贵宾犬','柯基','哈士奇','萨摩耶','博美','柴犬','比熊','边牧','阿拉斯加','马尔济斯','雪纳瑞','法国斗牛犬','中华田园犬','其他'],
  hamster: ['加卡利亚','坎贝尔','黄金仓鼠','罗伯罗夫斯基','三线仓鼠','其他'],
  rabbit:  ['荷兰矮兔','狮子兔','安哥拉兔','道奇兔','垂耳兔','其他'],
  bird:    ['虎皮鹦鹉','玄凤鹦鹉','和尚鹦鹉','文鸟','金丝雀','八哥','其他'],
  fish:      ['金鱼','锦鲤','热带鱼','孔雀鱼','斗鱼','龙鱼','其他'],
  reptile:   ['蜥蜴','球蟒','玉米蛇','陆龟','水龟','变色龙','其他'],
  insect:    ['独角仙','锹甲','蝴蝶','蟋蟀','螳螂','竹节虫','其他'],
  amphibian: ['树蛙','角蛙','蝾螈','守宫','钟角蛙','其他'],
  exotic:    ['刺猬','蜜袋鼯','花栗鼠','龙猫','雪貂','其他'],
  other:     ['其他'],
};

// ─── 常用特征标签（按类型）───────────────────────────────────────────────────
const COMMON_TAGS: Record<string, string[]> = {
  cat:     ['亲人','粘人','活泼好动','已驱虫','会用猫砂','已绝育','不咬人','独立','怕生','会撒娇','安静','好奇心强'],
  dog:     ['亲人','听话','活泼好动','已驱虫','已绝育','不乱叫','粘人','温顺','聪明','喜欢小孩','喜欢运动','护主'],
  hamster: ['温驯','好养','活跃','不咬人','胆小','夜行','已断奶'],
  rabbit:  ['温驯','好养','活跃','不咬人','需要陪伴','毛茸茸','已断奶'],
  bird:    ['会说话','温驯','活跃','爱唱歌','粘人','好奇','已断奶'],
  fish:      ['好养','颜值高','群养','单养','食量小'],
  reptile:   ['温驯','好养','不怕人','需专业护理'],
  insect:    ['好养','低噪音','不需要陪伴','适合新手','观赏性强'],
  amphibian: ['温驯','好养','不怕人','需专业护理','适合静态观赏'],
  exotic:    ['温驯','好养','活跃','不怕人','粘人','需专业护理'],
  other:     ['好养','温驯','适合新手'],
};

// ─── 领养要求常用选项 ─────────────────────────────────────────────────────────
const REQ_OPTIONS = ['仅限同城','有稳定住所','全屋安装纱窗','按时接种疫苗','接受定期回访','不能有小孩','不能有其他宠物','有养宠经验'];

// ─── Unsplash 中英文映射 ──────────────────────────────────────────────────────
const CATEGORY_EN: Record<string, string> = {
  cat: 'cat', dog: 'dog', hamster: 'hamster', rabbit: 'rabbit',
  bird: 'parrot bird', fish: 'pet fish', reptile: 'reptile lizard',
  insect: 'insect beetle', amphibian: 'frog amphibian',
  exotic: 'exotic pet hedgehog', other: 'cute pet',
};
const BREED_EN: Record<string, string> = {
  // 猫
  '英国短毛猫':'British Shorthair','布偶猫':'Ragdoll cat','银渐层':'chinchilla silver cat',
  '美国短毛猫':'American Shorthair','暹罗猫':'Siamese cat','缅因猫':'Maine Coon',
  '波斯猫':'Persian cat','折耳猫':'Scottish Fold','孟加拉猫':'Bengal cat',
  '俄罗斯蓝猫':'Russian Blue','田园猫':'tabby cat',
  // 狗
  '金毛寻回犬':'Golden Retriever','拉布拉多':'Labrador','泰迪/贵宾犬':'Poodle',
  '柯基':'Corgi','哈士奇':'Husky','萨摩耶':'Samoyed','博美':'Pomeranian',
  '柴犬':'Shiba Inu','比熊':'Bichon Frise','边牧':'Border Collie',
  '阿拉斯加':'Alaskan Malamute','马尔济斯':'Maltese','雪纳瑞':'Schnauzer',
  '法国斗牛犬':'French Bulldog','中华田园犬':'mixed breed dog',
  // 仓鼠
  '加卡利亚':'djungarian hamster','坎贝尔':'Campbell hamster','黄金仓鼠':'golden hamster',
  '罗伯罗夫斯基':'roborovski hamster','三线仓鼠':'striped hamster',
  // 兔子
  '荷兰矮兔':'Netherland Dwarf rabbit','狮子兔':'Lionhead rabbit',
  '安哥拉兔':'Angora rabbit','道奇兔':'Dutch rabbit','垂耳兔':'lop rabbit',
  // 鸟
  '虎皮鹦鹉':'budgerigar parakeet','玄凤鹦鹉':'cockatiel','和尚鹦鹉':'monk parakeet',
  '文鸟':'java sparrow','金丝雀':'canary bird','八哥':'myna bird',
  // 鱼
  '金鱼':'goldfish','锦鲤':'koi fish','热带鱼':'tropical fish',
  '孔雀鱼':'guppy fish','斗鱼':'betta fish','龙鱼':'arowana fish',
  // 爬宠
  '蜥蜴':'lizard pet','球蟒':'ball python','玉米蛇':'corn snake',
  '陆龟':'tortoise pet','水龟':'turtle pet','变色龙':'chameleon',
  // 昆虫
  '独角仙':'rhinoceros beetle','锹甲':'stag beetle','蝴蝶':'butterfly',
  '蟋蟀':'cricket insect','螳螂':'praying mantis','竹节虫':'stick insect',
  // 两栖
  '树蛙':'tree frog','角蛙':'pacman frog','蝾螈':'salamander',
  '守宫':'gecko','钟角蛙':'horned frog',
  // 异宠
  '刺猬':'hedgehog pet','蜜袋鼯':'sugar glider','花栗鼠':'chipmunk',
  '龙猫':'chinchilla','雪貂':'ferret',
};

type LocationInfo = { adcode: string; citycode: string; locationName: string; district: string; street: string; lat: number; lng: number } | null;

export default function Publish() {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const editPet = (routeLocation.state as any)?.editPet ?? null; // 编辑模式传入的原始 pet

  // ── 表单状态 ──────────────────────────────────────────────────────────────
  const [images, setImages]       = useState<string[]>([]);   // base64 预览
  const [category, setCategory]   = useState('cat');
  const [name, setName]           = useState('');
  const [breed, setBreed]         = useState('');
  const [age, setAge]             = useState('');
  const [gender, setGender]       = useState<0 | 1 | 2>(1);    // 0=女 1=男 2=无性别
  const [weight, setWeight]       = useState('');
  const [vaccinated, setVaccinated] = useState<0 | 1 | 2 | 3>(2); // 1=已接种 2=未接种 3=无需接种 0=未知
  const [tags, setTags]           = useState<string[]>([]);
  const [tagInput, setTagInput]   = useState('');
  const [desc, setDesc]           = useState('');
  const [requirements, setRequirements] = useState<string[]>([]);
  const [reqText, setReqText]     = useState('');              // 自定义文字要求

  // ── 品种弹窗 ──────────────────────────────────────────────────────────────
  const [showBreedSheet, setShowBreedSheet] = useState(false);
  const [breedSearch, setBreedSearch]       = useState('');

  // ── Unsplash 选图弹窗 ─────────────────────────────────────────────────────
  const [showUnsplash, setShowUnsplash]       = useState(false);
  const [uqCategory, setUqCategory]           = useState('');   // 弹窗内类型
  const [uqBreed, setUqBreed]                 = useState('');   // 弹窗内品种
  const [uqCount, setUqCount]                 = useState(3);
  const [uqResults, setUqResults]             = useState<{ id: string; thumb: string; url: string }[]>([]);
  const [uqSelected, setUqSelected]           = useState<Set<string>>(new Set());
  const [uqLoading, setUqLoading]             = useState(false);
  const [uqError, setUqError]                 = useState('');
  const [uqPage, setUqPage]                   = useState(1);
  const [uqRefreshLeft, setUqRefreshLeft]     = useState(3); // 最多换3次

  const openUnsplash = () => {
    setUqCategory(category);
    setUqBreed(breed);
    setUqCount(Math.min(3, 5 - images.length) || 1);
    setUqResults([]);
    setUqSelected(new Set());
    setUqError('');
    setUqPage(1);
    setUqRefreshLeft(3);
    setShowUnsplash(true);
  };

  const fetchUnsplash = async () => {
    const breedEn = BREED_EN[uqBreed] ?? uqBreed;
    const catEn   = CATEGORY_EN[uqCategory] ?? 'pet';
    const query = [breedEn, catEn].filter(Boolean).join(' ');
    setUqLoading(true);
    setUqError('');
    setUqResults([]);
    setUqSelected(new Set());
    try {
      // 用 /photos/random 每次都能拿到随机一批；加 _t 时间戳防止浏览器缓存
      const res = await fetch(
        `https://api.unsplash.com/photos/random?query=${encodeURIComponent(query)}&count=12&orientation=squarish&client_id=${import.meta.env.VITE_UNSPLASH_KEY}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error((data.errors?.[0] ?? data.error) ?? '请求失败');
      const list = (Array.isArray(data) ? data : []).map((p: any) => ({
        id: p.id,
        thumb: p.urls.small,
        url: p.urls.regular,
      }));
      if (list.length === 0) setUqError('没有找到相关图片，换个关键词试试');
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

  const handleRefresh = () => {
    setUqRefreshLeft(prev => prev - 1);
    fetchUnsplash();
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
    markEdited();
  };

  // ── 地区 ──────────────────────────────────────────────────────────────────
  const [location, setLocation]   = useState<LocationInfo>(null);
  const [locating, setLocating]   = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  const [showDraftDialog, setShowDraftDialog] = useState(false);
  const [violation, setViolation] = useState<{ type: 'image' | 'text'; reason: string } | null>(null);
  const [checkingImg, setCheckingImg] = useState(false); // 图片检测 loading
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false); // 是否已恢复过草稿
  const [originalDraft, setOriginalDraft] = useState<any>(null); // 原始草稿数据

  const editedRef = useRef(false); // 用户是否开始编辑

  // 比较当前表单与原始草稿是否相同
  const isEqualDraft = (draft: any) => {
    return (
      JSON.stringify(images) === JSON.stringify(draft.images ?? []) &&
      category === (draft.category ?? 'cat') &&
      name === (draft.name ?? '') &&
      breed === (draft.breed ?? '') &&
      age === (draft.age ?? '') &&
      gender === (draft.gender ?? 1) &&
      weight === (draft.weight ?? '') &&
      vaccinated === (draft.vaccinated ?? 2) &&
      JSON.stringify(tags) === JSON.stringify(draft.tags ?? []) &&
      desc === (draft.desc ?? '') &&
      JSON.stringify(requirements) === JSON.stringify(draft.requirements ?? []) &&
      reqText === (draft.reqText ?? '')
    );
  };

  // ── 表单是否有改动 ────────────────────────────────────────────────────────
  // 恢复草稿后：与原始草稿比较，有变化才弹确认框
  // 未恢复草稿：表单有内容就算 dirty
  const isDirty = hasRestoredDraft && originalDraft
    ? !isEqualDraft(originalDraft)
    : images.length > 0 || name !== '' || breed !== '' || age !== '' ||
      weight !== '' || tags.length > 0 || desc !== '' || requirements.length > 0 || reqText !== '';

  // 标记用户已编辑（所有表单变更都调用）
  const markEdited = () => { editedRef.current = true; };

  const isDirtyRef = useRef(false);
  isDirtyRef.current = isDirty;
  const forwardingRef = useRef(false); // forward() 回弹时跳过拦截

  // ── 草稿保存 / 读取 ──────────────────────────────────────────────────────────
  const DRAFT_KEY = 'pet_publish_draft';

  const saveDraft = () => {
    const draft = {
      images, category, name, breed, age, gender, weight,
      vaccinated, tags, desc, requirements, reqText,
      location,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
      console.warn('保存草稿失败', e);
    }
  };

  const loadDraft = () => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
  };

  useEffect(() => {
    const onPop = () => {
      if (forwardingRef.current) { forwardingRef.current = false; return; }
      // 编辑模式不拦截，直接返回
      if (!editPet && isDirtyRef.current) {
        forwardingRef.current = true;
        window.history.forward();
        setShowDraftDialog(true);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [editPet]);

  // 主动离开（弹窗按钮 / 无改动时的返回键）
  const leavePage = () => {
    isDirtyRef.current = false;
    forwardingRef.current = false; // 重置标记
    // 直接用 history.back() 而不是 navigate(-1)，避免触发 popstate 死循环
    window.history.back();
  };

  // 初始化：读取本地缓存的位置 + 草稿（编辑模式时跳过草稿，直接回显 pet 数据）
  useEffect(() => {
    // 编辑模式：直接回显宠物数据，不走草稿
    if (editPet) {
      setImages(editPet.images ?? []);
      setCategory(editPet.category ?? 'cat');
      setName(editPet.name ?? '');
      setBreed(editPet.breed ?? '');
      setAge(editPet.age ?? '');
      setGender(editPet.gender ?? 1);
      // weight 存储格式为 "0.2kg"，去掉单位后回显
      setWeight((editPet.weight ?? '').replace('kg', ''));
      setVaccinated(editPet.vaccinated ?? 2);
      setTags(editPet.traits ?? []);
      setDesc(editPet.desc ?? '');
      setRequirements(editPet.requirements ?? []);
      if (editPet.locationName) {
        setLocation({
          adcode: editPet.adcode ?? '',
          citycode: editPet.citycode ?? '',
          locationName: editPet.locationName,
          district: '',
          street: '',
          lat: editPet.lat ?? 0,
          lng: editPet.lng ?? 0,
        });
      }
      preloadNsfwModel();
      return; // 编辑模式不读草稿、不自动定位
    }

    // 位置信息
    const saved = getLocation();
    if (saved) {
      setLocation({
        adcode: saved.adcode,
        citycode: saved.citycode ?? '',
        locationName: saved.label ?? saved.name,
        district: (saved as any).district ?? '',
        street: (saved as any).street ?? '',
        ...(() => {
          const [lngStr, latStr] = (saved.center ?? '').split(',');
          return { lat: Number(latStr) || 0, lng: Number(lngStr) || 0 };
        })(),
      });
    }

    // 恢复草稿
    const draft = loadDraft();
    if (draft) {
      setImages(draft.images ?? []);
      setCategory(draft.category ?? 'cat');
      setName(draft.name ?? '');
      setBreed(draft.breed ?? '');
      setAge(draft.age ?? '');
      setGender(draft.gender ?? 1);
      setWeight(draft.weight ?? '');
      setVaccinated(draft.vaccinated ?? 2);
      setTags(draft.tags ?? []);
      setDesc(draft.desc ?? '');
      setRequirements(draft.requirements ?? []);
      setReqText(draft.reqText ?? '');
      if (draft.location) {
        setLocation(draft.location);
      }
      setOriginalDraft(draft); // 保存原始草稿用于比较
      setHasRestoredDraft(true);
    }

    // 后台静默定位，更新真实坐标（不影响已显示的地名）
    locate().then(res => {
      if (!res) return;
      setLocation(prev => {
        // 保留已有的显示名，仅更新坐标和区/街道
        const district = (res as any).district ?? prev?.district ?? '';
        const street   = (res as any).street   ?? prev?.street   ?? '';
        const displayName = district && street
          ? `${district} · ${street}`
          : prev?.locationName ?? '';
        return {
          adcode:       (res as any).adcode   ?? prev?.adcode   ?? '',
          citycode:     (res as any).citycode  ?? prev?.citycode  ?? '',
          locationName: displayName,
          district,
          street,
          lat: res.lat,
          lng: res.lng,
        };
      });
    }).catch(() => {/* 定位失败静默处理，用户可手动点重新定位 */});

    // 预热 nsfwjs 模型，避免首次检测卡顿
    preloadNsfwModel();
  }, []);

  // ── 图片上传（含 NSFW 检测）────────────────────────────────────────────────
  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    const remaining = 5 - images.length;
    files.slice(0, remaining).forEach(file => {
      const reader = new FileReader();
      reader.onload = async () => {
        const src = reader.result as string;
        setCheckingImg(true);
        const result = await checkImageSafe(src);
        setCheckingImg(false);
        if (!result.safe) {
          setViolation({ type: 'image', reason: result.reason! });
          return;
        }
        setImages(prev => [...prev, src]);
        markEdited();
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeImage = (idx: number) => { setImages(prev => prev.filter((_, i) => i !== idx)); markEdited(); };

  // ── 品种选择 ──────────────────────────────────────────────────────────────
  const breedList = BREEDS[category] ?? [];
  const filteredBreeds = breedSearch
    ? breedList.filter(b => b.includes(breedSearch))
    : breedList;

  // ── 标签操作 ──────────────────────────────────────────────────────────────
  const toggleTag = (t: string) => { setTags(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]); markEdited(); };
  const addCustomTag = () => {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
    setTagInput('');
    markEdited();
  };

  // ── 领养要求 ──────────────────────────────────────────────────────────────
  const toggleReq = (r: string) => { setRequirements(prev => prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r]); markEdited(); };

  // ── 表单输入包装（自动标记已编辑）────────────────────────────────────────
  const withEdit = (setter: (v: any) => void) => (value: any) => { setter(value); markEdited(); };
  const setCategoryWithEdit = (v: string) => {
    setCategory(v);
    setBreed('');
    setTags([]);
    markEdited();
  };
  const setGenderWithEdit = (v: 0 | 1 | 2) => { setGender(v); markEdited(); };
  const setVaccinatedWithEdit = (v: 0 | 1 | 2 | 3) => { setVaccinated(v); markEdited(); };
  const setBreedWithEdit = (v: string) => { setBreed(v); markEdited(); };

  // ── 重新定位 ──────────────────────────────────────────────────────────────
  const handleLocate = async () => {
    setLocating(true);
    try {
      const res = await locate();
      if (res) {
        setLocation({
          adcode: res.adcode ?? '',
          citycode: res.citycode ?? '',
          locationName: res.label ?? res.formatted ?? '',
          district: (res as any).district ?? '',
          street: (res as any).street ?? '',
          lat: res.lat, lng: res.lng,
        });
        markEdited();
      }
    } catch {}
    setLocating(false);
  };

  const [submitting, setSubmitting] = useState(false);
  const { show: showToast, node: toastNode } = useToast();

  // ── 确认发布 ──────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    // 必填校验
    if (images.length === 0)    return showToast('请至少上传一张宠物照片', 'warning');
    if (!name.trim())           return showToast('请填写宠物名称', 'warning');
    if (!breed.trim())          return showToast('请选择或填写品种', 'warning');
    if (!age.trim())            return showToast('请填写年龄', 'warning');
    if (tags.length === 0)      return showToast('请至少选择一个特征标签', 'warning');
    if (!desc.trim())           return showToast('请填写宠物简介', 'warning');
    if (!location)              return showToast('请获取发布地区', 'warning');

    // 文案敏感词检测
    const textFields: { label: string; value: string }[] = [
      { label: '宠物名称', value: name },
      { label: '宠物简介', value: desc },
      { label: '领养要求', value: reqText },
      { label: '特征标签', value: tags.join(' ') },
    ];
    for (const field of textFields) {
      const result = checkTextSafe(field.value);
      if (!result.safe) {
        setViolation({ type: 'text', reason: `「${field.label}」包含违禁词：${result.word}，请修改后重新提交` });
        return;
      }
    }

    const payload = {
      images,
      category,
      name:         name.trim(),
      breed:        breed.trim(),
      age:          age.trim(),
      gender,
      weight:       weight ? `${weight}kg` : '',
      vaccinated,
      traits:       tags,
      desc:         desc.trim(),
      requirements: [...requirements, ...reqText.split('\n').map(s => s.trim()).filter(Boolean)],
      adcode:       location.adcode,
      citycode:     location.citycode,
      locationName: location.locationName,
      lat:          location.lat,
      lng:          location.lng,
    };

    setSubmitting(true);
    try {
      if (editPet) {
        await api.pets.update(editPet.id, payload);
        showToast('修改成功！', 'success');
        setTimeout(() => navigate(`/pet/${editPet.id}`, { replace: true }), 800);
      } else {
        const pet = await api.pets.create(payload);
        clearDraft();
        showToast('发布成功！', 'success');
        setTimeout(() => navigate(`/pet/${pet.id}`, { replace: true }), 800);
      }
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? (editPet ? '修改失败，请重试' : '发布失败，请重试'), 'error');
    } finally {
      setSubmitting(false);
    }
  }, [editPet, images, category, name, breed, age, gender, weight, vaccinated, tags, desc, requirements, reqText, location, navigate]);

  const currentCategoryLabel = CATEGORIES.find(c => c.id === category)?.label ?? '';

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      {/* Header */}
      <header className="shrink-0 flex items-center px-4 py-3 bg-white border-b border-slate-100 z-20">
        <button
          onClick={() => (!editPet && isDirty) ? setShowDraftDialog(true) : leavePage()}
          className="flex size-8 items-center justify-center -ml-2 active:scale-95"
        >
          <ArrowLeft className="w-5 h-5 text-slate-900" />
        </button>
        <h2 className="flex-1 text-center text-base font-bold text-slate-900">{editPet ? '编辑发布' : '发布领养'}</h2>
        <div className="size-8" />
      </header>

      <main className="flex-1 overflow-y-auto pb-28">

        {/* 图片上传区 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold text-slate-700">宠物照片 <span className="text-rose-400">*</span></p>
            {images.length < 5 && (
              <button
                type="button"
                onClick={openUnsplash}
                className="flex items-center gap-1 text-[11px] text-[#c9960b] font-medium active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                从 Unsplash 选图
              </button>
            )}
          </div>
          <PhotoProvider>
            <div className="grid grid-cols-4 gap-2">
              {images.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden">
                  <PhotoView src={src}>
                    <img src={src} className="w-full h-full object-cover cursor-zoom-in" />
                  </PhotoView>
                  {i === 0 && (
                    <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[9px] text-center py-0.5">封面</div>
                  )}
                  <button
                    onClick={e => { e.stopPropagation(); removeImage(i); }}
                    className="absolute top-1 right-1 size-5 bg-black/50 rounded-full flex items-center justify-center z-10"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ))}
              {images.length < 5 && (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
                >
                  <Plus className="w-6 h-6 text-slate-300" />
                  <span className="text-[10px] text-slate-400">{images.length === 0 ? '添加照片' : `${images.length}/5`}</span>
                </button>
              )}
            </div>
          </PhotoProvider>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleImagePick} />
          <p className="text-[11px] text-slate-400 mt-2">最多5张，第一张为封面</p>
        </div>

        {/* 宠物类型 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <p className="text-xs font-bold text-slate-700 mb-3">宠物类型 <span className="text-rose-400">*</span></p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryWithEdit(c.id)}
                className={cn(
                  'px-4 py-1.5 rounded-full text-xs font-medium border transition-all',
                  category === c.id
                    ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30]'
                    : 'bg-white text-slate-600 border-slate-200'
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* 基本信息 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2 space-y-4">
          <p className="text-xs font-bold text-slate-700">基本信息</p>

          {/* 宠物名称 */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500">宠物名称 <span className="text-rose-400">*</span></label>
            <div className="relative">
              <input
                value={name} onChange={e => { setName(e.target.value); markEdited(); }}
                placeholder="给TA起个好听的名字"
                className="w-full bg-slate-50 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50 pr-8"
              />
              {name && (
                <button
                  type="button"
                  onClick={() => { setName(''); markEdited(); }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* 品种 */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500">品种 <span className="text-rose-400">*</span></label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowBreedSheet(true)}
                className="w-full bg-slate-50 rounded-xl px-4 py-2.5 text-sm flex items-center justify-between"
              >
                <span className={breed ? 'text-slate-900' : 'text-slate-400'}>{breed || `选择${currentCategoryLabel}品种`}</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
              {breed && (
                <button
                  type="button"
                  onClick={e => { e.stopPropagation(); setBreed(''); markEdited(); }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* 年龄 + 体重 */}
          <div className="flex gap-3">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs text-slate-500">年龄 <span className="text-rose-400">*</span></label>
              <div className="relative">
                <input
                  value={age} onChange={e => { setAge(e.target.value); markEdited(); }}
                  placeholder="例如：1岁、3岁"
                  className="w-full bg-slate-50 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50 pr-8"
                />
                {age && (
                  <button
                    type="button"
                    onClick={() => { setAge(''); markEdited(); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 space-y-1.5">
              <label className="text-xs text-slate-500">体重 <span className="text-rose-400">*</span></label>
              <div className="flex items-center bg-slate-50 rounded-xl px-4 py-2.5 gap-2">
                <input
                  type="number" min="0" step="0.1"
                  value={weight} onChange={e => { setWeight(e.target.value); markEdited(); }}
                  placeholder="0.0"
                  className="flex-1 bg-transparent text-sm focus:outline-none w-0"
                />
                <span className="text-xs text-slate-400 shrink-0">kg</span>
                {weight && (
                  <button
                    type="button"
                    onClick={() => { setWeight(''); markEdited(); }}
                    className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 性别 */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500">性别 <span className="text-rose-400">*</span></label>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {([{ v: 1, label: '男孩' }, { v: 0, label: '女孩' }, { v: 2, label: '无性别' }] as const).map(({ v, label }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setGenderWithEdit(v)}
                  className={cn(
                    'flex-1 py-1.5 rounded-lg text-xs font-bold transition-all',
                    gender === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 疫苗接种 */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500">疫苗接种 <span className="text-rose-400">*</span></label>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {([{ v: 2, label: '未接种' }, { v: 1, label: '已接种' }, { v: 3, label: '无需接种' }] as { v: 1|2|3; label: string }[]).map(({ v, label }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVaccinatedWithEdit(v)}
                  className={cn(
                    'flex-1 py-1.5 rounded-lg text-xs font-bold transition-all',
                    vaccinated === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

        </div>

        {/* 特征标签 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <div className="flex items-center gap-1 mb-1">
            <Tag className="w-3.5 h-3.5 text-slate-500" />
            <p className="text-xs font-bold text-slate-700">特征标签 <span className="text-rose-400">*</span></p>
          </div>
          <p className="text-[11px] text-slate-400 mb-3">点击选择，也可以自定义输入</p>

          {/* 常用标签 */}
          <div className="flex flex-wrap gap-2 mb-3">
            {(COMMON_TAGS[category] ?? []).map(t => (
              <button
                key={t} type="button" onClick={() => toggleTag(t)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs border transition-all',
                  tags.includes(t)
                    ? 'bg-[#fbbe30]/15 text-[#c9960b] border-[#fbbe30]'
                    : 'bg-white text-slate-500 border-slate-200'
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {/* 已选标签展示 */}
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {tags.map(t => (
                <span
                  key={t}
                  className="flex items-center gap-1 bg-[#fbbe30] text-slate-900 text-xs px-2.5 py-1 rounded-full font-medium"
                >
                  {t}
                  <button onClick={() => toggleTag(t)}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
          )}

          {/* 自定义输入 */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                value={tagInput} onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomTag(); } }}
                placeholder="自定义标签，回车添加"
                className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50 pr-7"
              />
              {tagInput && (
                <button
                  type="button"
                  onClick={() => setTagInput('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button" onClick={addCustomTag}
              className="px-3 py-2 bg-[#fbbe30] rounded-xl text-xs font-bold text-slate-900"
            >
              添加
            </button>
          </div>
        </div>

        {/* 宠物简介 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <label className="text-xs font-bold text-slate-700 block mb-3">
            宠物简介 <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <textarea
              value={desc} onChange={e => { setDesc(e.target.value); markEdited(); }}
              placeholder="描述一下TA的性格、生活习惯、健康状况等…"
              rows={4}
              className="w-full bg-slate-50 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50 resize-none pr-8"
            />
            {desc && (
              <button
                type="button"
                onClick={() => { setDesc(''); markEdited(); }}
                className="absolute right-2 top-2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400 text-right mt-1">{desc.length}/500</p>
        </div>

        {/* 领养要求 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <label className="text-xs font-bold text-slate-700 block mb-1">领养要求 <span className="text-slate-400 font-normal">（选填）</span></label>
          <p className="text-[11px] text-slate-400 mb-3">点击快速选择，也可以在下方补充</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {REQ_OPTIONS.map(r => (
              <button
                key={r} type="button" onClick={() => toggleReq(r)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs border transition-all',
                  requirements.includes(r)
                    ? 'bg-[#fbbe30]/15 text-[#c9960b] border-[#fbbe30]'
                    : 'bg-white text-slate-500 border-slate-200'
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="relative">
            <textarea
              value={reqText} onChange={e => { setReqText(e.target.value); markEdited(); }}
              placeholder="补充其他领养要求…"
              rows={2}
              className="w-full bg-slate-50 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50 resize-none pr-8"
            />
            {reqText && (
              <button
                type="button"
                onClick={() => { setReqText(''); markEdited(); }}
                className="absolute right-2 top-2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-600 active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 地区 */}
        <div className="bg-white px-4 pt-4 pb-5 mb-2">
          <label className="text-xs font-bold text-slate-700 block mb-3">发布地区 <span className="text-rose-400">*</span></label>
          <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-[#fbbe30] shrink-0" />
              <span className="text-sm text-slate-700 truncate">
                {location
                  ? (location.district && location.street
                    ? `${location.district} · ${location.street}`
                    : location.locationName)
                  : '尚未获取位置'}
              </span>
            </div>
            <button
              type="button" onClick={handleLocate}
              disabled={locating}
              className="shrink-0 ml-3 text-xs text-[#fbbe30] font-bold active:scale-95"
            >
              {locating ? '定位中…' : '重新定位'}
            </button>
          </div>
        </div>

      </main>

      {toastNode}

      {/* 底部按钮 */}
      <div className="shrink-0 fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-slate-100 z-20">
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full h-12 bg-[#fbbe30] rounded-2xl text-slate-900 font-bold text-base shadow-sm active:scale-[0.98] transition-all disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {submitting ? (editPet ? '保存中…' : '发布中…') : (editPet ? '保存修改' : '确认发布')}
        </button>
      </div>

      {/* 图片检测 loading 遮罩 */}
      {checkingImg && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-2xl px-8 py-6 flex flex-col items-center gap-3 shadow-xl">
            <Loader2 className="w-8 h-8 text-[#fbbe30] animate-spin" />
            <p className="text-sm font-medium text-slate-700">图片安全检测中…</p>
          </div>
        </div>
      )}

      {/* 违规内容弹窗 */}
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
              <button
                onClick={() => setViolation(null)}
                className="w-full py-3.5 text-sm text-[#fbbe30] font-bold active:bg-[#fbbe30]/5"
              >
                我知道了，去修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 草稿保存弹窗 */}
      {!editPet && showDraftDialog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowDraftDialog(false)} />
          <div className="relative bg-white rounded-2xl w-full max-w-xs overflow-hidden shadow-xl">
            <div className="px-6 pt-6 pb-4 text-center">
              <div className="w-12 h-12 rounded-full bg-[#fbbe30]/10 flex items-center justify-center mx-auto mb-3">
                <span className="text-2xl">📝</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-1">保存草稿？</h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                已填写的内容尚未发布，是否保存草稿以便稍后继续？
              </p>
            </div>
            <div className="flex border-t border-slate-100">
              <button
                onClick={() => { clearDraft(); setShowDraftDialog(false); leavePage(); }}
                className="flex-1 py-3.5 text-sm text-slate-500 font-medium active:bg-slate-50 border-r border-slate-100"
              >
                不保存
              </button>
              <button
                onClick={() => { clearDraft(); saveDraft(); setShowDraftDialog(false); leavePage(); }}
                className="flex-1 py-3.5 text-sm text-[#fbbe30] font-bold active:bg-[#fbbe30]/5"
              >
                保存草稿
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsplash 选图弹窗 */}
      {showUnsplash && (
        <div className="fixed inset-0 z-[100] flex items-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowUnsplash(false)} />
          <div className="relative w-full bg-white rounded-t-3xl max-h-[85vh] flex flex-col">
            {/* 标题栏 */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">从 Unsplash 选图</h3>
              <button onClick={() => setShowUnsplash(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            {/* 筛选条件 */}
            <div className="px-4 py-3 space-y-3 border-b border-slate-100">
              {/* 类型 */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0">类型</span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map(c => (
                    <button
                      key={c.id} type="button"
                      onClick={() => { setUqCategory(c.id); setUqBreed(''); }}
                      className={cn(
                        'px-3 py-1 rounded-full text-xs border transition-all',
                        uqCategory === c.id
                          ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30] font-bold'
                          : 'bg-white text-slate-500 border-slate-200'
                      )}
                    >{c.label}</button>
                  ))}
                </div>
              </div>

              {/* 品种 */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0">品种</span>
                <input
                  value={uqBreed}
                  onChange={e => setUqBreed(e.target.value)}
                  placeholder="可选，如：布偶猫"
                  className="flex-1 bg-slate-50 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50"
                />
              </div>

              {/* 数量 + 搜索 */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 w-10 shrink-0">数量</span>
                <div className="flex gap-1.5">
                  {Array.from({ length: Math.min(5, 5 - images.length) }, (_, i) => i + 1).map(n => (
                    <button
                      key={n} type="button"
                      onClick={() => setUqCount(n)}
                      className={cn(
                        'w-8 h-8 rounded-full text-xs font-bold border transition-all',
                        uqCount === n
                          ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30]'
                          : 'bg-white text-slate-500 border-slate-200'
                      )}
                    >{n}</button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => { setUqRefreshLeft(3); fetchUnsplash(); }}
                  disabled={uqLoading}
                  className="ml-auto px-4 py-1.5 bg-slate-900 text-white rounded-full text-xs font-bold active:scale-95 disabled:opacity-50"
                >
                  {uqLoading ? '搜索中…' : '搜索'}
                </button>
              </div>
            </div>

            {/* 结果区 */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {uqLoading && (
                <div className="flex justify-center py-10">
                  <Loader2 className="w-6 h-6 text-slate-300 animate-spin" />
                </div>
              )}
              {uqError && !uqLoading && (
                <p className="text-center text-sm text-slate-400 py-10">{uqError}</p>
              )}
              {!uqLoading && uqResults.length === 0 && !uqError && (
                <p className="text-center text-xs text-slate-400 py-10">设置条件后点击「搜索」</p>
              )}
              {uqResults.length > 0 && (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[11px] text-slate-400">点击选择，最多选 {uqCount} 张（已选 {uqSelected.size}）</p>
                    {uqRefreshLeft > 0 ? (
                      <button
                        type="button"
                        onClick={handleRefresh}
                        disabled={uqLoading}
                        className="text-[11px] text-[#c9960b] font-medium active:scale-95 disabled:opacity-40"
                      >
                        换一批（剩{uqRefreshLeft}次）
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-300">已换完</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {uqResults.map(r => {
                      const sel = uqSelected.has(r.id);
                      return (
                        <button
                          key={r.id} type="button"
                          onClick={() => toggleUqSelect(r.id)}
                          className={cn(
                            'relative aspect-square rounded-xl overflow-hidden border-2 transition-all',
                            sel ? 'border-[#fbbe30]' : 'border-transparent'
                          )}
                        >
                          <img src={r.thumb} className="w-full h-full object-cover" />
                          {sel && (
                            <div className="absolute inset-0 bg-[#fbbe30]/20 flex items-center justify-center">
                              <div className="w-6 h-6 rounded-full bg-[#fbbe30] flex items-center justify-center">
                                <span className="text-[10px] font-bold text-slate-900">
                                  {[...uqSelected].indexOf(r.id) + 1}
                                </span>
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

            {/* 底部确认 */}
            {uqSelected.size > 0 && (
              <div className="px-4 pb-6 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={confirmUnsplash}
                  className="w-full h-11 bg-[#fbbe30] rounded-2xl text-slate-900 font-bold text-sm active:scale-[0.98]"
                >
                  添加 {uqSelected.size} 张到宠物照片
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 品种选择底部弹窗 */}
      {showBreedSheet && (
        <div className="fixed inset-0 z-50 flex items-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowBreedSheet(false)} />
          <div className="relative w-full bg-white rounded-t-3xl max-h-[70vh] flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900">{currentCategoryLabel}品种</h3>
              <button onClick={() => setShowBreedSheet(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {/* 搜索 */}
            <div className="px-4 py-3">
              <input
                value={breedSearch} onChange={e => setBreedSearch(e.target.value)}
                placeholder="搜索或直接输入品种名"
                className="w-full bg-slate-50 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#fbbe30]/50"
              />
            </div>

            {/* 品种列表 */}
            <div className="overflow-y-auto flex-1 px-4 pb-6">
              <div className="flex flex-wrap gap-2">
                {filteredBreeds.map(b => (
                  <button
                    key={b} type="button"
                    onClick={() => { setBreedWithEdit(b === '其他' && breedSearch ? breedSearch : b); setShowBreedSheet(false); setBreedSearch(''); }}
                    className={cn(
                      'px-4 py-2 rounded-full text-sm border transition-all',
                      breed === b
                        ? 'bg-[#fbbe30] text-slate-900 border-[#fbbe30] font-bold'
                        : 'bg-white text-slate-600 border-slate-200'
                    )}
                  >
                    {b}
                  </button>
                ))}
                {/* 手动输入不在列表中 */}
                {breedSearch && !filteredBreeds.includes(breedSearch) && (
                  <button
                    type="button"
                    onClick={() => { setBreedWithEdit(breedSearch); setShowBreedSheet(false); setBreedSearch(''); }}
                    className="px-4 py-2 rounded-full text-sm border border-dashed border-[#fbbe30] text-[#c9960b] bg-[#fbbe30]/5"
                  >
                    使用"{breedSearch}"
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
