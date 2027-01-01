import { createTabView, usePhone } from '../../hooks/usePhone'
import { Sheet } from '../../components/mobile/Sheet'
import { useEffect, useState, type ReactNode } from 'react'
import { Accordion, Button, Chip, Kbd, Modal as HeroModal, Switch as HeroSwitch } from '@heroui/react'
import { Check, Lightbulb, BookOpen, Target, ChevronRight, Search } from 'lucide-react'
import { audio, type TimbreStatus } from '../../lib/audio'
import { loc, pitch, type Lesson, type Position } from '../../lib/music'
import { type Prefs } from '../../hooks/player'
import { TheoryQuiz } from './Quiz'
import { useExamples } from './useExamples'
import { Tablature } from '../../components/Score'
import { lessons } from '../../lib/music'
import { NumberNote } from '../../components/Board'

const dialogStyles = {
  compact: '',
  reading: 'max-w-[640px]',
  notation: 'max-w-[800px] notation-help',
  tuner: 'max-w-[800px] tuning-overlay',
}

export function Modal({
  children,
  close,
  title,
  layout = 'compact',
}: {
  layout?: keyof typeof dialogStyles
  children: ReactNode
  close: () => void
  title: string
}) {
  const phone = usePhone()
  if (phone)
    return (
      <Sheet
        title={title}
        close={close}
        className={layout === 'tuner' ? 'tuning-overlay' : layout === 'notation' ? 'notation-help' : ''}
      >
        {children}
      </Sheet>
    )
  return (
    <HeroModal.Backdrop
      variant="blur"
      isOpen
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <HeroModal.Container placement="center" scroll="inside" className="sm:py-6">
        <HeroModal.Dialog
          className={'bg-surface rounded-[12px] p-6 shadow-xl max-[675px]:p-5 ' + dialogStyles[layout]}
        >
          <HeroModal.CloseTrigger aria-label="关闭" />
          <HeroModal.Header className="mb-3 pr-8">
            <HeroModal.Heading className="text-[21px] font-semibold text-ink max-[675px]:text-[18px]">
              {title}
            </HeroModal.Heading>
          </HeroModal.Header>
          <HeroModal.Body className="p-0">{children}</HeroModal.Body>
        </HeroModal.Dialog>
      </HeroModal.Container>
    </HeroModal.Backdrop>
  )
}

