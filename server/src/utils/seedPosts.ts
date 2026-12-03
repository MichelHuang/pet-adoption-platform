/**
 * 论坛 Demo 数据种子脚本
 * 运行：npx tsx src/utils/seedPosts.ts
 */
import 'dotenv/config';
import prisma from './prisma';

const DEMO_POSTS = [
  // 猫咪
  { title: '我的布偶猫终于肯主动蹭我了！', content: '养了快半年，今天它第一次主动跳上沙发趴在我腿上，眼泪要出来了……\n\n有没有同款铲屎官？布偶真的超粘人，只是前期磨合需要耐心。', category: 'cat', images: ['https://images.unsplash.com/photo-1548802673-380ab8ebc7b7?auto=format&fit=crop&q=80&w=800'], adcode: '310112', likes: 89, comments: 12 },
  { title: '银渐层换毛期到了，满地毛怎么处理？', content: '每年这个时候都要崩溃，地板上、衣服上、沙发上……全是毛。\n\n请问大家有什么好用的除毛神器推荐吗？吸毛滚、宠物吸尘器都试过但感觉效果一般。', category: 'cat', images: [], adcode: '310104', likes: 45, comments: 31 },
  { title: '猫咪突然不吃东西了，去医院检查结果出来了', content: '之前发帖说猫不吃东西，大家让我去医院，今天出结果了——是轻度胰腺炎。\n\n医生说需要打针+清淡饮食，大家以后注意，猫咪不能吃太油腻的东西！感谢大家关心🙏', category: 'cat', images: ['https://images.unsplash.com/photo-1526336024174-e58f5cdd8e13?auto=format&fit=crop&q=80&w=800'], adcode: '310115', likes: 203, comments: 47 },
  { title: '领养代替购买，我从福利机构带走了一只三花', content: '去年这时候去机构探访，一只三花一直贴着我不走，就这样把它带回家了。\n\n现在整天在家到处巡逻，特别有安全感。领养真的超推荐！', category: 'cat', images: ['https://images.unsplash.com/photo-1513360371669-4adf3dd7dff8?auto=format&fit=crop&q=80&w=800', 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=800'], adcode: '310110', likes: 312, comments: 58 },

  // 狗狗
  { title: '柯基第一次下水，反应太可爱了！', content: '带它去宠物游泳馆，以为它会怕水，结果扑通一声自己就跳进去了……\n\n全程嗷嗷叫超兴奋，回家之后累得直接趴倒睡着。建议所有柯基主人都去试试！', category: 'dog', images: ['https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=800'], adcode: '310112', likes: 156, comments: 29 },
  { title: '哈士奇拆家现场记录，今天轮到沙发了', content: '沙发买了才三个月……\n\n大家说说怎么训练不乱咬东西？我已经买了很多磨牙棒了，但它就是喜欢沙发和鞋子😭', category: 'dog', images: ['https://images.unsplash.com/photo-1605897472359-85e4b94d685d?auto=format&fit=crop&q=80&w=800', 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=800'], adcode: '310104', likes: 278, comments: 63 },
  { title: '金毛老了，陪伴了我12年', content: '今天带它去做了全面体检，医生说心脏有些问题，需要控制运动量。\n\n它还是一如既往地开心，看到我就摇尾巴。希望它能再陪我久一点。', category: 'dog', images: ['https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=800'], adcode: '310115', likes: 891, comments: 134 },
  { title: '博美第一次剃毛，认不出来了哈哈哈', content: '本来想给它剪个清爽造型，结果理发店给剪得太短了……\n\n现在每天出门遛弯被问"这是什么犬"😂 毛快点长回来吧！', category: 'dog', images: ['https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=800'], adcode: '310110', likes: 445, comments: 87 },

  // 仓鼠
  { title: '黄金仓鼠原来这么亲人！新手养鼠心得', content: '之前以为仓鼠会一直咬人，结果我家这只黄金从第二周开始就愿意趴在手心睡觉了。\n\n分享几个新手技巧：1. 不要强行抓它，让它自己走上来 2. 喂葵花籽建立信任 3. 每天固定时间互动', category: 'hamster', images: ['https://images.unsplash.com/photo-1425082661705-1834bfd09dca?auto=format&fit=crop&q=80&w=800'], adcode: '310112', likes: 67, comments: 19 },
  { title: '仓鼠囤粮太多，把自己的小脸撑成球了', content: '今天清理笼子，从它的仓库里掏出来了足足两把葵花籽……\n\n它在旁边急得团团转，一直用小爪子刨我😭 还给它放回去了，太可怜了。', category: 'hamster', images: ['https://images.unsplash.com/photo-1425082661705-1834bfd09dca?auto=format&fit=crop&q=80&w=800'], adcode: '310104', likes: 234, comments: 41 },

  // 兔子
  { title: '垂耳兔日常：每天必须要抱抱才肯吃饭', content: '我家这只从小养成了坏习惯，每天早上不抱它在手里转一圈，它就在笼子角落生闷气不吃东西……\n\n有没有兔友遇到这种情况？纯纯的小祖宗。', category: 'rabbit', images: ['https://images.unsplash.com/photo-1585110396000-c9ffd4e4b308?auto=format&fit=crop&q=80&w=800'], adcode: '310115', likes: 189, comments: 36 },

  // 鸟类
  { title: '玄凤鹦鹉学哨子，现在整天在吹🎵', content: '教了它一个月，终于会完整地吹一首《小星星》了！\n\n不过现在的问题是它从早吹到晚，邻居已经来敲门三次了……社恐的我被逼着和邻居建立了关系😂', category: 'bird', images: ['https://images.unsplash.com/photo-1552728089-57bdde30beb3?auto=format&fit=crop&q=80&w=800'], adcode: '310112', likes: 523, comments: 76 },

  // 鱼类
  { title: '锦鲤换大缸了，现在游起来美翻了', content: '从60cm缸升级到了1.2m的大缸，三条锦鲤终于有地方畅游了。\n\n顺便分享一下换缸注意事项：新缸一定要提前养水，最少一周，不然鱼很容易应激。', category: 'fish', images: ['https://images.unsplash.com/photo-1535591273668-578e31182c4f?auto=format&fit=crop&q=80&w=800'], adcode: '310104', likes: 98, comments: 22 },

  // 通用/其他
  { title: '宠物医院踩坑记录，希望帮到大家', content: '最近换了家新开的宠物医院，这里整理一下我遇到的几个坑：\n\n1. 某些医院会过度推荐自费项目，体检时先问清楚哪些是必须做的\n2. 抗生素不是万能的，医生说要用才用\n3. 手术前一定要问麻醉方案\n\n大家有没有好的医院推荐？', category: 'other', images: [], adcode: '310112', likes: 734, comments: 189 },
  { title: '第一次养宠物，现在完全变成宠物奴了', content: '去年这时候我还觉得养宠物麻烦，现在每天下班第一件事就是冲回家看它。\n\n生活节奏变了很多，作息规律了、出门不乱消费了、连社交都少了……但很满足。', category: 'other', images: ['https://images.unsplash.com/photo-1450778869180-41d0601e046e?auto=format&fit=crop&q=80&w=800'], adcode: '310115', likes: 456, comments: 92 },
];

async function main() {
  // 找几个已有用户
  const users = await prisma.user.findMany({ take: 5, orderBy: { id: 'asc' } });
  if (users.length === 0) {
    console.log('没有用户，请先注册至少一个账号');
    return;
  }

  let created = 0;
  for (let i = 0; i < DEMO_POSTS.length; i++) {
    const p = DEMO_POSTS[i];
    const user = users[i % users.length];

    const post = await prisma.post.create({
      data: {
        userId:   user.id,
        title:    p.title,
        content:  p.content,
        images:   p.images,
        category: p.category,
        adcode:   p.adcode,
      },
    });

    // 模拟点赞数
    const likerIds = users.map(u => u.id).filter(id => id !== user.id);
    const likeCnt  = Math.min(p.likes % likerIds.length, likerIds.length);
    for (let j = 0; j < likeCnt; j++) {
      await prisma.like.upsert({
        where: { postId_userId: { postId: post.id, userId: likerIds[j] } },
        create: { postId: post.id, userId: likerIds[j] },
        update: {},
      });
    }

    created++;
    console.log(`✅ ${post.id}: ${post.title}`);
  }

  console.log(`\n🎉 共创建 ${created} 条帖子`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
