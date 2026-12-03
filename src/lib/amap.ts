export type LocateResult = {
  lat: number;
  lng: number;
  province: string;
  city: string;
  district: string;
  street: string;
  streetNum: string;   // 门牌号，如 "东兰路358号"
  formatted: string;
};

declare global {
  interface Window {
    AMap?: any;
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

const AMAP_JS_KEY = (import.meta.env.VITE_AMAP_JS_KEY as string) || 'f0ada594352b531d5881cae554fdafbc';
const AMAP_REST_KEY = (import.meta.env.VITE_AMAP_REST_KEY as string) || AMAP_JS_KEY;
const AMAP_SECURITY_CODE = import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined;
const LOCATION_KEY = 'pet_location';
const LEGACY_DISTANCE_KEY = 'pet_distance';
const AMAP_GEOLOCATION_KEY_PREFIX = '_AMap_AMap.Geolocation';

function clearLegacyLocationStorage(): void {
  try {
    localStorage.removeItem(LOCATION_KEY);
    localStorage.removeItem(LEGACY_DISTANCE_KEY);
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(AMAP_GEOLOCATION_KEY_PREFIX)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage can be unavailable in privacy mode; locating should still work.
  }
}

// Remove values written by older app versions. Current location state is kept
// only for the lifetime of this browser tab via sessionStorage.
clearLegacyLocationStorage();

// Chrome DevTools Sensors overrides navigator.geolocation directly.
function browserLocate(timeout = 10000): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('浏览器不支持定位'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      error => reject(new Error(error.message || `浏览器定位失败 (${error.code})`)),
      { enableHighAccuracy: true, timeout, maximumAge: 0 },
    );
  });
}

// Browser geolocation returns WGS-84; AMap reverse geocoding expects GCJ-02.
async function gpsToAmap(lat: number, lng: number): Promise<{ lat: number; lng: number }> {
  const params = new URLSearchParams({
    key: AMAP_REST_KEY,
    locations: `${lng},${lat}`,
    coordsys: 'gps',
  });
  const res = await fetch(`https://restapi.amap.com/v3/assistant/coordinate/convert?${params}`);
  const data = await res.json();
  const [convertedLng, convertedLat] = String(data.locations || '').split(',').map(Number);
  if (data.status !== '1' || !isFinite(convertedLat) || !isFinite(convertedLng)) {
    throw new Error(`坐标转换失败: ${data.info || 'unknown'}`);
  }
  return { lat: convertedLat, lng: convertedLng };
}

