import { Button } from '@heroui/react'
import { useState } from 'react'
import { Dices, Grid2X2, Volume2, Lightbulb, RefreshCw } from 'lucide-react'
import { Board, Tabs, type Display } from '../../components/Board'
import { AppSelect } from '../../components/ui/AppSelect'
import { frets, fretRange, strings, pitch, loc, type Position } from '../../lib/music'
import type { Player } from '../../hooks/player'

const modes = ['自由拨弦', '音阶分布', '找音练习'] as const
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
  const [maxFret, setMaxFret] = useState(5)
  const [root, setRoot] = useState(0)
  const scale = section === '音阶分布'
  const positions = strings.flatMap((string) => fretRange(maxFret).map((fret) => ({ string, fret })))
  // 主音优先落在当前把位附近，切调后高亮不应停在原调的音上。
  function tonic(key: number, limit = maxFret) {
    return (
      positions
        .filter((p) => p.fret <= limit && pitch(p).midi % 12 === key)
        .sort(
          (a, b) => Math.abs(pitch(a).midi - pitch(pos).midi) - Math.abs(pitch(b).midi - pitch(pos).midi),
        )[0] ?? initial
    )
  }
  const scalePositions = positions.filter((p) => [0, 2, 4, 5, 7, 9, 11].includes((pitch(p).midi - root) % 12))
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
    <div className="explore mx-auto mt-9 mb-[70px] w-[min(92vw,1010px)] max-[675px]:my-[21px] max-[675px]:w-[var(--shell)]">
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
          setMode(v === '找音练习' ? '指法' : '音名')
          setPos(v === '音阶分布' ? tonic(root) : initial)
          next()
          player.pause()
        }}
      />
      {inQuiz && (
        <div className="quiz mx-auto my-[18px] flex flex-wrap items-center gap-3.5 max-[675px]:gap-[7px]">
          <h3 className="max-[675px]:w-full">
            找到 {tone.full} <small className="text-gray text-[14px] font-medium">· {tone.syllable}</small>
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
          <span className="text-gray ml-auto text-[14px] font-medium">独立答对 {hits} 次</span>
        </div>
      )}
      <div className="explore-scope">
        <div className="text-tabs">
          {[5, 12, 20].map((n) => (
            <button
              key={n}
              aria-pressed={maxFret === n}
              onClick={() => {
                setMaxFret(n)
                if (pos.fret > n) setPos(scale ? tonic(root, n) : initial)
              }}
            >
              0–{n} 品
            </button>
          ))}
        </div>
        {scale && (
          <label className="inline-flex items-center gap-2">
            大调
            <AppSelect
              compact
              label="音阶调性"
              value={String(root)}
              options={['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'].map((name, i) => ({
                value: String(i),
                label: name,
              }))}
              triggerClassName="min-w-[66px]"
              popoverClassName="max-h-[240px] overflow-y-auto"
              onChange={(v) => {
                setRoot(Number(v))
                setPos(tonic(Number(v)))
              }}
            />
          </label>
        )}
      </div>
      <Board
        mode={mode}
        setMode={setMode}
        notes={[pos]}
        marks={scale ? scalePositions : []}
        all={!inQuiz && !scale}
        onPluck={pluck}
        maxFret={maxFret}
        showFrets={maxFret > 5}
      />
      <div className="card explorer-info mx-auto my-[18px] flex flex-wrap items-center justify-between gap-3.5 px-[var(--pad)] py-[22px] text-[15px] leading-[1.75] text-[#53635b] max-[675px]:mt-[13px] max-[675px]:p-3.5 max-[675px]:text-[14px]">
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
            <Button variant="primary" className="primary" onPress={next}>
              <RefreshCw />
              换一题
            </Button>
          </>
        ) : (
          <>
            <span>
              {scale &&
                (scalePositions.some((p) => p.string === pos.string && p.fret === pos.fret)
                  ? '圆点标出调内音。'
                  : '这个音在当前大调之外。')}
              {loc(pos)} 的音是 <b>{pitch(pos).full}</b>，频率约 {pitch(pos).frequency.toFixed(1)} Hz。
              {mode === '唱名'
                ? '唱作 ' + pitch(pos).syllable + '。♯ 表示升高半音。'
                : mode === '简谱'
                  ? '数字下每个小点代表降低一个八度。'
                  : ''}
            </span>
            <button
              className="text-action"
              onClick={() =>
                pluck(
                  scale ? scalePositions[Math.floor(Math.random() * scalePositions.length)] : randomTask(pos),
                )
              }
            >
              <Dices />
              随机听一个
            </button>
          </>
        )}
      </div>
    </div>
  )
}
