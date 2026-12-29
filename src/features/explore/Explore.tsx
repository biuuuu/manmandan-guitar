import { useState } from 'react'
import { Dices, Grid2X2, Volume2, Lightbulb, RefreshCw } from 'lucide-react'
import { Board, Tabs, type Display } from '../../components/Board'
import { frets, strings, pitch, loc, type Position } from '../../lib/music'
import type { Player } from '../../hooks/player'

const modes = ['自由拨弦', '找音练习'] as const
const initial = { string: 2, fret: 1 }
const tasks = strings
  .flatMap((s) => frets.map((f) => ({ string: s, fret: f })))
  .filter((p) => !pitch(p).name.includes('♯'))
function randomTask(old: Position) {
  const options = tasks.filter((p) => pitch(p).midi !== pitch(old).midi)
  return options[Math.floor(Math.random() * options.length)]
}

export function Explore({ player, touch }: { player: Player; touch: () => void }) {
  const [section, setSection] = useState<(typeof modes)[number]>(modes[0])
  const [mode, setMode] = useState<Display>('音名')
  const [pos, setPos] = useState<Position>(initial)
  const [task, setTask] = useState<Position>(() => randomTask(initial))
  const [result, setResult] = useState<'hit' | 'miss' | 'tip' | null>(null)
  const [hintUsed, setHintUsed] = useState(false)
  const [hits, setHits] = useState(0)
  const inQuiz = section === '找音练习'
  const tone = pitch(task)
  function pluck(p: Position) {
    if (inQuiz && result === 'hit') {
      player.sound([p])
      return
    }
    touch()
    player.pause()
    player.sound([p])
    setPos(p)
    if (inQuiz && result !== 'hit') {
      const ok = pitch(p).midi === tone.midi
      if (ok && !hintUsed) setHits((h) => h + 1)
      setResult(ok ? 'hit' : 'miss')
    }
  }
  function next() {
    setTask(randomTask(task))
    setResult(null)
    setHintUsed(false)
  }
  return (
    <div className="explore">
      <div className="page-intro">
        <Grid2X2 />
        <div>
          <h1>指板探索</h1>
          <p>标准调弦，从左边的空弦开始，点任意位置听音。</p>
        </div>
      </div>
      <Tabs
        label="探索方式"
        items={modes}
        value={section}
        set={(v) => {
          setSection(v)
          setMode(v === '自由拨弦' ? '音名' : '指法')
          setPos(initial)
          next()
          player.pause()
        }}
      />
      {inQuiz && (
        <div className="quiz">
          <h3>
            找到 {tone.full} <small>· {tone.syllable}</small>
          </h3>
          <button
            className="text-action"
            onClick={() => {
              touch()
              player.sound([task])
            }}
          >
            <Volume2 />
            听目标音
          </button>
          <button
            className="text-action"
            onClick={() => {
              setResult('tip')
              setHintUsed(true)
            }}
            disabled={result === 'hit'}
          >
            <Lightbulb />
            提示
          </button>
          <span>独立答对 {hits} 次</span>
        </div>
      )}
      <Board mode={mode} setMode={setMode} notes={[pos]} marks={[]} all={!inQuiz} onPluck={pluck} />
      <div className="card explorer-info">
        {inQuiz ? (
          <>
            <div role="status">
              {result === 'hit'
                ? '找到了！' + loc(pos) + ' 的音高正是 ' + tone.full + '。'
                : result === 'miss'
                  ? '这次是 ' + pitch(pos).full + '。再听一遍目标音，换个位置试试。'
                  : result === 'tip'
                    ? '试试 ' + loc(task) + '，听听它和目标音是否一样。'
                    : '在指板上点出目标音。不同的弦有时也能弹出相同的音高。'}
            </div>
            <button className="primary" onClick={next}>
              <RefreshCw />
              换一题
            </button>
          </>
        ) : (
          <>
            <span>
              {loc(pos)} 的音是 <b>{pitch(pos).full}</b>，频率约 {pitch(pos).frequency.toFixed(1)} Hz。
              {mode === '唱名'
                ? '唱作 ' + pitch(pos).syllable + '。♯ 表示升高半音。'
                : mode === '简谱'
                  ? '数字下每个小点代表降低一个八度。'
                  : ''}
            </span>
            <button className="text-action" onClick={() => pluck(randomTask(pos))}>
              <Dices />
              随机听一个
            </button>
          </>
        )}
      </div>
    </div>
  )
}
