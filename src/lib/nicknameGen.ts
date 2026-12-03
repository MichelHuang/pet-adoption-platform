// 随机昵称生成器，中英文各一套
const ZH_ADJ  = ['快乐','温柔','勇敢','可爱','聪明','淡定','萌萌','暖心','活泼','优雅','呆萌','慵懒','机智','安静','热情'];
const ZH_NOUN = ['小猫','橘猫','柴犬','仓鼠','兔兔','企鹅','熊猫','海豚','狐狸','浣熊','松鼠','小鹿','北极熊','布偶','金毛'];
const EN_ADJ  = ['Happy','Cozy','Fluffy','Brave','Sweet','Gentle','Sunny','Lucky','Fuzzy','Tiny'];
const EN_NOUN = ['Panda','Kitten','Puppy','Bunny','Hamster','Corgi','Husky','Shiba','Mochi','Cookie'];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomNickname(): string {
  const useChinese = Math.random() > 0.4;
  if (useChinese) {
    return pick(ZH_ADJ) + pick(ZH_NOUN) + String(Math.floor(Math.random() * 100)).padStart(2, '0');
  }
  return pick(EN_ADJ) + pick(EN_NOUN) + String(Math.floor(Math.random() * 100)).padStart(2, '0');
}
