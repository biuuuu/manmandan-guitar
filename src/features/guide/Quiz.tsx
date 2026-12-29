import { ToggleButton } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import { Check, Volume2 } from 'lucide-react'
import { audio } from '../../lib/audio'
import { lessons, shapes, tab } from '../../lib/music'

type Quiz = [string, string[], number, string]
const questions: Quiz[][] = [
  [
    [
      '第 2 条线写着 0，怎么弹？',
      ['2 弦空弦', '1 弦 2 品', '跳过不弹'],
      0,
      '从上向下数弦。0 也要拨响，只是左手不用按。',
    ],
    [
      '两条弦的数字上下对齐，要怎么拨？',
      ['从上往下拨', '一起拨', '只拨高音'],
      1,
      '同一列代表同一时刻，像拇指和中指一起拨。',
    ],
  ],
  [
    [
      '按照入门分工，右手哪根手指拨 2 弦？',
      ['p 拇指', 'i 食指', 'm 中指'],
      2,
      '高音三根弦从 3 弦到 1 弦，分别由 i、m、a 负责。',
    ],
    ['左手指号 3 指的是哪根手指？', ['无名指', '小指', '中指'], 0, '左手从食指开始依次编号 1、2、3、4。'],
  ],
  [
    ['C 大调里的 Mi 用简谱怎么写？', ['1', '3', '5'], 1, 'C、D、E 对应 Do、Re、Mi，也就是 1、2、3。'],
    [
      'C3 和 C4 相差多少？',
      ['半音', '全音', '一个八度'],
      2,
      '字母相同，后面的数字相差 1，音高相差一个八度。',
    ],
  ],
  [
    [
      '在 4/4 拍里，两个八分音符一共几拍？',
      ['半拍', '一拍', '两拍'],
      1,
      '数「1 和」正好占一拍，「和」在两次正拍中间。',
    ],
    ['60 BPM 时一小节 4/4 拍多长？', ['2 秒', '4 秒', '8 秒'], 1, '60 BPM 时每秒一拍，四拍刚好四秒。'],
  ],
  [
    [
      '从 2 弦空弦 B 到 1 品 C，差多少？',
      ['半音', '全音', '一个八度'],
      0,
      '同一根弦上，相邻两品相差一个半音。',
    ],
    [
      '从 2 弦 1 品到 3 品，升高了多少？',
      ['半音', '全音', '三个半音'],
      1,
      '相隔两品就是两个半音，合起来是一个全音。',
    ],
  ],
  [
    ['Am 与 C 共有的音是？', ['C 和 E', 'A 和 G', 'E 和 G'], 0, 'Am 有 A、C、E，C 和弦有 C、E、G。'],
    [
      '按住 Am，右手弹 53231343，这叫什么？',
      ['扫弦', '分解和弦', '调音'],
      1,
      '左手保持和弦，右手按顺序拨响。',
    ],
  ],
  [
    [
      '练熟单音旋律后，先试着加入什么？',
      ['每拍扫弦', '快速滑音', '第一拍的低音'],
      2,
      '先只在每小节开头加低音，手指适应后再填入伴奏。',
    ],
    [
      '要让主旋律更清楚，怎么处理填入的音？',
      ['拨得更重', '拨得轻些', '弹得更快'],
      1,
      '伴奏轻一些，旋律就更突出。',
    ],
  ],
]
const examples = [
  ['听空弦', '听同时拨'],
  ['听 p · i · m · a'],
  [],
  ['一拍一下', '一拍两下'],
  ['半音 B → C', '全音 C → D'],
  ['听 Am', '听 C', '分解 Am'],
  ['单音', '加低音', '加伴奏'],
]
export function TheoryQuiz({ index, play }: { index: number; play: (n: number) => void }) {
  const [q, turn] = useState(0)
  const [selection, answer] = useState<number | null>(null)
  const [title, options, right, why] = questions[index][q]
  return (
    <section className="theory-quiz">
      {examples[index].length > 0 && (
        <div className="try-audio">
          {examples[index].map((s, i) => (
            <button className="text-action" key={s} onClick={() => play(i)}>
              <Volume2 />
              {s}
            </button>
          ))}
        </div>
      )}
      <h3>
        <span>试一试　{q + 1}/2</span>
        {title}
      </h3>
      <div className="answers">
        {options.map((v, i) => (
          <ToggleButton
            key={v}
            size="sm"
            variant="ghost"
            className={'pill' + (selection === i && i !== right ? ' wrong' : '')}
            isSelected={selection === i}
            aria-pressed={selection === i}
            onChange={() => answer(i)}
          >
            {selection === i && i === right && <Check />}
            {v}
          </ToggleButton>
        ))}
      </div>
      {selection !== null && (
        <div className="feedback" role="status">
          <span>
            {selection === right ? '答对了！' : '再试一次。'}
            {why}
          </span>
          {selection === right && (
            <button
              className="text-action"
              onClick={() => {
                turn(1 - q)
                answer(null)
              }}
            >
              {q ? '重新练习' : '下一题'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
export function useExamples() {
  const serial = useRef(0)
  const [error, setError] = useState('')
  function stop() {
    serial.current++
    audio.stop()
  }
  useEffect(() => stop, [])
  async function play(index: number, n: number) {
    stop()
    const id = serial.current
    try {
      await audio.enable()
      if (serial.current !== id) return
      const start = audio.now + 0.035
      if (index === 3) {
        for (let j = 0; j < 4 * (n + 1); j++) audio.click(!j, start + j / (n + 1), !!(j % (n + 1)))
        return
      }
      const example = [
        () => tab(n ? '21+50' : '20'),
        () => tab('50 30 20 10'),
        () => [],
        () => [],
        () => tab(n ? '21 23' : '20 21'),
        () => (n === 2 ? lessons[4].steps.slice(0, 8) : [{ notes: shapes[n === 0 ? 'Am' : 'C'] }]),
        () => lessons[[1, 5, 6][n]].steps,
      ][index]()
      const interval = index === 6 && n === 2 ? 0.28 : index === 5 ? 0.33 : 0.56
      example.forEach((s, i) => audio.pluck(s.notes, start + i * interval))
    } catch {
      setError('请允许浏览器播放声音后重试。')
    }
  }
  return { play, stop, error }
}
