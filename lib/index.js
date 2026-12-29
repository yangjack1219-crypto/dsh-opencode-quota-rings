// OpenCode Go subscription quota: 5-hour / weekly / monthly usage and remaining.
// Small and dependency-free; the strip and panel only poll while they are displayed.
export const name = 'dsh-opencode-quota-rings'

const KEY_REFS = ['CUSTOM_ZY_GO_API_KEY', 'OPENCODE_GO_API_KEY', 'OPENCODE_API_KEY']
const USAGE_URLS = [
  'https://opencode.ai/zen/go/v1/usage',
  'https://opencode.ai/inference/go/v1/usage',
]
const WINDOWS = [
  ['rolling', '5 小时', '5h'],
  ['weekly', '本周', 'Week'],
  ['monthly', '本月', 'Month'],
]
const TTL = 60_000
const INTERVAL = 5 * 60_000

let cache
let inflight

export function apply(ctx) {
  registerWebRoute(ctx)
  ctx.inject(['dshGo'], (ctx) => {
    ctx.dshGo.strip('quota-strip', (scope, emit, caps) => {
      let stopped = false
      const zh = !String(caps.locale).startsWith('en')
      let timer
      const paint = async () => {
        try {
          const usage = await fetchUsage(ctx)
          if (stopped) return
          const p = WINDOWS.map(([id]) => Math.round(clamp(usage[id].percent)))
          emit({
            text: zh
              ? `已用5时${p[0]}% 周${p[1]}% 月${p[2]}%`
              : `5h ${p[0]}% W ${p[1]}% M ${p[2]}%`,
            tone: toneOf(usage),
          })
        } catch (error) {
          if (stopped) return
          emit({ text: zh ? failText(error, true) : failText(error, false), icon: 'wallet' })
        }
      }
      paint()
      timer = setInterval(paint, INTERVAL)
      return () => {
        stopped = true
        clearInterval(timer)
      }
    })

    ctx.dshGo.panel('quota', {
      view: (scope, caps) => {
        const zh = !String(caps.locale).startsWith('en')
        return {
          v: 2,
          type: 'stack',
          title: zh ? 'OpenCode Go 额度' : 'OpenCode Go usage',
          children: [
            { type: 'text', text: { $: 'data.updated' }, tone: 'muted' },
            {
              type: 'grid',
              columns: 3,
              children: WINDOWS.map(([id, zhLabel, enLabel]) => ({
                type: 'stack',
                style: { align: 'center', gap: 'S' },
                children: [
                  {
                    type: 'progress',
                    shape: 'ring',
                    label: zh ? zhLabel : enLabel,
                    value: { $: `data.${id}.left` },
                    max: 100,
                    tone: 'good',
                  },
                  {
                    type: 'text',
                    text: { $: `data.${id}.used` },
                    tone: 'muted',
                    style: { size: 'caption', align: 'center' },
                  },
                  {
                    type: 'text',
                    text: { $: `data.${id}.reset` },
                    tone: 'muted',
                    style: { size: 'caption', align: 'center' },
                  },
                ],
              })),
            },
            {
              type: 'actions',
              items: [
                { label: zh ? '刷新' : 'Refresh', action: 'refresh', icon: 'refresh' },
              ],
            },
          ],
        }
      },
      data: (scope, emit, caps) => {
        let stopped = false
        let timer
        const paint = async () => {
          try {
            const usage = await fetchUsage(ctx)
            if (!stopped) emit(panelData(usage, caps.locale))
          } catch (error) {
            if (!stopped) emit({ updated: failText(error, isZh(caps.locale)) })
          }
        }
        paint()
        timer = setInterval(paint, INTERVAL)
        return () => {
          stopped = true
          clearInterval(timer)
        }
      },
      actions: {
        refresh: (scope, event) => {
          const zh = isZh(event.locale)
          return {
            pending: { label: zh ? '正在刷新' : 'Refreshing', timeoutMs: 20_000 },
            result: async () => {
              try {
                return { patch: panelData(await fetchUsage(ctx, true), event.locale) }
              } catch (error) {
                return { toast: failText(error, zh) }
              }
            },
          }
        },
      },
    })
  })
}

