import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// 中心点：121.396451, 31.156452（闵行区·东兰路）
// 所有坐标都在 5km 内
const COORDS: Record<string, { lat: number; lng: number; locationName: string; adcode: string }> = {
  '小橘': { lat: 31.168, lng: 121.402, locationName: '上海 · 闵行', adcode: '310112' },
  '旺财': { lat: 31.152, lng: 121.378, locationName: '上海 · 闵行', adcode: '310112' },
  '米修': { lat: 31.143, lng: 121.415, locationName: '上海 · 闵行', adcode: '310112' },
  '豆豆': { lat: 31.176, lng: 121.389, locationName: '上海 · 闵行', adcode: '310112' },
  '雪球': { lat: 31.160, lng: 121.420, locationName: '上海 · 闵行', adcode: '310112' },
  '奶酪': { lat: 31.138, lng: 121.395, locationName: '上海 · 闵行', adcode: '310112' },
  '小绿': { lat: 31.172, lng: 121.418, locationName: '上海 · 闵行', adcode: '310112' },
  '啾啾': { lat: 31.148, lng: 121.370, locationName: '上海 · 闵行', adcode: '310112' },
  '小金': { lat: 31.182, lng: 121.407, locationName: '上海 · 闵行', adcode: '310112' },
  '阿布': { lat: 31.135, lng: 121.375, locationName: '上海 · 闵行', adcode: '310112' },
};

async function main() {
  for (const [name, coord] of Object.entries(COORDS)) {
    const updated = await prisma.pet.updateMany({
      where: { name },
      data: { lat: coord.lat, lng: coord.lng, locationName: coord.locationName, adcode: coord.adcode },
    });
    console.log(`${name}: updated ${updated.count} row(s)`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
