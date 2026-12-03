import { Search, MapPin, Heart, Sparkles, Cat, Dog, Rabbit, Bird, Fish, Bug, Turtle, Plus, X, Check, ChevronDown, Navigation, Loader2, MoreHorizontal, Grid2x2 } from 'lucide-react';
import { Toast } from '../components/Toast';
import { cn } from '../lib/utils';
import { locate, fetchDistricts, saveLocation, getLocation, amapGeocode, DistrictNode, LocateResult } from '../lib/amap';
import { useNavigate } from 'react-router-dom';
import { useState, MouseEvent, useEffect, useRef, useCallback } from 'react';
import { api, Pet } from '../lib/api';
import { useAuthStore } from '../stores/auth';

// 固定分类（不可编辑）
const FIXED_CATEGORIES = [
  { id: 'all', label: '全部', icon: Sparkles },
  { id: 'cat', label: '猫咪', icon: Cat },
  { id: 'dog', label: '狗狗', icon: Dog },
];
// 所有可选的分类
const ALL_OPTIONAL_CATEGORIES = [
  { id: 'hamster', label: '仓鼠', icon: Rabbit },
  { id: 'rabbit', label: '兔子', icon: Rabbit },
  { id: 'bird', label: '鸟类', icon: Bird },
  { id: 'fish', label: '鱼类', icon: Fish },
  { id: 'turtle', label: '龟类', icon: Turtle },
  { id: 'reptile', label: '爬宠', icon: Turtle },
  { id: 'insect', label: '昆虫', icon: Bug },
  { id: 'amphibian', label: '两栖', icon: Fish },
  { id: 'exotic', label: '异宠', icon: Sparkles },
  { id: 'other', label: '其他', icon: MoreHorizontal },
];

const MAX_VISIBLE_CUSTOM = 1;

// 位置选择路径节点
type PickerNode = { name: string; adcode: string; lat: number; lng: number };