function registerWebRoute(ctx) {
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'exact',
      path: '/api/opencode-go-quota',
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, code: 'METHOD' })
          return
        }
        const force = /[?&]refresh=1(?:&|$)/.test(String(req.url))
        try {
          const usage = await fetchUsage(scope, force)
          sendJson(res, 200, { ok: true, usage })
        } catch (error) {
          const code = error && (error.message === 'NO_KEY' || error.message === 'NO_AUTH')
            ? error.message
            : 'FAIL'
          sendJson(res, code === 'FAIL' ? 502 : 200, { ok: false, code })
        }
      },
    }), 'opencode-go-quota: web route')
  })
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

function isZh(locale) {
  return !String(locale).startsWith('en')
}

function clamp(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}

function fmtPct(value) {
  return String(Math.round(value * 10) / 10)
}

function toneOf(usage) {
  const top = WINDOWS.reduce((max, [id]) => Math.max(max, clamp(usage[id].percent)), 0)
  if (top >= 90 || WINDOWS.some(([id]) => usage[id].status === 'rate-limited')) return 'bad'
  if (top >= 70) return 'warn'
  return undefined
}

function failText(error, zh) {
  const code = error && error.message
  if (code === 'NO_KEY') return zh ? '没找到 OpenCode Go 的密钥' : 'No OpenCode Go key found'
  if (code === 'NO_AUTH') return zh ? '密钥无效或已过期' : 'Key invalid or expired'
  return zh ? '额度读取失败，请稍后重试' : 'Could not fetch quota'
}

function fmtReset(iso) {
  const date = new Date(iso)
  if (!iso || Number.isNaN(date.getTime())) return '—'
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function panelData(usage, locale) {
  const zh = isZh(locale)
  const out = {}
  for (const [id] of WINDOWS) {
    const win = usage[id]
    const used = clamp(win.percent)
    out[id] = {
      left: Math.max(0, 100 - used),
      used: zh
        ? `已用 ${fmtPct(used)}%`
        : `${fmtPct(used)}% used`,
      reset: fmtReset(win.resetsAt),
    }
  }
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  out.updated = zh
    ? `更新于 ${pad(now.getHours())}:${pad(now.getMinutes())} · 5 分钟自动刷新`
    : `Updated ${pad(now.getHours())}:${pad(now.getMinutes())} · auto every 5 min`
  return out
}

async function findKey(ctx) {
  let credentials
  try {
    credentials = ctx.get('credentials')
  } catch {}
  for (const ref of KEY_REFS) {
    try {
      const hit = credentials === undefined ? undefined : await credentials.resolve(ref)
      if (hit && typeof hit.value === 'string' && hit.value.length > 0) return hit.value
    } catch {}
    const env = process.env[ref]
    if (typeof env === 'string' && env.length > 0) return env
  }
  return undefined
}

async function fetchUsage(ctx, force = false) {
  if (!force && cache && Date.now() - cache.at < TTL) return cache.usage
  if (inflight) return inflight
  inflight = (async () => {
    const key = await findKey(ctx)
    if (key === undefined) throw new Error('NO_KEY')
    let lastError
    for (const url of USAGE_URLS) {
      try {
        const response = await fetch(url, {
          headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        })
        if (response.status === 401 || response.status === 403) {
          const error = new Error('NO_AUTH')
          error.fatal = true
          throw error
        }
        if (!response.ok) throw new Error(`HTTP_${response.status}`)
        const body = await response.json()
        const wire = body && typeof body === 'object' ? body.usage ?? body : {}
        const usage = {}
        for (const [id] of WINDOWS) {
          const win = wire[id] ?? wire[`${id}Usage`] ?? {}
          usage[id] = {
            percent: win.percent,
            status: win.status,
            resetsAt: win.resetsAt,
          }
        }
        cache = { at: Date.now(), usage }
        return usage
      } catch (error) {
        lastError = error
        if (error && error.fatal) break
      }
    }
    throw lastError ?? new Error('NO_DATA')
  })().finally(() => {
    inflight = undefined
  })
  return inflight
}
