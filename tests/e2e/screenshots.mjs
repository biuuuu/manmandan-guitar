import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// 测试图只用于本机复查，按次写到系统临时目录，避免发布源码时一同提交。
const directory = mkdtempSync(join(tmpdir(), 'manmandan-screens-'))
console.log('本次界面截图', directory)
export const screenPath = (name) => join(directory, name + '.png')