export default function Home() {
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore(s => s.isLoggedIn);

  const [pets, setPets] = useState<Pet[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');

  // 搜索：输入立即更新显示值，防抖后才触发请求
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [tagsLoaded, setTagsLoaded] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [tempSelected, setTempSelected] = useState<string[]>([]);
  const [savingTags, setSavingTags] = useState(false);

  const [distance, setDistance] = useState(() => {
    const saved = sessionStorage.getItem('pet_distance');
    return saved ? Number(saved) : 5;
  });
  const [showDistanceDropdown, setShowDistanceDropdown] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [toast, setToast] = useState('');
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  }, []);

  // 当前已选位置（显示用）
  const [locationLabel, setLocationLabel] = useState('');
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);

  // 手动选择器
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [pickerPath, setPickerPath] = useState<PickerNode[]>([]);
  const [pickerItems, setPickerItems] = useState<DistrictNode[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState('');
  const [detectedProvince, setDetectedProvince] = useState('');
  const locatingRef = useRef(false);

  /* ── 加载用户标签 ── */
  useEffect(() => {
    if (!isLoggedIn) { setTagsLoaded(true); return; }
    api.tags.get()
      .then(({ tags }) => setCustomCategories(tags))
      .catch(() => { })
      .finally(() => setTagsLoaded(true));
  }, [isLoggedIn]);

  /* ── 加载宠物列表（依赖 searchQuery + activeTab + 坐标 + 距离） ── */
  const abortRef = useRef<AbortController | null>(null);

  const fetchPets = useCallback(async (
    query: string,
    tab: string,
    coords: { lat: number; lng: number } | null,
    radiusKm: number,
  ) => {
    // 取消上一次未完成的请求
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const category = tab === 'all' ? undefined : tab;
      const { list } = await api.pets.list({
        category,
        search: query || undefined,
        ...(coords ? { lat: coords.lat, lng: coords.lng, radius: radiusKm } : {}),
        pageSize: 50,
      });
      if (!controller.signal.aborted) setPets(list);
    } catch {
      /* ignore */
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPets(searchQuery, activeTab, locationCoords, distance);
  }, [searchQuery, activeTab, locationCoords, distance, fetchPets]);

  /* ── 防抖搜索（300ms） ── */
  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearchQuery(value), 300);
  };
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  /* ── 定位逻辑 ── */
  useEffect(() => {
    const cached = getLocation();
    if (cached) {
      setLocationLabel(cached.label || cached.name);
      if (cached.center) {
        const [lngStr, latStr] = cached.center.split(',');
        setLocationCoords({ lat: Number(latStr), lng: Number(lngStr) });
      }
      return;
    }
    let cancelled = false;
    (async () => {
      setIsLocating(true);
      try {
        const res = await locate();
        if (cancelled) return;
        if (!applyLocateResult(res) && !cancelled) openCityPicker();
      } catch {
        if (!cancelled) openCityPicker();
      } finally {
        if (!cancelled) setIsLocating(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // 把定位结果应用到状态（handleLocate 和初始加载共用）
  const applyLocateResult = useCallback((res: LocateResult) => {
    if (!res.lat || !res.lng || !res.district) return false;
    // 仅精确到街道，保护隐私
    const detail = res.street || '';
    const label = detail ? `${res.district} · ${detail}` : res.district;
    saveLocation(
      {
        adcode: '',
        citycode: '',
        name: detail || res.district,
        center: `${res.lng},${res.lat}`,
        lat: res.lat,
        lng: res.lng,
        level: res.streetNum ? 'street' : 'district',
      },
      label,
    );
    setLocationLabel(label);
    setLocationCoords({ lat: res.lat, lng: res.lng });
    return true;
  }, []);

  const handleLocate = async () => {
    locatingRef.current = false;
    setDetectedProvince('');
    setIsLocating(true);
    try {
      const res = await locate();
      if (applyLocateResult(res)) return;
      // 降级：只有省份 → 开 picker
      const provinceName = res.province;
      if (!provinceName) { openCityPicker(); return; }
      const normalize = (s: string) => s.replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔|藏族/g, '');
      const provinces = await fetchDistricts('中国', 1);
      const provinceNode = provinces.find(p => p.name === provinceName || normalize(p.name) === normalize(provinceName));
      if (!provinceNode) { openCityPicker(); return; }
      const children = await fetchDistricts(provinceNode.adcode, 1);
      setDetectedProvince(provinceNode.name);
      setPickerPath([{ name: provinceNode.name, adcode: provinceNode.adcode, lat: provinceNode.lat, lng: provinceNode.lng }]);
      setPickerItems(children);
      setPickerError('');
      setShowCityPicker(true);
    } catch {
      openCityPicker();
    } finally {
      setIsLocating(false);
    }
  };

  const openCityPicker = async () => {
    setDetectedProvince('');
    setPickerPath([]);
    setPickerError('');
    setShowCityPicker(true);
    setPickerLoading(true);
    try {
      const provinces = await fetchDistricts('中国', 1);
      setPickerItems(provinces);
    } catch {
      setPickerError('加载失败，请重试');
    } finally {
      setPickerLoading(false);
    }
  };

  const handlePickerSelect = async (node: DistrictNode) => {
    const newPath = [...pickerPath, { name: node.name, adcode: node.adcode, lat: node.lat, lng: node.lng }];
    if (node.level === 'street') {
      let finalNode = node;
      if (!node.center) {
        try {
          const address = newPath.map(n => n.name).join('') + node.name;
          const city = pickerPath[0]?.name;
          const geo = await amapGeocode(address, city);
          if (geo) finalNode = { ...node, center: `${geo.lng},${geo.lat}`, lat: geo.lat, lng: geo.lng };
        } catch { /* ignore */ }
      }
      const parts = newPath.map(n => n.name);
      const unique = parts.filter((v, i) => v !== parts[i - 1]);
      const label = unique.slice(-2).join(' · ');
      saveLocation(finalNode, label);
      setLocationLabel(label);
      setLocationCoords({ lat: finalNode.lat, lng: finalNode.lng });
      setShowCityPicker(false);
      return;
    }
    setPickerPath(newPath);
    setPickerLoading(true);
    setPickerError('');
    setPickerItems([]);
    try {
      const children = await fetchDistricts(node.adcode, 1);
      if (children.length === 0) {
        let finalNode = node;
        if (!node.center) {
          try {
            const address = newPath.map(n => n.name).join('');
            const geo = await amapGeocode(address, pickerPath[0]?.name);
            if (geo) finalNode = { ...node, center: `${geo.lng},${geo.lat}`, lat: geo.lat, lng: geo.lng };
          } catch { /* ignore */ }
        }
        const unique = newPath.map(n => n.name).filter((v, i, a) => v !== a[i - 1]);
        const label = unique.slice(-2).join(' · ');
        saveLocation(finalNode, label);
        setLocationLabel(label);
        setLocationCoords({ lat: finalNode.lat, lng: finalNode.lng });
        setShowCityPicker(false);
      } else {
        setPickerItems(children);
      }
    } catch {
      setPickerError('加载失败，请重试');
    } finally {
      setPickerLoading(false);
    }
  };

  const handlePickerBack = async () => {
    if (pickerPath.length === 0) { setShowCityPicker(false); return; }
    const newPath = pickerPath.slice(0, -1);
    setPickerPath(newPath);
    setPickerLoading(true);
    setPickerError('');
    setPickerItems([]);
    try {
      const keywords = newPath.length === 0 ? '中国' : newPath[newPath.length - 1].adcode;
      const items = await fetchDistricts(keywords, 1);
      setPickerItems(items);
    } catch {
      setPickerError('加载失败，请重试');
    } finally {
      setPickerLoading(false);
    }
  };

  /* ── 收藏切换 ── */
  const handleToggleFavorite = async (id: number, e: MouseEvent) => {
    e.stopPropagation();
    if (!isLoggedIn) { navigate('/login'); return; }
    const pet = pets.find(p => p.id === id);
    const willFavorite = pet ? !pet.isFavorited : true;
    setPets(prev => prev.map(p => p.id === id ? { ...p, isFavorited: willFavorite } : p));
    try {
      await api.pets.toggleFavorite(id);
      showToast(willFavorite ? '收藏成功' : '已取消收藏');
    } catch {
      setPets(prev => prev.map(p => p.id === id ? { ...p, isFavorited: !willFavorite } : p));
    }
  };

  /* ── 标签弹窗 ── */
  // 即时添加标签
  const addCategory = async (id: string) => {
    if (customCategories.includes(id)) return;
    const next = [...customCategories, id];
    setCustomCategories(next);
    if (isLoggedIn) {
      try { await api.tags.save(next); } catch { setCustomCategories(customCategories); }
    }
  };

  // 即时删除标签
  const removeCategory = async (id: string) => {
    const next = customCategories.filter(c => c !== id);
    setCustomCategories(next);
    if (activeTab === id) setActiveTab('all');
    if (isLoggedIn) {
      try { await api.tags.save(next); } catch { setCustomCategories(customCategories); }
    }
  };

  // 兼容旧 edit modal（保留以防万一）
  const openEditModal = () => {
    setTempSelected([...customCategories]);
    setShowEditModal(true);
  };
  const toggleTempCategory = (id: string) => {
    setTempSelected(prev => prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]);
  };
  const saveCategories = async () => {
    setSavingTags(true);
    try {
      if (isLoggedIn) await api.tags.save(tempSelected);
      setCustomCategories(tempSelected);
      setShowEditModal(false);
    } catch { } finally { setSavingTags(false); }
  };

  /* ── 客户端按自定义 tab 过滤（已由服务端按 category 过滤，custom tab 需再过滤） ── */
  const isCustomTab = !FIXED_CATEGORIES.find(c => c.id === activeTab);
  const displayPets = isCustomTab
    ? pets.filter(p => p.category === activeTab)
    : pets;

  return (
    <div className="flex flex-col h-full bg-[#fdfcf9] relative">
      {toast && <Toast message={toast} />}
      <div className="shrink-0 bg-white border-b border-slate-100 z-20 flex flex-col pt-3">
        <header className="flex items-center px-4 pb-2">
          <h1 className="text-lg font-bold text-slate-900">宠物领养</h1>
        </header>

        <div className="px-4 pt-1 pb-2">
          <div className="flex w-full items-center rounded-xl bg-slate-100 h-10">
            <div className="flex items-center justify-center pl-3 text-slate-500">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="搜索心仪的宠物"
              className="w-full bg-transparent border-none focus:ring-0 px-2 text-sm placeholder:text-slate-500"
            />
            {searchInput && (
              <button
                onClick={() => handleSearchChange('')}
                className="pr-3 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 位置选择栏 */}
        <div className="px-4 pt-1 pb-2 flex items-center gap-2">
          <button
            onClick={openCityPicker}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full hover:bg-slate-200 active:scale-95 transition-all"
          >
            <MapPin className="w-3.5 h-3.5 text-[#fbbe30]" />
            <span>{isLocating ? '定位中…' : (locationLabel || '选择位置')}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
          <button
            onClick={handleLocate}
            disabled={isLocating}
            title="重新定位"
            className="size-7 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 active:scale-95 transition-all disabled:opacity-50"
          >
            {isLocating
              ? <Loader2 className="w-3.5 h-3.5 text-slate-500 animate-spin" />
              : <Navigation className="w-3.5 h-3.5 text-slate-500" />
            }
          </button>
        </div>

        <div className="pt-1 pb-2 flex items-center">
          {/* 左侧可横滑区域 */}
          <div
            className="flex items-center gap-2 overflow-x-auto pl-4 flex-1 min-w-0"
            style={{ scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}
          >
            {FIXED_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveTab(cat.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all active:scale-95 shrink-0",
                    isActive ? "bg-[#fbbe30] text-slate-900" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span className={cn("text-xs font-medium", isActive && "font-bold")}>{cat.label}</span>
                </button>
              );
            })}

            {customCategories.map((catId) => {
              const cat = ALL_OPTIONAL_CATEGORIES.find(c => c.id === catId);
              if (!cat) return null;
              const Icon = cat.icon;
              const isActive = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveTab(cat.id)}
                  className={cn(
                    "flex items-center gap-1 px-3 py-1.5 rounded-full whitespace-nowrap transition-all active:scale-95 shrink-0",
                    isActive ? "bg-[#fbbe30] text-slate-900" : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className={cn("text-xs font-medium", isActive && "font-bold")}>{cat.label}</span>
                </button>
              );
            })}
            {/* 右侧渐变遮罩占位，避免最后一项被遮住 */}
            <span className="shrink-0 w-2" />
          </div>

          {/* 右侧固定"更多"按钮，带左侧渐变遮罩 */}
          <div className="relative shrink-0 pl-1 pr-4"
            style={{ background: 'linear-gradient(to right, transparent, white 30%)' }}>
            <button
              onClick={() => setShowMoreSheet(true)}
              className={cn(
                "flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-all active:scale-95 border",
                customCategories.some(id => id === activeTab && !FIXED_CATEGORIES.find(c => c.id === activeTab))
                  ? "bg-[#fbbe30] border-[#fbbe30] text-slate-900"
                  : "bg-white border-slate-200 text-slate-500"
              )}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              <span className="text-xs font-medium">更多</span>
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto">
        <div className="px-4 flex justify-between items-center pt-4 pb-1">
          <h3 className="text-base font-bold text-slate-900">待领养宠物</h3>
          <div className="relative">
            <button
              onClick={() => setShowDistanceDropdown(!showDistanceDropdown)}
              className="flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full hover:bg-slate-200 transition-colors"
            >
              <span>附近 {distance}km</span>
              <ChevronDown className={cn("w-3 h-3 transition-transform", showDistanceDropdown && "rotate-180")} />
            </button>
            {showDistanceDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowDistanceDropdown(false)} />
                <div className="absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-slate-100 py-1 z-20 min-w-[80px]">
                  {[3, 5, 10, 15, 20, 30].map((d) => (
                    <button
                      key={d}
                      onClick={() => { setDistance(d); sessionStorage.setItem('pet_distance', String(d)); setShowDistanceDropdown(false); }}
                      className={cn(
                        "w-full text-xs text-left px-3 py-2 hover:bg-slate-50 transition-colors",
                        distance === d ? "text-[#fbbe30] font-bold" : "text-slate-600"
                      )}
                    >
                      {d}km
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4 pt-2">
          {loading ? (
            <div className="col-span-2 py-12 flex justify-center">
              <Loader2 className="w-6 h-6 text-slate-300 animate-spin" />
            </div>
          ) : displayPets.length > 0 ? (
            displayPets.map((pet) => (
              <div key={pet.id} className="flex flex-col gap-2 group cursor-pointer" onClick={() => navigate(`/pet/${pet.id}`)}>
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-slate-100 shadow-sm">
                  <img
                    src={pet.images[0]}
                    alt={pet.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <button
                    className="absolute top-2 right-2 size-8 flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm shadow-sm active:scale-90 transition-all hover:bg-white"
                    onClick={(e) => handleToggleFavorite(pet.id, e)}
                  >
                    <Heart className={cn(
                      "w-4 h-4 transition-colors",
                      pet.isFavorited ? "fill-red-500 text-red-500" : "text-slate-400 hover:text-slate-600"
                    )} />
                  </button>
                </div>
                <div className="px-0.5">
                  <div className="flex justify-between items-center">
                    <p className="font-bold text-sm text-slate-900">{pet.name}</p>
                    <span className="text-[11px] text-[#fbbe30] font-bold bg-[#fbbe30]/10 px-1.5 py-0.5 rounded">{/^\d+$/.test(pet.age) ? `${pet.age}岁` : pet.age}</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-500 text-[11px] mt-1">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{pet.locationName}</span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-2 py-12 text-center text-slate-400 text-sm">
              暂无相关的宠物记录
            </div>
          )}
        </div>
      </main>

      {/* 更多分类底部浮层 */}
      {showMoreSheet && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowMoreSheet(false)} />
          <div className="relative bg-white rounded-t-2xl px-4 pt-4 pb-22 max-h-[75vh] flex flex-col">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">全部分类</h3>
              <button onClick={() => setShowMoreSheet(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 space-y-5">
              {/* 基础 */}
              <div>
                <p className="text-xs text-slate-400 font-medium mb-2">基础</p>
                <div className="flex flex-wrap gap-2">
                  {FIXED_CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const isActive = activeTab === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => { setActiveTab(cat.id); setShowMoreSheet(false); }}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-2 rounded-full transition-all active:scale-95",
                          isActive ? "bg-[#fbbe30] text-slate-900 font-bold" : "bg-slate-100 text-slate-600"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{cat.label}</span>
                        {isActive && <Check className="w-3.5 h-3.5 ml-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 我的标签 */}
              <div>
                <p className="text-xs text-slate-400 font-medium mb-2">
                  我的标签
                  <span className="text-slate-300 ml-1 font-normal">点击筛选，× 移除</span>
                </p>
                {customCategories.length === 0 ? (
                  <p className="text-xs text-slate-300 py-1">还没有添加标签，从下方探索分类添加</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {customCategories.map((catId) => {
                      const cat = ALL_OPTIONAL_CATEGORIES.find(c => c.id === catId);
                      if (!cat) return null;
                      const Icon = cat.icon;
                      const isActive = activeTab === cat.id;
                      return (
                        <div
                          key={cat.id}
                          className={cn(
                            "flex items-center gap-1.5 pl-3 pr-1.5 py-2 rounded-full transition-all",
                            isActive ? "bg-[#fbbe30] text-slate-900" : "bg-slate-100 text-slate-600"
                          )}
                        >
                          <button
                            className="flex items-center gap-1.5 active:scale-95"
                            onClick={() => { setActiveTab(cat.id); setShowMoreSheet(false); }}
                          >
                            <Icon className="w-4 h-4" />
                            <span className={cn("text-sm", isActive && "font-bold")}>{cat.label}</span>
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); removeCategory(cat.id); }}
                            className={cn(
                              "ml-0.5 rounded-full p-0.5 transition-colors",
                              isActive ? "hover:bg-black/10" : "hover:bg-slate-200"
                            )}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 探索分类 */}
              {(() => {
                const remaining = ALL_OPTIONAL_CATEGORIES.filter(c => !customCategories.includes(c.id));
                if (remaining.length === 0) return null;
                return (
                  <div>
                    <p className="text-xs text-slate-400 font-medium mb-2">
                      探索分类
                      <span className="text-slate-300 ml-1 font-normal">点击添加到我的标签</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {remaining.map((cat) => {
                        const Icon = cat.icon;
                        return (
                          <button
                            key={cat.id}
                            onClick={() => addCategory(cat.id)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-50 text-slate-500 border border-dashed border-slate-200 transition-all active:scale-95 hover:border-slate-300"
                          >
                            <Icon className="w-4 h-4" />
                            <span className="text-sm">{cat.label}</span>
                            <Plus className="w-3 h-3 text-slate-400" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 编辑标签弹窗 */}
      {showEditModal && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowEditModal(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl p-4 pb-22 max-h-[70vh] overflow-hidden flex flex-col animate-slideUp">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">选择标签</h3>
              <button onClick={() => setShowEditModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-3">
              {tempSelected.length > 0 ? (
                <span>已选择 <span className="text-[#fbbe30] font-bold">{tempSelected.length}</span> 个标签</span>
              ) : (
                <span>点击标签添加或移除，已选标签会在首页显示</span>
              )}
            </p>

            <div className="flex-1 overflow-y-auto">
              <div className="flex flex-wrap gap-2">
                {ALL_OPTIONAL_CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = tempSelected.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      onClick={() => toggleTempCategory(cat.id)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-2 rounded-full transition-all active:scale-95",
                        isSelected ? "bg-[#fbbe30] text-slate-900" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-sm font-medium">{cat.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 ml-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-3 mt-4 pt-4 border-t border-slate-100">
              <button
                onClick={() => setShowEditModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 font-medium text-sm active:scale-[0.98] transition-transform"
              >
                取消
              </button>
              <button
                onClick={saveCategories}
                disabled={savingTags}
                className="flex-1 py-2.5 rounded-xl bg-[#fbbe30] text-slate-900 font-bold text-sm active:scale-[0.98] transition-transform disabled:opacity-60 flex items-center justify-center gap-1"
              >
                {savingTags ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                完成 ({tempSelected.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 城市/街道选择器 */}
      {showCityPicker && (
        <div className="fixed inset-0 z-50" onClick={() => setShowCityPicker(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            onClick={e => e.stopPropagation()}
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl flex flex-col pb-20 animate-[slideUp_0.25s_ease-out]"
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2">
                {pickerPath.length > 0 && (
                  <button
                    onClick={handlePickerBack}
                    className="size-7 rounded-full bg-slate-100 flex items-center justify-center active:scale-95"
                  >
                    <ChevronDown className="w-4 h-4 text-slate-500 rotate-90" />
                  </button>
                )}
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {pickerPath.length === 0 && '选择省份'}
                    {pickerPath.length === 1 && (detectedProvince
                      ? `选择你的区域 · ${pickerPath[0].name}`
                      : `选择城市 · ${pickerPath[0].name}`)}
                    {pickerPath.length === 2 && `选择区/县 · ${pickerPath[1].name}`}
                    {pickerPath.length >= 3 && `选择街道/镇 · ${pickerPath[pickerPath.length - 1].name}`}
                  </h3>
                  {pickerPath.length > 0 && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {pickerPath.map(n => n.name).join(' › ')}
                    </p>
                  )}
                </div>
              </div>
              <button onClick={() => setShowCityPicker(false)} className="size-7 rounded-full bg-slate-100 flex items-center justify-center active:scale-95">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {detectedProvince && pickerPath.length === 1 && (
              <div className="mx-5 mt-3 mb-1 px-3 py-2 bg-amber-50 rounded-xl flex items-center gap-2 shrink-0">
                <Navigation className="w-3.5 h-3.5 text-[#fbbe30] shrink-0" />
                <p className="text-xs text-amber-700">已定位到 <span className="font-semibold">{detectedProvince}</span>，请继续选择你的区域</p>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-3 py-3 max-h-[58vh]">
              {pickerLoading && (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
                </div>
              )}
              {pickerError && (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <p className="text-sm text-slate-400">{pickerError}</p>
                  <button onClick={handlePickerBack} className="text-xs text-[#fbbe30] font-medium">重试</button>
                </div>
              )}
              {!pickerLoading && !pickerError && pickerItems.map(item => (
                <button
                  key={item.adcode}
                  onClick={() => handlePickerSelect(item)}
                  className="w-full text-left px-4 py-3 rounded-xl text-sm text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition-colors flex items-center justify-between"
                >
                  <span>{item.name}</span>
                  {item.level !== 'street' && <ChevronDown className="w-3.5 h-3.5 text-slate-300 -rotate-90" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
