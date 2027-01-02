import type { ScoreDoc } from './schema.ts'
import star from './star.json' with { type: 'json' }
import joy from './joy.json' with { type: 'json' }
import brother from './brother.json' with { type: 'json' }
import huguangsheng from './huguangsheng.json' with { type: 'json' }
import breakup from './breakup.json' with { type: 'json' }
import huguangshengSimple from './huguangsheng-simple.json' with { type: 'json' }
import beautifulMyth from './beautiful-myth.json' with { type: 'json' }
import beautifulMythBeginner from './beautiful-myth-beginner.json' with { type: 'json' }
import yiciJiuhao from './yici-jiuhao.json' with { type: 'json' }
import yiciJiuhaoStrum from './yici-jiuhao-strum.json' with { type: 'json' }
import dayu from './dayu.json' with { type: 'json' }
import laonanhai from './laonanhai.json' with { type: 'json' }
import zhiduanqingchang from './zhiduanqingchang.json' with { type: 'json' }
import congcongnanian from './congcongnanian.json' with { type: 'json' }
import youhebuke from './youhebuke.json' with { type: 'json' }
import xiangwozheyangderen from './xiangwozheyangderen.json' with { type: 'json' }
import xiaoxingxingWangSulong from './xiaoxingxing-wang-sulong.json' with { type: 'json' }
import hongzhijianFingerstyle from './hongzhijian-fingerstyle.json' with { type: 'json' }
import hongzhijianAccompaniment from './hongzhijian-accompaniment.json' with { type: 'json' }
import huaZhaolei from './hua-zhao-lei.json' with { type: 'json' }

// 统一曲库入口（ScoreDoc v1）：新增曲谱只需放入符合 docs/score-format.md 的 JSON 并在下方导入追加。
export const songs: ScoreDoc[] = [
  star,
  joy,
  brother,
  huguangsheng,
  breakup,
  huguangshengSimple,
  beautifulMyth,
  beautifulMythBeginner,
  yiciJiuhao,
  yiciJiuhaoStrum,
  dayu,
  laonanhai,
  zhiduanqingchang,
  congcongnanian,
  youhebuke,
  xiangwozheyangderen,
  xiaoxingxingWangSulong,
  hongzhijianFingerstyle,
  hongzhijianAccompaniment,
  huaZhaolei,
] as unknown as ScoreDoc[]

export type { ScoreDoc } from './schema.ts'
