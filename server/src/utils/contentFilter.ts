// ----------------------------------------------------------------------
// 1. 结构化违规词库定义（可根据实际需求继续添加新词）
// ----------------------------------------------------------------------
export const BANNED_CATEGORIES: Record<string, { label: string; words: string[] }> = {
  // 色情 / 涉黄
  porn: {
    label: '包含色情或不良内容',
    words: [
      '色情', '裸体', '脱衣', '做爱', '性爱', 'av', 'porn', 'xxx', '约炮', '援交',
      '卖淫', '嫖娼', '淫秽', '情色', '黄色网站', '三级片', '成人片', '成人', '口交',
      '手淫', '自慰', '强奸', '迷药', '偷拍', '走光', '乱伦', '嫖资', '兼职妹', '操逼',
      '大胸', '嫩妹', '同城约', '看片', '无码', '高清三级', '福利姬', '私房照', '幼女'
    ]
  },

  // 赌博 / 彩票
  gambling: {
    label: '包含赌博或高风险彩票内容',
    words: [
      '赌博', '赌场', '网赌', '博彩', '彩票平台', '六合彩', '威尼斯人', '澳门赌',
      '下注', '押注', '赌球', '赌马', '百家乐', '老虎机', '炸金花', '牛牛游戏',
      '棋牌作弊', '开奖网', '彩票预测', '信誉盘', '高赔率', '充值返利', '德州扑克',
      '龙虎斗', '外挂辅助', '透视挂', '私彩', '庄家'
    ]
  },

  // 辱骂 / 仇恨 / 攻击
  abuse: {
    label: '包含侮辱、攻击或不文明言论',
    words: [
      '傻逼', '煞笔', '沙雕', '妈的', '操你', '去死', '滚蛋', '废物', '贱人',
      '混蛋', '王八蛋', '狗娘养', '臭婊子', '脑残', '智障', '白痴', '畜生',
      '死妈', '你妈死', '草泥马', '傻狗', '二逼', 'fuck', 'shit', '狗日', '尼玛',
      '狗东西', '全家死光', '贱货', '杂种', '逼样', '逼脸', '底层人', '社会底层', '死全家'
    ]
  },

  // 诈骗 / 引流 / 黑产
  fraud: {
    label: '包含广告引流或诈骗信息',
    words: [
      '加我微信', '加微信赚钱', '私聊发财', '点击链接领红包', '免费领取', '内部资料',
      '一夜暴富', '稳赚不赔', '资金盘', '割韭菜', '兼职日结', '刷单', '刷钻',
      '代刷网', '套现', '花呗套现', '信用卡套现', '跑分', '洗钱', '买卖账号',
      '挂机赚钱', '网赚', '低价代充', '买卖身份', '办证', '刻章',

      // --- 洗钱 / 资金黑产 ---
      '对公账户', '对私转账', '过账', '走账', '走账通道', '资金归集', '资金池',
      '对敲', '虚假贸易', '空壳公司', '过桥资金', '第四方支付', '二清机构',
      '跑分平台', '跑分单', '码商',  '拉人头', 'U卡', 'usdt承兑',
      'usdt跑分', 'usdt', '点U', '场外交易', 'otc兑换', '稳定币兑换', '虚拟币套现',
      'pos机套现', '手续费返点', '过资金',

      // --- 账户 / 身份黑产 ---
      '银行卡出售', '对公户出租', '企业对公账户买卖', '电话卡出售', '猫池',
      '接码平台', '实名认证出售', '身份证买卖', '人脸识别破解', '实名卡',
      '四件套', '料子出售', '黑卡出售'
    ]
  },

  // 违禁品 / 毒品 / 危险品
  contraband: {
    label: '包含违禁品或危险信息',
    words: [
      '大麻', '冰毒', '海洛因', '摇头丸', 'K粉', '麻古', '走私', '买枪', '枪支',
      '弹药', '仿真枪', '气枪', '弩', '管制刀具', '窃听器', '针孔摄像', '伪基站',
      '炸药', '剧毒', '催情药', '迷魂药', '听话水'
    ]
  },

  // 涉政 / 敏感 (国内应用上线必备预留)
  politics: {
    label: '包含敏感政治或违规网络接入信息',
    words: [
      '翻墙', '梯子', '科学上网', 'vpn', '习近平', '习包子', '毛泽东', '节点', 'ssr', '小火箭', 'v2ray', '机场推荐'
    ]
  }
};

// ----------------------------------------------------------------------
// 2. 正则表达式预编译（只在模块加载时编译一次，极致提升性能）
// ----------------------------------------------------------------------

/** 转义正则中的特殊字符，防止语法崩溃 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 分类预编译规则表 */
const COMPILED_RULES = Object.entries(BANNED_CATEGORIES).map(([key, item]) => {
  const patternString = item.words.map(escapeRegExp).join('|');
  return {
    key,
    label: item.label,
    regex: new RegExp(patternString, 'i')
  };
});

/** 全局汇总正则（用于 containsBannedContent 的毫秒级快速打回） */
const ALL_WORDS = Object.values(BANNED_CATEGORIES).flatMap(category => category.words);
const GLOBAL_PATTERN = new RegExp(ALL_WORDS.map(escapeRegExp).join('|'), 'i');

// ----------------------------------------------------------------------
// 3. 核心工具函数
// ----------------------------------------------------------------------

/**
 * 文本预处理：脱敏过滤空格与标点，防止通过插入特殊字符绕过检测
 * 例如："傻.逼" 或 "加 我 薇 信" -> "傻逼" / "加我薇信"
 */
function normalizeText(text: string): string {
  return text.replace(/[\s\t\n\r\f\v_~`!\b@#$%^&*()=\-+{\}\[\]|\\:;"'<>,.?\/]/g, '');
}

/**
 * 检查文本是否包含违规词（适合快速阻断）
 * @param text 需要检查的文本
 * @returns boolean
 */
export function containsBannedContent(text: string): boolean {
  if (!text) return false;

  // 原文匹配 OR 去除符号后的文本匹配
  const normalized = normalizeText(text);
  return GLOBAL_PATTERN.test(text) || GLOBAL_PATTERN.test(normalized);
}

/**
 * 获取具体违规原因
 * @param text 需要检查的文本
 * @returns 违规原因描述，若无违规返回 null
 */
export function getBannedReason(text: string): string | null {
  if (!text) return null;

  const normalized = normalizeText(text);

  for (const rule of COMPILED_RULES) {
    if (rule.regex.test(text) || rule.regex.test(normalized)) {
      return rule.label;
    }
  }

  return null;
}