// 动态加载高德 JS SDK（含 Geolocation 插件）
function loadAmapSDK(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.AMap?.Geolocation) { resolve(); return; }
    if (AMAP_SECURITY_CODE) {
      window._AMapSecurityConfig = { securityJsCode: AMAP_SECURITY_CODE };
    }
    const existing = document.getElementById('amap-sdk');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('AMap SDK 加载失败')));
      return;
    }
    const script = document.createElement('script');
    script.id = 'amap-sdk';
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${AMAP_JS_KEY}&plugin=AMap.Geolocation`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('AMap SDK 加载失败'));
    document.head.appendChild(script);
  });
}

// 使用高德 JS SDK Geolocation 插件定位（精确到区/街道）
function amapJSLocate(timeout = 10000): Promise<{
  lat: number;
  lng: number;
  province: string;
  city: string;
  district: string;
  street: string;
  streetNum: string;
  formatted: string;
}> {
  return new Promise(async (resolve, reject) => {
    try {
      await loadAmapSDK();
    } catch (e) {
      reject(e); return;
    }
    if (!window.AMap?.Geolocation) { reject(new Error('AMap.Geolocation 不可用')); return; }
    const geo = new window.AMap.Geolocation({
      enableHighAccuracy: true,
      timeout,
      maximumAge: 60000,
      convert: true,          // 自动转 GCJ-02
      showButton: false,
      showMarker: false,
      showCircle: false,
      panToLocation: false,
    });
    geo.getCurrentPosition(async (status: string, result: any) => {
      clearLegacyLocationStorage();
      if (status === 'complete') {
        const pos = result.position;
        const lat = pos.lat ?? pos.getLat?.() ?? 0;
        const lng = pos.lng ?? pos.getLng?.() ?? 0;
        try {
          // 用逆地理接口拿精确门牌号
          const regeo = await amapRegeo(lat, lng);
          resolve({ lat, lng, ...regeo });
        } catch {
          const addr = result.addressComponent || {};
          resolve({
            lat, lng,
            province: addr.province || '',
            city: addr.city || addr.province || '',
            district: addr.district || '',
            street: addr.street || '',
            streetNum: '',
            formatted: result.formattedAddress || '',
          });
        }
      } else {
        reject(new Error(result?.message || 'AMap Geolocation 失败'));
      }
    });
  });
}

async function amapRegeo(lat: number, lng: number): Promise<{
  province: string; city: string; district: string; street: string; streetNum: string; formatted: string;
}> {
  const url = `https://restapi.amap.com/v3/geocode/regeo?location=${lng},${lat}&key=${AMAP_REST_KEY}&extensions=base&radius=1000`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.status !== '1') {
    throw new Error(`逆地理失败[${data.status}]: ${data.info}`);
  }
  const a = data.regeocode?.addressComponent || {};
  const s = (v: unknown): string => Array.isArray(v) ? '' : (v == null ? '' : String(v));
  const sn = a.streetNumber || {};
  const streetName = s(sn.street);
  const streetNo   = s(sn.number);
  const streetNum  = streetName ? `${streetName}${streetNo}` : '';
  return {
    province: s(a.province),
    city: s(a.city),
    district: s(a.district),
    street: streetName,
    streetNum,
    formatted: s(data.regeocode?.formatted_address),
  };
}

export async function amapGeocode(address: string, city?: string): Promise<{
  lat: number; lng: number;
  province: string; city: string; district: string; street: string; formatted: string;
} | null> {
  const params = new URLSearchParams({
    key: AMAP_REST_KEY,
    address,
    output: 'JSON',
  });
  if (city) params.set('city', city);
  const url = `https://restapi.amap.com/v3/geocode/geo?${params.toString()}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.status !== '1' || !data.geocodes?.length) return null;
  const g = data.geocodes[0];
  const [lngStr, latStr] = (g.location || '').split(',');
  const lng = Number(lngStr);
  const lat = Number(latStr);
  if (!isFinite(lng) || !isFinite(lat)) return null;
  const s = (v: unknown): string => Array.isArray(v) ? '' : (v == null ? '' : String(v));
  return {
    lat, lng,
    province: s(g.province),
    city: s(g.city),
    district: s(g.district),
    street: s(g.street),
    formatted: s(g.formatted_address),
  };
}

async function amapIPLocate(): Promise<LocateResult | null> {
  try {
    const res = await fetch(`https://restapi.amap.com/v3/ip?key=${AMAP_REST_KEY}`);
    const data = await res.json();
    if (data.status !== '1' || !data.adcode) return null;
    const s = (v: unknown): string => Array.isArray(v) ? '' : (v == null ? '' : String(v));
    const province = s(data.province);
    const city = s(data.city);
    const query = city || province;
    if (!query) return null;

    const geo = await amapGeocode(query, city || undefined);
    console.info('[locate] IP→geocode', geo);
    if (geo) {
      try {
        const r = await amapRegeo(geo.lng, geo.lat);
        return { lat: geo.lat, lng: geo.lng, ...r };
      } catch {
        return { lat: geo.lat, lng: geo.lng, streetNum: '', ...geo };
      }
    }

    let lat = 0, lng = 0;
    if (data.rectangle) {
      const [sw, ne] = data.rectangle.split(';');
      const [lngW, latS] = sw.split(',').map(Number);
      const [lngE, latN] = ne.split(',').map(Number);
      lng = (lngW + lngE) / 2;
      lat = (latS + latN) / 2;
    }
    if (!lat || !lng) return null;
    try {
      const r = await amapRegeo(lng, lat);
      console.info('[locate] IP→regeo', { lat, lng, ...r });
      return { lat, lng, ...r };
    } catch {
      return {
        lat, lng,
        province, city,
        district: '',
        street: '',
        streetNum: '',
        formatted: [province, city].filter(Boolean).join(' · '),
      };
    }
  } catch {
    return null;
  }
}