export function Guide({ lesson, close }: { lesson: Lesson; close: () => void }) {
  return (
    <>
      <ol className="guide">
        {lesson.guide.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
      <p className="hint">
        <Lightbulb />
        {lesson.tip}
      </p>
      <div className="goal">
        <Target />
        {lesson.target}
      </div>
      <Button
        variant="primary"
        fullWidth
        className="mt-4 h-12 rounded-[14px] text-[15px] font-semibold"
        onPress={close}
      >
        回到练习
        <ChevronRight />
      </Button>
    </>
  )
}

export function Switch({
  title,
  subtitle,
  value,
  update,
}: {
  title: string
  subtitle: string
  value: boolean
  update: (v: boolean) => void
}) {
  return (
    <HeroSwitch
      isSelected={value}
      onChange={update}
      className="setting border-border w-full border-b py-[15px] text-left"
    >
      <HeroSwitch.Content className="flex w-full items-center justify-between gap-4">
        <span className="flex flex-1 flex-col gap-1">
          <b className="text-foreground text-[15px] font-[550]">{title}</b>
          <small className="text-muted text-[13px] leading-snug font-normal whitespace-normal">
            {subtitle}
          </small>
        </span>
        <HeroSwitch.Control className="shrink-0">
          <HeroSwitch.Thumb />
        </HeroSwitch.Control>
      </HeroSwitch.Content>
    </HeroSwitch>
  )
}

const timbreHints: Record<TimbreStatus, string> = {
  idle: '首次在线播放时自动下载并缓存采样，未就绪前先用内置音色。',
  loading: '正在加载钢弦木吉他采样，当前先用内置音色发声。',
  ready: '钢弦木吉他采样已就绪（已本地缓存）。',
  error: '采样加载失败或当前离线，已自动回退为内置音色。',
}
export function Settings({
  prefs,
  setPrefs,
  children,
}: {
  prefs: Prefs
  setPrefs: (v: Prefs) => void
  children?: ReactNode
}) {
  const [timbreStatus, setTimbreStatus] = useState<TimbreStatus>(() => audio.getTimbreStatus())
  useEffect(() => audio.subscribeTimbre(setTimbreStatus), [])
  return (
    <>
      <Switch
        title="预备四拍"
        subtitle="按下播放后，先听四拍再开始。"
        value={prefs.lead}
        update={(lead) => setPrefs({ ...prefs, lead })}
      />
      <Switch
        title="随谱打拍"
        subtitle="随谱播放时每拍响一次。单独打拍请用「工具」里的节拍器。"
        value={prefs.click}
        update={(click) => setPrefs({ ...prefs, click })}
      />
      <Switch
        title="跟谱自弹"
        subtitle="播放时关掉示范琴声，保留指板提示和节拍器设置。"
        value={prefs.muteNotes}
        update={(muteNotes) => setPrefs({ ...prefs, muteNotes })}
      />
      <Switch
        title="真钢弦吉他采样"
        subtitle={
          prefs.realGuitar ? timbreHints[timbreStatus] : '当前使用内置离线合成音色，打开后在线加载采样。'
        }
        value={prefs.realGuitar}
        update={(realGuitar) => setPrefs({ ...prefs, realGuitar })}
      />
      {children}
      <p className="settings-note">
        学习记录保存在当前浏览器。今日练习时长统计播放和手动练习的活跃时间。只有主动开启调音或真琴跟练才会申请麦克风，声音仅在本机分析。
      </p>
      <div className="keys">
        <Kbd>空格</Kbd> 播放 / 暂停 <Kbd>←</Kbd>
        <Kbd>→</Kbd> 逐音跟练
      </div>
    </>
  )
}

const concepts = [
  {
    title: '六线谱上的数字怎么看？',
    tag: '读谱',
    content: [
      '把六线谱看成平放的指板。最上面是最细的 1 弦，最下面是最粗的 6 弦。从左往右读，顶到底数弦。',
      '数字告诉左手按第几品。0 表示空弦，不需要用左手按。上下对齐的数字要用右手同时拨响。',
      '看第 1 课第一列，数字 1 在第二条线上。左手按 2 弦 1 品，右手中指拨 2 弦。入门谱下的 1、2、3、4 是拍数。',
      '在第 4 课切到「进阶」，先打开拍数。每组连在一起的两个音，前一个落在数字上，后一个落在「和」上。试着隐藏拍数，再数一遍。',
      '第 5 课还可以切到「和弦 × 谱」。左手先按上方的和弦，右手看 × 在哪条线上就拨哪根弦。其他谱里的 × 也可能表示闷音，先看谱例说明。',
    ],
    link: 0,
  },
  {
    title: '两只手的手指怎么分工？',
    tag: '指法',
    content: [
      '左手指号 1、2、3、4 分别代表食指、中指、无名指和小指。指尖靠近品丝，指节弯曲，留出空间让邻弦振动。',
      '右手的 p 是拇指，负责 6、5、4 弦。i 是食指，负责 3 弦。m 是中指，负责 2 弦。a 是无名指，负责 1 弦。这是入门分工。',
      '指板切到「指法」时显示推荐指号，数字六线谱显示品位。例如按 Am 时，无名指的指号是 3，按的却是 3 弦 2 品。单音练习弹到 5 品时，手掌可以往琴身移动一品，再用小指按。',
    ],
    link: 4,
  },
  {
    title: '音名、唱名和简谱有什么关系？',
    tag: '音高',
    content: [
      '音名给音高起名字，唱名方便你把旋律唱出来。这里用 C 大调练习，点下方的音，边听边唱。',
      '简谱的数字表示音级。这里把 C4 记作 1，数字下面每个点表示低一个八度。六线谱上的数字只表示品位。',
    ],
    link: 2,
  },
  {
    title: '一拍多长？怎么跟着数？',
    tag: '节奏',
    content: [
      'BPM 表示每分钟有多少拍。60 BPM 时一拍正好一秒，调到 30 BPM，每拍就有两秒。',
      '4/4 拍以四分音符为一拍，每小节有四拍。四分音符占一拍，八分音符占半拍，两个八分音符正好是一拍。',
      '谱子下方每个 & 都读作「和」。一边用脚点拍，一边数「1 和 2 和 3 和 4 和」，脚落下数数字，抬起数「和」。',
    ],
    link: 3,
  },
  {
    title: '为什么有的音只差一品？',
    tag: '音阶',
    content: [
      '在同一根弦上向琴身挪一品，音高升高一个半音。挪两品，音高升高一个全音。♯ 表示升高半音。',
      'C 大调音阶的间隔是全、全、半、全、全、全、半。Mi 到 Fa、Si 到 Do 相差半音。',
      '在 2 弦上拨空弦 B 和第 1 品 C，再比较第 1 品 C 和第 3 品 D。前一对差半音，后一对差全音。',
    ],
    link: 2,
  },
  {
    title: '和弦怎么变成伴奏？',
    tag: '和声',
    content: [
      '按住一个和弦，就可以把几个互相搭配的音一起弹，也可以按顺序弹。后者叫分解和弦。',
      '根音是给和弦命名的基准音。看和弦名开头的音名，包括升降号。Am 的根音是 A，C 和弦的根音是 C，F♯m 的根音是 F♯。',
      'Am 的组成音是 A、C、E。按住 Am，先拨 5 弦空弦，再拨 3 弦 2 品。两个音都是 A，第二个高一个八度。再弹一遍熟悉的 53231343，听听这两个 A 出现在哪里。',
      '蓝圈标出根音的位置，金色「起拨」标出这组练习先拨的弦。弹歌时先看谱，低音可以变化。例如 C/E 的根音是 C，最低音是 E。',
      '也可以试试扫弦。同样按住 Am，数「1 和 2 和 3 和 4 和」。每个数字往下扫，每个「和」往上回。上扫时可以轻带细弦，也可以空挥，跟着节奏型走。',
    ],
    link: 4,
  },
  {
    title: '从单音到指弹，先加什么？',
    tag: '指弹',
    content: [
      '挑一小段自己能哼的旋律，先单独弹高音。找谱时可以试试「简单指弹」「旋律加低音」这类关键词。',
      '接着只在小节第一拍弹低音，用拇指和拨旋律的手指同时出力。先让两个音同时响，再试着把低音弹轻一点。',
      '等低音稳定，再在旋律空隙中填入轻柔的伴奏。第 2、6、7 课用了同一条旋律，适合连着对比。',
    ],
    link: 5,
  },
]
const useGuideView = createTabView({ query: '', topic: 0 })

export function Guidebook({ go, sound }: { go: (i: number) => void; sound: (p: Position[]) => void }) {
  const phone = usePhone()
  const [examplePoint, showExample] = useState(0)
  const demo = useExamples()
  const [a, b, c, d, e, f, g, h] = ['53', '40', '42', '43', '30', '32', '20', '21'].map((n) => ({
    string: +n[0],
    fret: +n[1],
  }))
  const [{ query, topic }, setView] = useGuideView()
  // 按原下标关联示例和练习题，过滤目录后仍播放对应章节的示范。
  const results = concepts
    .map((item, i) => ({ item, i }))
    .filter(({ item }) =>
      [item.tag, item.title, ...item.content].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    )
  const current = results.find(({ i }) => i === topic) ?? results[0]
  const content = (item: (typeof concepts)[number], i: number) => (
    <>
      {i === 0 && (
        <div className="guide-example">
          <span>第 1 课 · 点数字试听</span>
          <Tablature
            lesson={lessons[0]}
            cursor={examplePoint}
            peek={null}
            seek={(n) => {
              demo.stop()
              showExample(n)
              sound(lessons[0].steps[n].notes)
            }}
          />
        </div>
      )}
      {item.content.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {i === 2 && (
        <div className="scale-row">
          {[a, b, c, d, e, f, g, h].map((pos) => (
            <button
              key={loc(pos)}
              onClick={() => {
                demo.stop()
                sound([pos])
              }}
            >
              <b>{pitch(pos).full}</b>
              <span>{pitch(pos).syllable}</span>
              <NumberNote note={pos} />
            </button>
          ))}
        </div>
      )}
      <TheoryQuiz index={i} play={(n) => demo.play(i, n)} />
      {demo.error && <p>{demo.error}</p>}
      <button className="text-action" onClick={() => go(item.link)}>
        <Check />
        去练第 {item.link + 1} 课<ChevronRight />
      </button>
    </>
  )
  if (!phone) {
    return (
      <main className="guidebook desk-guide">
        <aside>
          <h1>乐理手册</h1>
          <label className="catalogue-search">
            <Search />
            <input
              type="search"
              aria-label="搜索乐理"
              placeholder="搜标题或正文"
              value={query}
              onChange={(e) => {
                demo.stop()
                setView({ query: e.target.value, topic })
              }}
            />
          </label>
          <nav className="guide-nav" aria-label="乐理目录">
            {results.map(({ item, i }) => (
              <button
                key={item.title}
                aria-current={current?.i === i ? 'page' : undefined}
                onClick={() => {
                  demo.stop()
                  setView({ query, topic: i })
                  window.scrollTo(0, 0)
                }}
              >
                <span>{item.tag}</span> {item.title}
              </button>
            ))}
          </nav>
        </aside>
        {current ? (
          <article className="guide-topic" key={current.i}>
            <h2>{current.item.title}</h2>
            <div className="detail">{content(current.item, current.i)}</div>
          </article>
        ) : (
          <div className="guide-empty" role="status">
            <p>没有找到相关章节</p>
            <button className="text-action" onClick={() => setView({ query: '', topic })}>
              查看全部章节
            </button>
          </div>
        )}
      </main>
    )
  }
  return (
    <div className="guidebook">
      <div className="page-intro">
        <BookOpen />
        <div>
          <h1>乐理手册</h1>
          <p>遇到不明白的符号，点开看看，再回到琴上试一试。</p>
        </div>
      </div>
      <Accordion
        allowsMultipleExpanded={false}
        defaultExpandedKeys={[]}
        variant="surface"
        hideSeparator
        className="guide-index flex flex-col"
        onExpandedChange={() => demo.stop()}
      >
        {concepts.map((item, i) => (
          <Accordion.Item key={item.title} id={item.title} className="guide-topic">
            <Accordion.Heading>
              <Accordion.Trigger className="flex w-full items-center gap-[15px] py-[21px] text-left text-[17px] font-semibold max-[675px]:gap-2.5 max-[675px]:py-4 max-[675px]:text-[15px]">
                <Chip size="sm" color="accent" variant="soft" className="shrink-0">
                  {item.tag}
                </Chip>
                <span className="flex-1">{item.title}</span>
                <Accordion.Indicator className="text-gray shrink-0" />
              </Accordion.Trigger>
            </Accordion.Heading>
            <Accordion.Panel>
              <Accordion.Body className="detail p-0 pb-5">{content(item, i)}</Accordion.Body>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion>
    </div>
  )
}
