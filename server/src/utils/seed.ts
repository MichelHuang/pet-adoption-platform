import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEMO_PETS = [
  { name: '小橘', category: 'cat',     age: '幼猫',  gender: 1, locationName: '上海 · 静安', adcode: '310106', images: ['https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&q=80&w=400&h=500'], desc: '活泼好动的小橘猫，健康可爱' },
  { name: '旺财', category: 'dog',     age: '2岁',   gender: 1, locationName: '上海 · 徐汇', adcode: '310104', images: ['https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=400&h=500'], desc: '忠诚稳重的柴犬，温顺亲人' },
  { name: '米修', category: 'cat',     age: '1岁',   gender: 0, locationName: '上海 · 浦东', adcode: '310115', images: ['https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=400&h=500'], desc: '温柔安静的米色猫，适合安静家庭' },
  { name: '豆豆', category: 'dog',     age: '6个月', gender: 0, locationName: '上海 · 长宁', adcode: '310105', images: ['https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=400&h=500'], desc: '活力满满的小狗，喜欢玩耍' },
  { name: '雪球', category: 'hamster', age: '3个月', gender: 0, locationName: '上海 · 黄浦', adcode: '310101', images: ['https://images.unsplash.com/photo-1585110396000-c9ffd4e4b308?auto=format&fit=crop&q=80&w=400&h=500'], desc: '圆滚滚的白色仓鼠，超级萌' },
  { name: '奶酪', category: 'cat',     age: '8个月', gender: 1, locationName: '上海 · 静安', adcode: '310106', images: ['https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&q=80&w=400&h=500'], desc: '奶黄色渐层猫，毛茸茸超好摸' },
  { name: '小绿', category: 'reptile', age: '1岁',   gender: 0, locationName: '上海 · 虹口', adcode: '310109', images: ['https://images.unsplash.com/photo-1552728089-57bdde30beb3?auto=format&fit=crop&q=80&w=400&h=500'], desc: '温顺的绿鬣蜥，适合有经验的主人' },
  { name: '啾啾', category: 'bird',    age: '6个月', gender: 1, locationName: '上海 · 杨浦', adcode: '310110', images: ['https://images.unsplash.com/photo-1552728089-57bdde30beb3?auto=format&fit=crop&q=80&w=400&h=500'], desc: '爱唱歌的虎皮鹦鹉，活泼好动' },
  { name: '小金', category: 'fish',    age: '2个月', gender: 0, locationName: '上海 · 普陀', adcode: '310107', images: ['https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?auto=format&fit=crop&q=80&w=400&h=500'], desc: '品相优良的金鱼，观赏价值高' },
  { name: '阿布', category: 'rabbit',  age: '1岁',   gender: 1, locationName: '上海 · 闵行', adcode: '310112', images: ['https://images.unsplash.com/photo-1504450874802-0ba2bcd9b5ae?auto=format&fit=crop&q=80&w=400&h=500'], desc: '垂耳兔，超级温顺，适合初次养兔的家庭' },
];

async function main() {
  // 找或创建一个演示用户
  let demoUser = await prisma.user.findFirst({ where: { email: 'demo@petadopt.com' } });
  if (!demoUser) {
    demoUser = await prisma.user.create({
      data: {
        email: 'demo@petadopt.com',
        nickname: '演示用户',
        passwordHash: 'demo',
      },
    });
    console.log('Created demo user:', demoUser.id);
  }

  // 检查是否已有数据
  const existingCount = await prisma.pet.count();
  if (existingCount > 0) {
    console.log(`Already have ${existingCount} pets, skipping seed.`);
    return;
  }

  for (const pet of DEMO_PETS) {
    await prisma.pet.create({
      data: { ...pet, userId: demoUser.id },
    });
  }
  console.log(`Seeded ${DEMO_PETS.length} demo pets.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