// 仅通过 IP 快速定位省份（页面加载时用，不等待 GPS）
export async function locateProvinceByIP(): Promise<{ province: string; city: string; adcode: string } | null> {
  try {
    const res = await fetch(`https://restapi.amap.com/v3/ip?key=${AMAP_REST_KEY}`);
    const data = await res.json();
    if (data.status !== '1' || !data.province) return null;
    const s = (v: unknown): string => Array.isArray(v) ? '' : (v == null ? '' : String(v));
    return { province: s(data.province), city: s(data.city), adcode: s(data.adcode) };
  } catch {
    return null;
  }
}

export function isMobile(): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export type DistrictNode = {
  adcode: string;
  citycode: string;
  name: string;
  center: string;   // "lng,lat" 原始字符串，与高德保持一致
  lat: number;
  lng: number;
  level: 'country' | 'province' | 'city' | 'district' | 'street';
};

export type LocationStorage = {
  citycode: string;
  adcode: string;
  name: string;
  label: string;   // 显示用，如"闵行区 · 古美路街道"
  center: string;
  level: string;
  districts: [];
};

export function saveLocation(node: DistrictNode, label: string): void {
  const payload: LocationStorage = {
    citycode: node.citycode,
    adcode: node.adcode,
    name: node.name,
    label,
    center: node.center,
    level: node.level,
    districts: [],
  };
  sessionStorage.setItem(LOCATION_KEY, JSON.stringify(payload));
}

export function getLocation(): LocationStorage | null {
  try {
    const raw = sessionStorage.getItem(LOCATION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function fetchDistricts(keywords: string, subdistrict = 1): Promise<DistrictNode[]> {
  const url = `https://restapi.amap.com/v3/config/district?keywords=${encodeURIComponent(keywords)}&subdistrict=${subdistrict}&key=${AMAP_REST_KEY}&extensions=base`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.status !== '1') throw new Error(`行政区划接口失败: ${data.info}`);
  const parent = data.districts?.[0];
  return (parent?.districts || []).map((d: any) => {
    const center = d.location || '';
    const [lngStr, latStr] = center.split(',');
    return {
      adcode: d.adcode,
      citycode: Array.isArray(d.citycode) ? '' : (d.citycode || ''),
      name: d.name,
      center,
      lat: Number(latStr) || 0,
      lng: Number(lngStr) || 0,
      level: d.level as DistrictNode['level'],
    };
  });
}

export async function locate(): Promise<LocateResult> {
  console.info('[locate] 开始定位…');

  // Prefer the native browser API so Chrome DevTools Sensors is respected.
  try {
    const gps = await browserLocate();
    const position = await gpsToAmap(gps.lat, gps.lng).catch(() => gps);
    const regeo = await amapRegeo(position.lat, position.lng);
    const result = { lat: position.lat, lng: position.lng, ...regeo };
    console.info('[locate] 浏览器原生定位成功', { gps, result });
    return result;
  } catch (browserErr) {
    console.warn('[locate] 浏览器原生定位失败，尝试高德定位:', (browserErr as Error).message);
  }

  // 优先用高德 JS SDK（GPS + WiFi/基站补偿，可精确到区级别）
  try {
    const r = await amapJSLocate();
    console.info('[locate] AMap JS 定位成功', r);
    if (r.district) return r;
    // 有坐标但无逆地理，补一次 regeo
    const regeo = await amapRegeo(r.lat, r.lng);
    return { ...r, ...regeo };
  } catch (jsErr) {
    console.warn('[locate] AMap JS 定位失败，降级到 IP:', (jsErr as Error).message);
  }

  // 降级：IP 定位（城市级别）
  const ip = await amapIPLocate();
  if (ip) {
    console.info('[locate] IP 结果', ip);
    return ip;
  }

  throw new Error('定位失败，请手动选择城市');
}
