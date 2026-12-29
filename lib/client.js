// DSH Web/desktop half: a small settings page with three remaining-quota dials.
window.__ModuleLoader__.load({
  id: 'dsh-opencode-quota-rings',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const ROUTE = '/api/opencode-go-quota'
    const INTERVAL = 5 * 60_000
    const WINDOWS = [
      { id: 'rolling', zh: '5 小时', en: '5h' },
      { id: 'weekly', zh: '本周', en: 'Week' },
      { id: 'monthly', zh: '本月', en: 'Month' },
    ]

    function isZh() {
      return typeof navigator !== 'undefined'
        && String(navigator.language || '').toLowerCase().startsWith('zh')
    }

    function clamp(value) {
      const n = Number(value)
      if (!Number.isFinite(n)) return 0
      return Math.max(0, Math.min(100, n))
    }

    function fmtPct(value) {
      return String(Math.round(value * 10) / 10)
    }

    function fmtReset(iso) {
      const date = new Date(iso)
      if (!iso || Number.isNaN(date.getTime())) return '—'
      const pad = (n) => String(n).padStart(2, '0')
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function errorText(code) {
      const zh = isZh()
      if (code === 'NO_KEY') return zh ? '没找到 OpenCode Go 的密钥' : 'No OpenCode Go key found'
      if (code === 'NO_AUTH') return zh ? '密钥无效或已过期' : 'Key invalid or expired'
      return zh ? '额度读取失败，请稍后重试' : 'Could not fetch quota'
    }

    const pageStyle = { display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 720 }
    const headerStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }
    const titleStyle = { fontSize: 18, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' }
    const statusStyle = { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', lineHeight: '18px', minHeight: 18 }
    const cardsStyle = { display: 'flex', flexWrap: 'wrap', gap: 12 }
    const cardStyle = {
      flex: '1 1 150px',
      minWidth: 140,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 4,
      padding: '14px 10px',
      borderRadius: 14,
      border: '0.5px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-layer-1)',
    }
    const labelStyle = { fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-primary)' }
    const smallStyle = { fontSize: 12, color: 'var(--dsw-alias-label-tertiary)', lineHeight: '18px' }
    const buttonStyle = {
      padding: '6px 12px',
      borderRadius: 8,
      border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-layer-3)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 12,
      cursor: 'pointer',
    }

    function Ring(props) {
      const used = clamp(props.used)
      const left = Math.max(0, 100 - used)
      const radius = 42
      const circumference = 2 * Math.PI * radius
      const offset = circumference * (1 - left / 100)
      const zh = isZh()
      return h('div', { style: cardStyle },
        h('svg', {
          width: 112,
          height: 112,
          viewBox: '0 0 112 112',
          role: 'img',
          'aria-label': `${props.label} ${fmtPct(left)}%`,
        },
          h('circle', {
            cx: 56,
            cy: 56,
            r: radius,
            fill: 'none',
            stroke: 'var(--dsw-alias-bg-layer-3)',
            strokeWidth: 9,
          }),
          h('circle', {
            cx: 56,
            cy: 56,
            r: radius,
            fill: 'none',
            stroke: 'var(--dsw-alias-state-success-primary)',
            strokeWidth: 9,
            strokeLinecap: 'round',
            strokeDasharray: circumference,
            strokeDashoffset: offset,
            transform: 'rotate(-90 56 56)',
          }),
          h('text', {
            x: 56,
            y: 56,
            textAnchor: 'middle',
            dominantBaseline: 'central',
            fontSize: 22,
            fontWeight: 600,
            fill: 'var(--dsw-alias-label-primary)',
          }, `${fmtPct(left)}%`),
        ),
        h('div', { style: labelStyle }, props.label),
        h('div', { style: smallStyle }, zh ? `已用 ${fmtPct(used)}%` : `${fmtPct(used)}% used`),
        h('div', { style: smallStyle }, zh ? `重置 ${props.reset}` : `Reset ${props.reset}`),
      )
    }

    function Section() {
      const zh = isZh()
      const [state, setState] = useState({ usage: null, error: '', updated: '', busy: false })
      const alive = useRef(true)

      const load = useCallback(async (force) => {
        if (force) setState((current) => ({ ...current, busy: true }))
        try {
          const response = await fetch(`${ROUTE}${force ? '?refresh=1' : ''}`, {
            headers: { accept: 'application/json' },
          })
          const body = await response.json().catch(() => null)
          if (!alive.current) return
          if (!response.ok || !body || body.ok !== true) {
            setState((current) => ({
              ...current,
              error: errorText(body && body.code),
              busy: false,
            }))
            return
          }
          const now = new Date()
          const pad = (n) => String(n).padStart(2, '0')
          setState({
            usage: body.usage,
            error: '',
            updated: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
            busy: false,
          })
        } catch {
          if (alive.current) {
            setState((current) => ({ ...current, error: errorText('FAIL'), busy: false }))
          }
        }
      }, [])

      useEffect(() => {
        alive.current = true
        load(false)
        const timer = setInterval(() => load(false), INTERVAL)
        return () => {
          alive.current = false
          clearInterval(timer)
        }
      }, [load])

      const usage = state.usage
      const status = state.error !== ''
        ? state.error
        : state.updated !== ''
          ? (zh ? `更新于 ${state.updated} · 5 分钟自动刷新` : `Updated ${state.updated} · auto every 5 min`)
          : (zh ? '正在读取…' : 'Loading…')

      return h('div', { style: pageStyle },
        h('div', { style: headerStyle },
          h('div', { style: titleStyle }, zh ? 'OpenCode Go 额度' : 'OpenCode Go usage'),
          h('button', {
            type: 'button',
            style: buttonStyle,
            onClick: () => load(true),
            disabled: state.busy,
          }, state.busy ? (zh ? '刷新中…' : 'Refreshing…') : (zh ? '刷新' : 'Refresh')),
        ),
        h('div', { style: statusStyle }, status),
        usage === null
          ? null
          : h('div', { style: cardsStyle }, WINDOWS.map((window) => {
            const entry = usage[window.id] || {}
            return h(Ring, {
              key: window.id,
              label: zh ? window.zh : window.en,
              used: entry.percent,
              reset: fmtReset(entry.resetsAt),
            })
          })),
      )
    }

    function apply(ctx) {
      ctx.effect(() => ctx.slots.inject('settings.section', () =>
        ctx.slots.register({
          name: 'settings.section',
          id: 'opencode-go-quota',
          order: 60,
          label: () => (isZh() ? 'Go 额度' : 'Go usage'),
        }, Section),
      ), 'opencode-go-quota: settings section')
    }

    return {
      name: 'dsh-opencode-quota-rings',
      inject: ['slots'],
      apply,
    }
  },
})
