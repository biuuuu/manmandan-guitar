import lakeside from './lakeside.svg'

function LoadingStatus({ song }: { song: boolean }) {
  return (
    <div className="loading-status" role="status">
      <span aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      {song ? '正在加载乐谱' : '正在加载曲库'}
    </div>
  )
}

// 占位页随应用外壳加载，不能从 Library 或 catalogue 导入曲谱数据。
export function LibraryLoading({ song, recent }: { song: boolean; recent: boolean }) {
  return (
    <main className="catalogue library-loading">
      <div className="catalogue-head">
        {song ? <div className="loading-block h-6 w-1/3" aria-hidden /> : <h1>练习曲库</h1>}
        <LoadingStatus song={song} />
        {!song && <div className="catalogue-search loading-block" aria-hidden />}
      </div>
      <div className="loading-preview" aria-hidden>
        {recent && !song && (
          <div className="song-resume">
            <img src={lakeside} alt="" />
            <div className="grid flex-1 gap-3">
              <i className="loading-block h-4 w-1/3" />
              <i className="loading-block h-2 w-2/3" />
            </div>
          </div>
        )}
        <div className="catalogue-tools h-11">
          <i className="loading-block h-3 w-14" />
          <i className="loading-block h-3 w-12" />
          <i className="loading-block h-3 w-8" />
          <i className="loading-block ml-auto h-3 w-12" />
        </div>
        {song ? (
          <div className="loading-score">
            <div />
            <div />
            <div />
            <div />
          </div>
        ) : (
          [62, 47, 71, 56, 43, 68, 51, 60].map((width) => (
            <div className="loading-song" key={width}>
              <div className="grid gap-2">
                <i className="loading-block h-3" style={{ width: width + '%' }} />
                <i className="loading-block h-2 w-1/3" />
              </div>
              <div className="loading-details">
                <i className="loading-block h-2.5 w-2/3" />
                <i className="loading-block h-2.5 w-1/2" />
                <i className="loading-block h-2.5 w-2/3" />
                <i className="loading-block h-2.5 w-1/2" />
                <i className="loading-block h-2.5 w-2/3" />
              </div>
              <i className="loading-block size-4 justify-self-center rounded-full" />
              <i className="loading-block size-4 justify-self-center rounded-full" />
            </div>
          ))
        )}
      </div>
    </main>
  )
}
